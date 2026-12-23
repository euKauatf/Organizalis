use std::{
    fs,
    io::{self, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    time::Duration,
};

use axum::{Extension, Json, Router, routing::get};
use chrono::{Local, NaiveDateTime};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tokio::sync::Mutex;

use super::{
    ROTA_BACKUP,
    comum::{Corpo, ErroApi},
};
use crate::{
    conexao::Conexao,
    ferramentas::{FalhaDaFerramenta, Ferramentas, rodar},
};

const PREFIXO: &str = "organizalis-";
const FORMATO_DATA: &str = "%Y-%m-%d-%H%M%S";
const ARQUIVO_BANCO: &str = "brain_db.dump";
const SUFIXO_PARCIAL: &str = ".parcial";
const ARQUIVO_AJUDA: &str = "COMO-RESTAURAR.txt";
const AJUDA: &str = include_str!("como_restaurar.txt");
const FALHA_AO_GRAVAR: &str =
    "Não consegui gravar o backup. Confira o espaço em disco e tente de novo.";

static EM_ANDAMENTO: Mutex<()> = Mutex::const_new(());

#[derive(Clone)]
struct Origem {
    conexao: Conexao,
    backups: PathBuf,
}

#[derive(Deserialize)]
struct Pedido {}

#[derive(Serialize)]
struct Backup {
    nome: String,
    criado_em: NaiveDateTime,
    tamanho: u64,
}

#[derive(Serialize)]
struct ListaBackups {
    pasta: String,
    backups: Vec<Backup>,
}

impl Origem {
    fn nova(documentos: &Path, conexao: Conexao) -> Self {
        let backups = std::env::var_os("ORGANIZALIS_BACKUPS")
            .map(PathBuf::from)
            .unwrap_or_else(|| documentos.join("Organizalis-backups"));
        Self { conexao, backups }
    }
}

pub fn rotas(documentos: &Path, conexao: Conexao) -> Router<PgPool> {
    Router::new()
        .route(ROTA_BACKUP, get(listar_backups).post(criar_backup))
        .layer(Extension(Origem::nova(documentos, conexao)))
}

/// Faz um backup e devolve o caminho do arquivo do banco.
pub async fn fazer(documentos: &Path, conexao: Conexao) -> Result<PathBuf, ErroApi> {
    let origem = Origem::nova(documentos, conexao);
    let _trava = EM_ANDAMENTO.lock().await;
    let backup = gerar(&origem).await?;
    Ok(origem.backups.join(backup.nome).join(ARQUIVO_BANCO))
}

async fn listar_backups(
    Extension(origem): Extension<Origem>,
) -> Result<Json<ListaBackups>, ErroApi> {
    let pasta = origem.backups.display().to_string();
    let backups = em_segundo_plano(move || listar(&origem.backups))
        .await
        .map_err(|erro| falha(&erro, "Não consegui ler a pasta de backups."))?;
    Ok(Json(ListaBackups { pasta, backups }))
}

async fn criar_backup(
    Extension(origem): Extension<Origem>,
    Corpo(Pedido {}): Corpo<Pedido>,
) -> Result<Json<Backup>, ErroApi> {
    let trava = EM_ANDAMENTO
        .try_lock()
        .map_err(|_| ErroApi::conflito("Já tem um backup em andamento."))?;
    // Numa tarefa à parte, fechar a página no meio não deixa o backup pela metade.
    tokio::spawn(async move {
        let _trava = trava;
        gerar(&origem).await
    })
    .await
    .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?
    .map(Json)
}

async fn gerar(origem: &Origem) -> Result<Backup, ErroApi> {
    let nome = format!("{PREFIXO}{}", Local::now().format(FORMATO_DATA));
    let destino = origem.backups.join(&nome);
    let parcial = origem.backups.join(format!("{nome}{SUFIXO_PARCIAL}"));
    fs::create_dir_all(&origem.backups)
        .and_then(|()| apagar_sobras(&origem.backups))
        .and_then(|()| fs::create_dir(&parcial))
        .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?;

    if let Err(erro) = montar(&parcial, &destino, origem).await {
        if let Err(sobra) = fs::remove_dir_all(&parcial) {
            log::error!("não consegui apagar o backup incompleto: {sobra}");
        }
        return Err(erro);
    }

    em_segundo_plano(move || {
        ler_backup(&destino)?.ok_or_else(|| io::Error::other("o backup pronto não foi encontrado"))
    })
    .await
    .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))
}

async fn montar(parcial: &Path, destino: &Path, origem: &Origem) -> Result<(), ErroApi> {
    guardar_banco(parcial, &origem.conexao).await?;

    let parcial = parcial.to_path_buf();
    let destino = destino.to_path_buf();
    em_segundo_plano(move || {
        fs::write(parcial.join(ARQUIVO_AJUDA), AJUDA)?;
        renomear(&parcial, &destino)
    })
    .await
    .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))
}

async fn guardar_banco(pasta: &Path, conexao: &Conexao) -> Result<(), ErroApi> {
    let arquivo = pasta.join(ARQUIVO_BANCO);
    let ferramentas = Ferramentas::achar();

    let mut copiar = ferramentas.comando("pg_dump");
    copiar.arg("--format=custom").arg("--file").arg(&arquivo);
    if !conexao.local() {
        // O serviço pode criar áreas próprias no banco, que o usuário do app não lê.
        copiar.arg("--table=public.*");
    }
    copiar.args(["--dbname", &conexao.banco]);
    ferramentas
        .rodar_no_banco(copiar, conexao)
        .await
        .map_err(|erro| explicar(erro, conexao))?;
    if !conexao.local() {
        let arquivo = arquivo.clone();
        em_segundo_plano(move || tirar_marcas_do_servico(&arquivo))
            .await
            .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?;
    }

    let mut conferir = ferramentas.comando("pg_restore");
    conferir.arg("--list").arg(&arquivo);
    let indice = rodar(conferir)
        .await
        .map_err(|erro| explicar(erro, conexao))?;
    if !indice.contains("TABLE DATA") {
        return Err(falha(
            &"o arquivo do banco saiu sem tabelas",
            "O backup saiu vazio, então descartei. Tente de novo.",
        ));
    }
    Ok(())
}

/// O Neon grava nas colunas uma opção só dele (`pg_attver`), e o PostgreSQL comum recusa a
/// tabela inteira por causa dela. As linhas que a gravam viram comentário, do mesmo tamanho,
/// porque o arquivo guarda o tamanho de cada trecho.
fn tirar_marcas_do_servico(arquivo: &Path) -> io::Result<()> {
    let conteudo = fs::read(arquivo)?;
    let mut saida = fs::OpenOptions::new().write(true).open(arquivo)?;
    for posicao in marcas_do_servico(&conteudo) {
        saida.seek(SeekFrom::Start(posicao as u64))?;
        saida.write_all(b"--")?;
    }
    saida.sync_all()
}

/// Onde começam as linhas `ALTER TABLE ... ALTER COLUMN ... SET (opção=...)` com opção que o
/// PostgreSQL comum não tem. Os dados vão comprimidos, então só a estrutura aparece como texto.
fn marcas_do_servico(conteudo: &[u8]) -> Vec<usize> {
    const INICIO: &[u8] = b"\nALTER TABLE ONLY ";
    conteudo
        .windows(INICIO.len())
        .enumerate()
        .filter(|(_, trecho)| *trecho == INICIO)
        .map(|(posicao, _)| posicao + 1)
        .filter(|&inicio| {
            let resto = &conteudo[inicio..];
            let fim = resto.iter().position(|&letra| letra == b'\n');
            fim.and_then(|fim| std::str::from_utf8(&resto[..fim]).ok())
                .and_then(|linha| linha.split_once(" ALTER COLUMN "))
                .and_then(|(_, coluna)| coluna.split_once(" SET ("))
                .is_some_and(|(_, opcao)| opcao.ends_with(");") && !opcao.starts_with("n_distinct"))
        })
        .collect()
}

fn explicar(erro: FalhaDaFerramenta, conexao: &Conexao) -> ErroApi {
    let mensagem = match &erro {
        FalhaDaFerramenta::Demorou => "O backup demorou demais e foi cancelado.",
        FalhaDaFerramenta::NaoEncontrada(_) => {
            "O backup usa o PostgreSQL, que não está instalado neste computador. Faça o backup no computador que tem."
        }
        FalhaDaFerramenta::Recusou(_) if conexao.local() => {
            "O PostgreSQL não conseguiu gerar o backup. Confira se ele está ligado."
        }
        FalhaDaFerramenta::Recusou(_) => {
            "Não consegui copiar os dados da nuvem. Confira a internet, o limite de uso no painel do serviço e se o PostgreSQL deste computador é da mesma versão do de lá, ou mais novo."
        }
    };
    falha(&erro, mensagem)
}

fn listar(raiz: &Path) -> io::Result<Vec<Backup>> {
    let itens = match fs::read_dir(raiz) {
        Ok(itens) => itens,
        Err(erro) if erro.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(erro) => return Err(erro),
    };
    let mut backups = Vec::new();
    for item in itens {
        let pasta = item?.path();
        match ler_backup(&pasta) {
            Ok(Some(backup)) => backups.push(backup),
            Ok(None) => {}
            Err(erro) => log::error!("não consegui ler {}: {erro}", pasta.display()),
        }
    }
    backups.sort_by_key(|backup| std::cmp::Reverse(backup.criado_em));
    Ok(backups)
}

fn ler_backup(pasta: &Path) -> io::Result<Option<Backup>> {
    let Some(nome) = pasta.file_name().and_then(|nome| nome.to_str()) else {
        return Ok(None);
    };
    let Some(criado_em) = ler_data(nome) else {
        return Ok(None);
    };
    if !pasta.join(ARQUIVO_BANCO).is_file() {
        return Ok(None);
    }
    Ok(Some(Backup {
        nome: nome.to_string(),
        criado_em,
        tamanho: medir(pasta)?,
    }))
}

fn ler_data(nome: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(nome.strip_prefix(PREFIXO)?, FORMATO_DATA).ok()
}

fn apagar_sobras(raiz: &Path) -> io::Result<()> {
    for item in fs::read_dir(raiz)? {
        let item = item?;
        let nome = item.file_name();
        let sobra = nome
            .to_str()
            .and_then(|nome| nome.strip_suffix(SUFIXO_PARCIAL))
            .and_then(ler_data)
            .is_some();
        if sobra
            && item.file_type()?.is_dir()
            && let Err(erro) = fs::remove_dir_all(item.path())
        {
            log::error!("não consegui apagar um backup incompleto antigo: {erro}");
        }
    }
    Ok(())
}

/// O antivírus pode segurar um arquivo recém-gravado e o Windows recusa o rename nessa hora.
fn renomear(de: &Path, para: &Path) -> io::Result<()> {
    for _ in 0..10 {
        if fs::rename(de, para).is_ok() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(300));
    }
    fs::rename(de, para)
}

fn medir(pasta: &Path) -> io::Result<u64> {
    let mut total = 0;
    for item in fs::read_dir(pasta)? {
        let item = item?;
        total += if item.file_type()?.is_dir() {
            medir(&item.path())?
        } else {
            item.metadata()?.len()
        };
    }
    Ok(total)
}

async fn em_segundo_plano<T: Send + 'static>(
    tarefa: impl FnOnce() -> io::Result<T> + Send + 'static,
) -> io::Result<T> {
    tokio::task::spawn_blocking(tarefa)
        .await
        .map_err(io::Error::other)?
}

fn falha(motivo: &dyn std::fmt::Display, mensagem: &str) -> ErroApi {
    log::error!("erro no backup: {motivo}");
    ErroApi::interno(mensagem)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_as_marcas_do_servico_viram_comentario() {
        let marca = "ALTER TABLE ONLY public.a ALTER COLUMN id SET (pg_attver=27223784);\n";
        let comuns = "CREATE TABLE public.a (id integer);\n\
             ALTER TABLE ONLY public.a ALTER COLUMN id SET (n_distinct=5);\n\
             ALTER TABLE ONLY public.a ALTER COLUMN id SET DEFAULT nextval('public.a_id_seq');\n\
             ALTER TABLE ONLY public.a ADD CONSTRAINT a_pkey PRIMARY KEY (id);\n";
        let texto = format!("{comuns}{marca}{marca}\0\u{1}");
        let arquivo =
            std::env::temp_dir().join(format!("organizalis-{}.txt", uuid::Uuid::new_v4()));
        fs::write(&arquivo, &texto).unwrap();
        tirar_marcas_do_servico(&arquivo).unwrap();
        let limpo = fs::read_to_string(&arquivo).unwrap();
        fs::remove_file(&arquivo).unwrap();
        assert_eq!(limpo, texto.replace(marca, &marca.replacen("AL", "--", 1)));
    }
}
