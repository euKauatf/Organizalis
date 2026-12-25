use std::time::{Duration, Instant};

use sqlx::{Connection, Executor, PgConnection, PgPool};
use tokio::sync::Mutex;

use super::{
    anotacoes,
    comum::{ErroApi, codigo_do_banco, esperar_a_vez},
    envio, imagens_home,
};

const TRAVA_DA_ESTRUTURA: i64 = 7_403_300;
const CONFERIR_DE_NOVO: Duration = Duration::from_secs(5 * 60);
const TENTAR_DE_NOVO: Duration = Duration::from_secs(30);
const LIMPAR_DE_NOVO: Duration = Duration::from_secs(24 * 60 * 60);
// As tabelas que já existiam antes da primeira migração.
const CONTA_NOVA: &str = include_str!("../../api/esquema/conta_nova.sql");

macro_rules! migracoes {
    ($($numero:literal $arquivo:literal)*) => {
        &[$(($numero, $arquivo, include_str!(concat!("../../api/migracoes/", $arquivo)))),*]
    };
}

pub type Migracoes = &'static [(i32, &'static str, &'static str)];

/// Número, arquivo e SQL. Migração nova entra no fim, com o próximo número.
pub const MIGRACOES: Migracoes = migracoes![
    1 "001_agenda_horario_repeticao_categorias.sql"
    2 "002_financas.sql"
    3 "003_financas_metas.sql"
    4 "004_anotacoes_grade_capa.sql"
    5 "005_anotacoes_lixeira.sql"
    6 "006_anotacoes_edicao_fixar.sql"
    7 "007_financas_recorrentes.sql"
    8 "008_anotacoes_enquadre.sql"
    9 "009_anotacoes_versao_imagens.sql"
    10 "010_imagens_home.sql"
    11 "011_envios.sql"
    12 "012_ajustes.sql"
    13 "013_agenda_series.sql"
    14 "014_habitos.sql"
    15 "015_anotacoes_versoes.sql"
];

#[derive(Clone, Copy, PartialEq, Debug)]
enum Situacao {
    EmDia,
    FaltaAplicar,
    AppAntigo,
}

#[derive(Default)]
struct Estado {
    conferida: Option<(Instant, Situacao)>,
    falha: Option<(Instant, ErroApi)>,
    limpo: Option<Instant>,
}

/// Mantém as tabelas do banco na versão deste app e recusa os pedidos quando o banco já é
/// de uma versão mais nova.
pub struct Estrutura {
    pool: PgPool,
    migracoes: Migracoes,
    estado: Mutex<Estado>,
}

impl Estrutura {
    pub fn nova(pool: PgPool, migracoes: Migracoes) -> Self {
        Self {
            pool,
            migracoes,
            estado: Mutex::default(),
        }
    }

    pub async fn conferir(&self) -> Result<(), ErroApi> {
        let cheguei = Instant::now();
        let mut estado = self.estado.lock().await;
        if let Some((vale_ate, situacao)) = estado.conferida
            && cheguei < vale_ate
        {
            return responder(situacao);
        }
        // Quem esperou por uma conferência que falhou recebe a mesma falha, sem tentar em fila.
        if let Some((quando, erro)) = &estado.falha
            && *quando > cheguei
        {
            return Err(erro.clone());
        }
        match atualizar(&self.pool, self.migracoes).await {
            Ok(situacao) => {
                let limpar = estado
                    .limpo
                    .is_none_or(|quando| quando.elapsed() > LIMPAR_DE_NOVO);
                if limpar && situacao == Situacao::EmDia {
                    estado.limpo = Some(Instant::now());
                    if let Err(erro) = envio::apagar_antigos(&self.pool).await {
                        log::warn!("não consegui apagar os envios antigos: {erro}");
                    }
                    if let Err(erro) = imagens_home::apagar_sem_uso(&self.pool).await {
                        log::warn!("não consegui apagar as fotos sem uso: {erro}");
                    }
                    if let Err(erro) = anotacoes::limpar_versoes(&self.pool).await {
                        log::warn!("não consegui apagar as versões antigas das notas: {erro}");
                    }
                }
                estado.conferida = Some((Instant::now() + CONFERIR_DE_NOVO, situacao));
                responder(situacao)
            }
            Err(_) if matches!(estado.conferida, Some((_, Situacao::EmDia))) => {
                estado.conferida = Some((Instant::now() + TENTAR_DE_NOVO, Situacao::EmDia));
                Ok(())
            }
            Err(erro) => {
                estado.falha = Some((Instant::now(), erro.clone()));
                Err(erro)
            }
        }
    }
}

fn responder(situacao: Situacao) -> Result<(), ErroApi> {
    if situacao == Situacao::AppAntigo {
        return Err(ErroApi::app_antigo());
    }
    Ok(())
}

fn situacao(aplicadas: &[i32], migracoes: Migracoes) -> Situacao {
    let conhecida = |numero: &i32| migracoes.iter().any(|(meu, ..)| meu == numero);
    if !aplicadas.iter().all(conhecida) {
        Situacao::AppAntigo
    } else if migracoes
        .iter()
        .all(|(numero, ..)| aplicadas.contains(numero))
    {
        Situacao::EmDia
    } else {
        Situacao::FaltaAplicar
    }
}

async fn ler_aplicadas(conexao: &mut PgConnection) -> Result<Vec<i32>, sqlx::Error> {
    const TABELA_NAO_EXISTE: &str = "42P01";
    match sqlx::query_scalar("SELECT numero FROM migracoes")
        .fetch_all(conexao)
        .await
    {
        Err(erro) if codigo_do_banco(&erro).as_deref() == Some(TABELA_NAO_EXISTE) => Ok(Vec::new()),
        resultado => resultado,
    }
}

/// Prepara um banco vazio para uma conta nova.
pub async fn criar_conta(pool: &PgPool) -> Result<(), ErroApi> {
    let mut transacao = pool.begin().await?;
    transacao.execute(CONTA_NOVA).await?;
    transacao.commit().await?;
    aplicar(pool, MIGRACOES).await
}

pub async fn aplicar(pool: &PgPool, migracoes: Migracoes) -> Result<(), ErroApi> {
    responder(atualizar(pool, migracoes).await?)
}

async fn atualizar(pool: &PgPool, migracoes: Migracoes) -> Result<Situacao, ErroApi> {
    let mut conexao = pool.acquire().await?;
    let antes = situacao(&ler_aplicadas(&mut conexao).await?, migracoes);
    if antes != Situacao::FaltaAplicar {
        return Ok(antes);
    }

    let mut transacao = conexao.begin().await?;
    // O banco que ficou aqui quando os dados foram para a nuvem é só para consulta.
    transacao.execute("SET TRANSACTION READ WRITE").await?;
    esperar_a_vez(&mut transacao, TRAVA_DA_ESTRUTURA).await?;
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS migracoes ( \
             numero integer PRIMARY KEY, \
             arquivo varchar(80) NOT NULL, \
             aplicada_em timestamptz NOT NULL DEFAULT now())",
    )
    .execute(&mut *transacao)
    .await?;
    let aplicadas = ler_aplicadas(&mut transacao).await?;
    if situacao(&aplicadas, migracoes) == Situacao::AppAntigo {
        return Ok(Situacao::AppAntigo);
    }
    for &(numero, arquivo, sql) in migracoes {
        if aplicadas.contains(&numero) {
            continue;
        }
        log::info!("aplicando a migração {arquivo}");
        transacao.execute(sql).await?;
        sqlx::query("INSERT INTO migracoes (numero, arquivo) VALUES ($1, $2)")
            .bind(numero)
            .bind(arquivo)
            .execute(&mut *transacao)
            .await?;
    }
    transacao.commit().await?;
    Ok(Situacao::EmDia)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_lista_tem_todos_os_arquivos_da_pasta() {
        let pasta = concat!(env!("CARGO_MANIFEST_DIR"), "/../api/migracoes");
        let mut na_pasta: Vec<String> = std::fs::read_dir(pasta)
            .unwrap()
            .map(|entrada| entrada.unwrap().file_name().into_string().unwrap())
            .filter(|nome| nome.ends_with(".sql"))
            .collect();
        na_pasta.sort();
        let na_lista: Vec<&str> = MIGRACOES.iter().map(|(_, arquivo, _)| *arquivo).collect();
        assert_eq!(na_lista, na_pasta);
        for (numero, arquivo, _) in MIGRACOES {
            assert!(arquivo.starts_with(&format!("{numero:03}_")), "{arquivo}");
        }
    }

    #[test]
    fn reconhece_banco_antigo_em_dia_e_mais_novo() {
        let todas: Vec<i32> = MIGRACOES.iter().map(|(numero, ..)| *numero).collect();
        assert_eq!(situacao(&[], MIGRACOES), Situacao::FaltaAplicar);
        assert_eq!(situacao(&todas[1..], MIGRACOES), Situacao::FaltaAplicar);
        assert_eq!(situacao(&todas, MIGRACOES), Situacao::EmDia);
        let mut nova = todas.clone();
        nova.push(9999);
        assert_eq!(situacao(&nova, MIGRACOES), Situacao::AppAntigo);
        assert_eq!(situacao(&[9999], MIGRACOES), Situacao::AppAntigo);
    }
}
