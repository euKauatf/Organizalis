use axum::{
    Json,
    extract::{Path, State},
};
use chrono::{DateTime, TimeDelta, Utc};
use serde::Serialize;
use sqlx::{FromRow, PgConnection, PgPool};

use super::{super::comum::ErroApi, conferir_se_existe, ser_momento, texto::texto_do_html};

const NAO_EXISTE: &str = "Essa versão não está mais guardada.";
const MINUTOS_ENTRE_VERSOES: i64 = 10;
const LETRAS_DO_CORTE: usize = 300;
const PARTE_DO_CORTE: usize = 4;
const DIAS_GUARDADA: i32 = 30;
const DIAS_COM_TODAS: i32 = 2;
const MAXIMO_NO_BANCO: i64 = 20 * 1024 * 1024;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Motivo {
    Comum,
    /// Um trecho grande saiu de uma vez.
    Corte,
    /// O texto ia dar lugar a uma versão antiga.
    Volta,
}

impl Motivo {
    fn como_texto(self) -> &'static str {
        match self {
            Self::Comum => "comum",
            Self::Corte => "corte",
            Self::Volta => "volta",
        }
    }
}

#[derive(Serialize, FromRow)]
pub struct Resumo {
    id: i32,
    palavras: i32,
    motivo: String,
    #[serde(serialize_with = "ser_momento")]
    escrita_em: Option<DateTime<Utc>>,
}

#[derive(Serialize, FromRow)]
pub struct Versao {
    id: i32,
    conteudo: String,
}

pub async fn listar(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
) -> Result<Json<Vec<Resumo>>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    conferir_se_existe(&mut conexao, item_id).await?;
    let versoes = sqlx::query_as(
        "SELECT id, palavras, motivo, COALESCE(escrita_em, guardada_em) AS escrita_em \
         FROM anotacoes_versoes \
         WHERE anotacao_id = $1 AND guardada_em > now() - make_interval(days => $2) \
         ORDER BY id DESC",
    )
    .bind(item_id)
    .bind(DIAS_GUARDADA)
    .fetch_all(&mut *conexao)
    .await?;
    Ok(Json(versoes))
}

pub async fn ler(
    State(pool): State<PgPool>,
    Path((item_id, versao_id)): Path<(i32, i32)>,
) -> Result<Json<Versao>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    conferir_se_existe(&mut conexao, item_id).await?;
    let versao = sqlx::query_as(
        "SELECT id, conteudo FROM anotacoes_versoes WHERE id = $1 AND anotacao_id = $2",
    )
    .bind(versao_id)
    .bind(item_id)
    .fetch_optional(&mut *conexao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;
    Ok(Json(versao))
}

/// Diz se o texto que vai sair merece ficar guardado, e por quê.
pub fn motivo(
    antes: &str,
    depois: &str,
    continua_escrevendo: bool,
    ultima: Option<DateTime<Utc>>,
) -> Option<Motivo> {
    if antes.is_empty() {
        return None;
    }
    if trocou_trecho_grande(&texto_do_html(antes), &texto_do_html(depois)) {
        return Some(Motivo::Corte);
    }
    let recente = ultima
        .is_some_and(|quando| Utc::now() - quando < TimeDelta::minutes(MINUTOS_ENTRE_VERSOES));
    (!continua_escrevendo || !recente).then_some(Motivo::Comum)
}

/// O trecho que saiu é o que sobra entre o começo e o fim que os dois textos têm iguais.
fn trocou_trecho_grande(antes: &[char], depois: &[char]) -> bool {
    let comeco = antes.iter().zip(depois).take_while(|(a, b)| a == b).count();
    let fim = antes[comeco..]
        .iter()
        .rev()
        .zip(depois[comeco..].iter().rev())
        .take_while(|(a, b)| a == b)
        .count();
    let saiu = antes.len() - comeco - fim;
    saiu > LETRAS_DO_CORTE && saiu * PARTE_DO_CORTE > antes.len()
}

/// Se a última versão já tem este texto, ela só recebe o novo motivo.
pub async fn guardar(
    conexao: &mut PgConnection,
    item_id: i32,
    conteudo: &str,
    escrita_em: Option<DateTime<Utc>>,
    motivo: Motivo,
) -> Result<(), sqlx::Error> {
    let palavras = texto_do_html(conteudo)
        .split(|letra| *letra == ' ')
        .filter(|palavra| !palavra.is_empty())
        .count();
    sqlx::query(
        "WITH ultima AS (\
             SELECT id, conteudo FROM anotacoes_versoes \
             WHERE anotacao_id = $1 ORDER BY id DESC LIMIT 1\
         ), repetida AS (\
             UPDATE anotacoes_versoes v SET motivo = $5, guardada_em = now() FROM ultima u \
             WHERE v.id = u.id AND u.conteudo = $2 AND $5 <> 'comum'\
         ) \
         INSERT INTO anotacoes_versoes (anotacao_id, conteudo, palavras, escrita_em, motivo) \
         SELECT $1, $2, $3, $4, $5 WHERE NOT EXISTS (SELECT 1 FROM ultima WHERE conteudo = $2)",
    )
    .bind(item_id)
    .bind(conteudo)
    .bind(palavras as i32)
    .bind(escrita_em)
    .bind(motivo.como_texto())
    .execute(conexao)
    .await?;
    Ok(())
}

/// Depois de dois dias, fica a primeira de cada dia e as que vieram antes de um corte ou de uma volta.
pub async fn limpar(pool: &PgPool) -> Result<(), sqlx::Error> {
    let mut transacao = pool.begin().await?;
    let apagadas = sqlx::query(
        "WITH postas AS (\
             SELECT id, motivo, guardada_em, \
                 row_number() OVER (\
                     PARTITION BY anotacao_id, (guardada_em AT TIME ZONE 'America/Sao_Paulo')::date \
                     ORDER BY id\
                 ) AS no_dia, \
                 sum(pg_column_size(conteudo)) OVER (ORDER BY guardada_em DESC, id DESC) AS soma \
             FROM anotacoes_versoes\
         ) \
         DELETE FROM anotacoes_versoes v USING postas p WHERE v.id = p.id AND (\
             p.guardada_em < now() - make_interval(days => $1) \
             OR (p.motivo = 'comum' AND p.no_dia > 1 \
                 AND p.guardada_em < now() - make_interval(days => $2)) \
             OR p.soma > $3\
         )",
    )
    .bind(DIAS_GUARDADA)
    .bind(DIAS_COM_TODAS)
    .bind(MAXIMO_NO_BANCO)
    .execute(&mut *transacao)
    .await?
    .rows_affected();
    transacao.commit().await?;
    if apagadas > 0 {
        log::info!("versões antigas das notas: {apagadas} foram apagadas");
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    fn paragrafo(letra: &str, vezes: usize) -> String {
        format!("<p>{}</p>", letra.repeat(vezes))
    }

    #[test]
    fn guarda_ao_abrir_e_depois_de_dez_minutos() {
        let agora = Utc::now();
        let ha = |minutos| Some(agora - TimeDelta::minutes(minutos));
        let muda = |continua, ultima| motivo("<p>um</p>", "<p>um dois</p>", continua, ultima);
        assert_eq!(muda(false, ha(1)), Some(Motivo::Comum));
        assert_eq!(muda(true, ha(1)), None);
        assert_eq!(muda(true, ha(11)), Some(Motivo::Comum));
        assert_eq!(muda(true, None), Some(Motivo::Comum));
    }

    #[test]
    fn nota_vazia_nao_vira_versao() {
        assert_eq!(motivo("", "<p>um</p>", false, None), None);
    }

    #[test]
    fn guarda_antes_de_um_corte_mesmo_logo_depois_de_outra() {
        let ultima = Some(Utc::now());
        let antes = format!("{}{}", paragrafo("a", 400), paragrafo("b", 400));
        let muda = |depois: &str| motivo(&antes, depois, true, ultima);
        assert_eq!(muda(""), Some(Motivo::Corte));
        assert_eq!(muda(&paragrafo("a", 400)), Some(Motivo::Corte));
        assert_eq!(muda(&paragrafo("c", 800)), Some(Motivo::Corte));
        assert_eq!(muda(&format!("{antes}<p>mais</p>")), None);
        assert_eq!(muda(&antes.replacen("aaaaaaaaaa", "", 1)), None);
        assert_eq!(
            muda(&antes.replace("<p>", "<h2>").replace("</p>", "</h2>")),
            None
        );
    }

    #[test]
    fn trecho_curto_ou_pequeno_perto_do_todo_nao_e_corte() {
        let ultima = Some(Utc::now());
        assert_eq!(motivo(&paragrafo("a", 300), "", true, ultima), None);
        let longo = format!("{}{}", paragrafo("a", 4000), paragrafo("b", 400));
        assert_eq!(motivo(&longo, &paragrafo("a", 4000), true, ultima), None);
    }
}
