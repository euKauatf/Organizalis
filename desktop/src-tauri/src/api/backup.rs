use std::{
    fs,
    io::{self, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    time::Duration,
};

use axum::{Extension, Json, Router, routing::get};
use chrono::{Local, NaiveDateTime};
use nucleo::{
    comum::{Corpo, ErroApi},
    conexao::Conexao,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tokio::sync::{Mutex, MutexGuard};

use super::ROTA_BACKUP;
use crate::ferramentas::{FalhaDaFerramenta, Ferramentas, rodar};

const FORMATO_DATA: &str = "%Y-%m-%d-%H%M%S";
const ARQUIVO_BANCO: &str = "brain_db.dump";
pub(crate) const ARQUIVO_DAS_CONTAS: &str = "contas.dump";
pub(crate) const ARQUIVO_DA_LISTA: &str = "CONTAS.txt";
const SUFIXO_PARCIAL: &str = ".parcial";
pub(crate) const SUFIXO_AUTOMATICO: &str = "-automatico";
const AUTOMATICOS_GUARDADOS: usize = 4;
pub(crate) const ARQUIVO_AJUDA: &str = "COMO-RESTAURAR.txt";
const AJUDA: &str = include_str!("como_restaurar.txt");
const FALHA_AO_GRAVAR: &str =
    "Não consegui gravar o backup. Confira o espaço em disco e tente de novo.";
const JA_TEM_UM: &str = "Já tem um backup em andamento.";
const FALHA_AO_LER: &str = "Não consegui ler a pasta de backups.";

static EM_ANDAMENTO: Mutex<()> = Mutex::const_new(());

/// Os dois backups ficam na mesma pasta, e cada um só enxerga e só apaga os seus.
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Tipo {
    /// O banco a que este computador está ligado direto.
    Daqui,
    /// Todas as contas do servidor.
    Contas,
}

impl Tipo {
    fn prefixo(self) -> &'static str {
        match self {
            Self::Daqui => "organizalis-",
            Self::Contas => "organizalis-contas-",
        }
    }

    /// Sem este arquivo, a pasta não é um backup.
    fn principal(self) -> &'static str {
        match self {
            Self::Daqui => ARQUIVO_BANCO,
            Self::Contas => ARQUIVO_DAS_CONTAS,
        }
    }

    fn e_dele(self, arquivo: &str) -> bool {
        arquivo == self.principal()
            || arquivo == ARQUIVO_AJUDA
            || self == Self::Contas
                && (arquivo == ARQUIVO_DA_LISTA
                    || arquivo.strip_suffix(".dump").is_some_and(nome_de_banco))
    }

    pub(crate) fn nome_novo(self, sufixo: &str) -> String {
        let agora = Local::now().format(FORMATO_DATA);
        format!("{}{agora}{sufixo}", self.prefixo())
    }
}

/// O nome vira arquivo e vem do servidor, então só passa o formato que ele cria.
pub(crate) fn nome_de_banco(nome: &str) -> bool {
    nome.strip_prefix("conta_").is_some_and(|codigo| {
        codigo.len() == 16
            && codigo
                .bytes()
                .all(|letra| matches!(letra, b'0'..=b'9' | b'a'..=b'f'))
    })
}

pub(crate) async fn esperar_a_vez() -> MutexGuard<'static, ()> {
    EM_ANDAMENTO.lock().await
}

pub(crate) fn pegar_a_vez() -> Result<MutexGuard<'static, ()>, ErroApi> {
    EM_ANDAMENTO
        .try_lock()
        .map_err(|_| ErroApi::conflito(JA_TEM_UM))
}

#[derive(Clone)]
struct Origem {
    conexao: Conexao,
    backups: PathBuf,
}

#[derive(Deserialize)]
struct Pedido {}

#[derive(Serialize)]
pub(crate) struct Backup {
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
        Self {
            conexao,
            backups: pasta_dos_backups(documentos),
        }
    }
}

pub(crate) fn pasta_dos_backups(documentos: &Path) -> PathBuf {
    std::env::var_os("ORGANIZALIS_BACKUPS")
        .map(PathBuf::from)
        .unwrap_or_else(|| documentos.join("Organizalis-backups"))
}

pub fn rotas(documentos: &Path, conexao: Conexao) -> Router<PgPool> {
    Router::new()
        .route(ROTA_BACKUP, get(listar_backups).post(criar_backup))
        .layer(Extension(Origem::nova(documentos, conexao)))
}

/// Faz um backup e devolve o caminho do arquivo do banco.
pub async fn fazer(documentos: &Path, conexao: Conexao) -> Result<PathBuf, ErroApi> {
    let origem = Origem::nova(documentos, conexao);
    let _trava = esperar_a_vez().await;
    let backup = gerar(&origem, "").await?;
    Ok(origem.backups.join(backup.nome).join(ARQUIVO_BANCO))
}

/// Faz o backup automático se o último, feito à mão ou não, tem `dias` ou mais. Devolve se fez.
pub async fn fazer_se_passou(
    documentos: &Path,
    conexao: Conexao,
    dias: i64,
) -> Result<bool, ErroApi> {
    let origem = Origem::nova(documentos, conexao);
    let _trava = esperar_a_vez().await;
    if dias_desde_o_ultimo(documentos, Tipo::Daqui)
        .await?
        .is_some_and(|passados| passados < dias)
    {
        return Ok(false);
    }
    gerar(&origem, SUFIXO_AUTOMATICO).await?;
    limpar_automaticos(origem.backups, Tipo::Daqui).await;
    Ok(true)
}

pub(crate) async fn limpar_automaticos(raiz: PathBuf, tipo: Tipo) {
    if let Err(erro) = em_segundo_plano(move || apagar_automaticos_antigos(&raiz, tipo)).await {
        log::error!("não consegui apagar os backups automáticos antigos: {erro}");
    }
}

pub(crate) async fn dias_desde_o_ultimo(
    documentos: &Path,
    tipo: Tipo,
) -> Result<Option<i64>, ErroApi> {
    let backups = ler_todos(pasta_dos_backups(documentos), tipo).await?;
    Ok(dias_ate(&backups, Local::now().naive_local()))
}

pub(crate) async fn ler_todos(raiz: PathBuf, tipo: Tipo) -> Result<Vec<Backup>, ErroApi> {
    em_segundo_plano(move || listar(&raiz, tipo))
        .await
        .map_err(|erro| falha(&erro, FALHA_AO_LER))
}

/// Um backup com data no futuro, de quando o relógio estava errado, não conta.
fn dias_ate(backups: &[Backup], agora: NaiveDateTime) -> Option<i64> {
    backups
        .iter()
        .filter(|backup| backup.criado_em <= agora)
        .map(|backup| (agora - backup.criado_em).num_days())
        .min()
}

async fn listar_backups(
    Extension(origem): Extension<Origem>,
) -> Result<Json<ListaBackups>, ErroApi> {
    let pasta = origem.backups.display().to_string();
    let backups = ler_todos(origem.backups, Tipo::Daqui).await?;
    Ok(Json(ListaBackups { pasta, backups }))
}

async fn criar_backup(
    Extension(origem): Extension<Origem>,
    Corpo(Pedido {}): Corpo<Pedido>,
) -> Result<Json<Backup>, ErroApi> {
    let trava = pegar_a_vez()?;
    // Numa tarefa à parte, fechar a página no meio não deixa o backup pela metade.
    tokio::spawn(async move {
        let _trava = trava;
        gerar(&origem, "").await
    })
    .await
    .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?
    .map(Json)
}

async fn gerar(origem: &Origem, sufixo: &str) -> Result<Backup, ErroApi> {
    let parcial = abrir_pasta(&origem.backups, &Tipo::Daqui.nome_novo(sufixo))?;
    let copiado = copiar_banco(&parcial.join(ARQUIVO_BANCO), &origem.conexao, &[]).await;
    let destino = fechar_pasta(parcial, copiado, vec![(ARQUIVO_AJUDA, AJUDA.to_string())]).await?;

    em_segundo_plano(move || {
        ler_backup(&destino, Tipo::Daqui)?
            .ok_or_else(|| io::Error::other("o backup pronto não foi encontrado"))
    })
    .await
    .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))
}

/// Cria a pasta com um nome provisório, que `fechar_pasta` troca quando o backup está inteiro.
pub(crate) fn abrir_pasta(raiz: &Path, nome: &str) -> Result<PathBuf, ErroApi> {
    let parcial = raiz.join(format!("{nome}{SUFIXO_PARCIAL}"));
    fs::create_dir_all(raiz)
        .and_then(|()| apagar_sobras(raiz))
        .and_then(|()| fs::create_dir(&parcial))
        .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?;
    Ok(parcial)
}

/// Grava os textos e dá o nome final à pasta. Se algo falhou, apaga o que foi copiado.
pub(crate) async fn fechar_pasta(
    parcial: PathBuf,
    copiado: Result<(), ErroApi>,
    textos: Vec<(&'static str, String)>,
) -> Result<PathBuf, ErroApi> {
    let destino = parcial.with_extension("");
    let pronto = match copiado {
        Ok(()) => {
            let (parcial, destino) = (parcial.clone(), destino.clone());
            em_segundo_plano(move || {
                for (nome, texto) in textos {
                    fs::write(parcial.join(nome), texto)?;
                }
                renomear(&parcial, &destino)
            })
            .await
            .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))
        }
        Err(erro) => Err(erro),
    };
    if let Err(erro) = pronto {
        if let Err(sobra) = fs::remove_dir_all(&parcial) {
            log::error!("não consegui apagar o backup incompleto: {sobra}");
        }
        return Err(erro);
    }
    Ok(destino)
}

pub(crate) async fn copiar_banco(
    arquivo: &Path,
    conexao: &Conexao,
    extras: &[&str],
) -> Result<(), ErroApi> {
    let ferramentas = Ferramentas::achar();

    let mut copiar = ferramentas.comando("pg_dump");
    copiar.arg("--format=custom").arg("--file").arg(arquivo);
    copiar.args(extras);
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
        let arquivo = arquivo.to_path_buf();
        em_segundo_plano(move || tirar_marcas_do_servico(&arquivo))
            .await
            .map_err(|erro| falha(&erro, FALHA_AO_GRAVAR))?;
    }

    let mut conferir = ferramentas.comando("pg_restore");
    conferir.arg("--list").arg(arquivo);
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

fn listar(raiz: &Path, tipo: Tipo) -> io::Result<Vec<Backup>> {
    let itens = match fs::read_dir(raiz) {
        Ok(itens) => itens,
        Err(erro) if erro.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(erro) => return Err(erro),
    };
    let mut backups = Vec::new();
    for item in itens {
        let pasta = item?.path();
        match ler_backup(&pasta, tipo) {
            Ok(Some(backup)) => backups.push(backup),
            Ok(None) => {}
            Err(erro) => log::error!("não consegui ler {}: {erro}", pasta.display()),
        }
    }
    backups.sort_by_key(|backup| std::cmp::Reverse(backup.criado_em));
    Ok(backups)
}

fn ler_backup(pasta: &Path, tipo: Tipo) -> io::Result<Option<Backup>> {
    let Some(nome) = pasta.file_name().and_then(|nome| nome.to_str()) else {
        return Ok(None);
    };
    let Some(criado_em) = ler_data(nome, tipo) else {
        return Ok(None);
    };
    if !pasta.join(tipo.principal()).is_file() {
        return Ok(None);
    }
    Ok(Some(Backup {
        nome: nome.to_string(),
        criado_em,
        tamanho: medir(pasta)?,
    }))
}

fn ler_data(nome: &str, tipo: Tipo) -> Option<NaiveDateTime> {
    let data = nome.strip_prefix(tipo.prefixo())?;
    let data = data.strip_suffix(SUFIXO_AUTOMATICO).unwrap_or(data);
    NaiveDateTime::parse_from_str(data, FORMATO_DATA).ok()
}

/// Só os automáticos, e só se dentro deles não houver nada além do que o app pôs.
fn apagar_automaticos_antigos(raiz: &Path, tipo: Tipo) -> io::Result<()> {
    let antigos = listar(raiz, tipo)?
        .into_iter()
        .filter(|backup| backup.nome.ends_with(SUFIXO_AUTOMATICO))
        .skip(AUTOMATICOS_GUARDADOS);
    for backup in antigos {
        let pasta = raiz.join(&backup.nome);
        if so_tem_o_backup(&pasta, tipo)? {
            fs::remove_dir_all(pasta)?;
        }
    }
    Ok(())
}

fn so_tem_o_backup(pasta: &Path, tipo: Tipo) -> io::Result<bool> {
    for item in fs::read_dir(pasta)? {
        if !item?
            .file_name()
            .to_str()
            .is_some_and(|nome| tipo.e_dele(nome))
        {
            return Ok(false);
        }
    }
    Ok(true)
}

fn apagar_sobras(raiz: &Path) -> io::Result<()> {
    for item in fs::read_dir(raiz)? {
        let item = item?;
        let nome = item.file_name();
        let sobra = nome
            .to_str()
            .and_then(|nome| nome.strip_suffix(SUFIXO_PARCIAL))
            .is_some_and(|nome| {
                [Tipo::Daqui, Tipo::Contas]
                    .iter()
                    .any(|&tipo| ler_data(nome, tipo).is_some())
            });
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

pub(crate) fn falha(motivo: &dyn std::fmt::Display, mensagem: &str) -> ErroApi {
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

    fn pasta_de_teste() -> PathBuf {
        std::env::temp_dir().join(format!("organizalis-{}", uuid::Uuid::new_v4()))
    }

    fn criar(raiz: &Path, nome: &str) {
        let pasta = raiz.join(nome);
        fs::create_dir_all(&pasta).unwrap();
        fs::write(pasta.join(ARQUIVO_BANCO), "dados").unwrap();
        fs::write(pasta.join(ARQUIVO_AJUDA), AJUDA).unwrap();
    }

    #[test]
    fn so_os_automaticos_antigos_sao_apagados() {
        let raiz = pasta_de_teste();
        for dia in 1..=7 {
            criar(
                &raiz,
                &format!("organizalis-2026-11-0{dia}-101500-automatico"),
            );
        }
        fs::write(
            raiz.join("organizalis-2026-11-01-101500-automatico/minha.txt"),
            "",
        )
        .unwrap();
        let outros = [
            "organizalis-2026-01-01-101500",
            "organizalis-2026-01-02-101500-antes-da-etapa-2",
            "fotos",
        ];
        outros.iter().for_each(|nome| criar(&raiz, nome));

        apagar_automaticos_antigos(&raiz, Tipo::Daqui).unwrap();
        let mut restantes: Vec<_> = fs::read_dir(&raiz)
            .unwrap()
            .map(|item| item.unwrap().file_name().into_string().unwrap())
            .collect();
        fs::remove_dir_all(&raiz).unwrap();
        restantes.sort();

        let mut esperados: Vec<_> = [1, 4, 5, 6, 7]
            .iter()
            .map(|dia| format!("organizalis-2026-11-0{dia}-101500-automatico"))
            .chain(outros.map(String::from))
            .collect();
        esperados.sort();
        assert_eq!(restantes, esperados);
    }

    #[test]
    fn dias_contam_do_backup_mais_novo_que_nao_esta_no_futuro() {
        let raiz = pasta_de_teste();
        let agora = ler_data("organizalis-2026-11-20-101500", Tipo::Daqui).unwrap();
        assert_eq!(dias_ate(&listar(&raiz, Tipo::Daqui).unwrap(), agora), None);
        for nome in [
            "organizalis-2026-11-01-101500",
            "organizalis-2026-11-13-101501-automatico",
            "organizalis-2027-01-01-101500",
        ] {
            criar(&raiz, nome);
        }
        let backups = listar(&raiz, Tipo::Daqui).unwrap();
        fs::remove_dir_all(&raiz).unwrap();
        assert_eq!(dias_ate(&backups, agora), Some(6));
    }

    #[test]
    fn cada_tipo_so_apaga_os_seus() {
        const PESSOA: &str = "conta_0123456789abcdef.dump";
        let raiz = pasta_de_teste();
        let contas = |dia: u32| format!("organizalis-contas-2026-11-0{dia}-101500-automatico");
        for dia in 1..=6 {
            let pasta = raiz.join(contas(dia));
            fs::create_dir_all(&pasta).unwrap();
            for nome in [ARQUIVO_DAS_CONTAS, ARQUIVO_DA_LISTA, ARQUIVO_AJUDA, PESSOA] {
                fs::write(pasta.join(nome), "dados").unwrap();
            }
            criar(
                &raiz,
                &format!("organizalis-2026-11-0{dia}-101500-automatico"),
            );
        }
        fs::write(raiz.join(contas(1)).join("minha.dump"), "").unwrap();
        fs::create_dir(raiz.join("organizalis-contas-2026-11-09-101500.parcial")).unwrap();

        assert_eq!(listar(&raiz, Tipo::Daqui).unwrap().len(), 6);
        assert_eq!(listar(&raiz, Tipo::Contas).unwrap().len(), 6);
        apagar_automaticos_antigos(&raiz, Tipo::Contas).unwrap();
        apagar_sobras(&raiz).unwrap();
        let daqui = listar(&raiz, Tipo::Daqui).unwrap().len();
        let mut restantes: Vec<_> = listar(&raiz, Tipo::Contas)
            .unwrap()
            .into_iter()
            .map(|backup| backup.nome)
            .collect();
        let total = fs::read_dir(&raiz).unwrap().count();
        fs::remove_dir_all(&raiz).unwrap();
        restantes.sort();
        assert_eq!(restantes, [1, 3, 4, 5, 6].map(contas));
        assert_eq!((daqui, total), (6, 11));
    }

    #[test]
    fn so_o_nome_que_o_servidor_cria_vira_arquivo() {
        assert!(nome_de_banco("conta_0123456789abcdef"));
        for nome in [
            "conta_0123456789abcde",
            "conta_0123456789ABCDEF",
            "conta_../../0123456789",
            "postgres",
            "",
        ] {
            assert!(!nome_de_banco(nome), "{nome}");
        }
    }

    /// Precisa de um PostgreSQL só de teste, com o endereço em `ORGANIZALIS_TESTE_DONO`.
    #[tokio::test]
    #[ignore = "precisa de um PostgreSQL de teste"]
    async fn o_backup_do_banco_sai_inteiro() {
        let conexao =
            Conexao::do_endereco(&std::env::var("ORGANIZALIS_TESTE_DONO").unwrap()).unwrap();
        assert!(conexao.servidor.starts_with("127.0.0."));
        assert!(std::env::var_os("ORGANIZALIS_BACKUPS").is_none());
        let raiz = pasta_de_teste();

        let arquivo = fazer(&raiz, conexao.clone()).await.ok().unwrap();
        assert!(arquivo.is_file());
        assert!(arquivo.with_file_name(ARQUIVO_AJUDA).is_file());
        assert!(
            !fazer_se_passou(&raiz, conexao.clone(), 7)
                .await
                .ok()
                .unwrap()
        );
        fs::remove_dir_all(&raiz).unwrap();

        assert!(
            fazer_se_passou(&raiz, conexao.clone(), 7)
                .await
                .ok()
                .unwrap()
        );
        let prontos = listar(&pasta_dos_backups(&raiz), Tipo::Daqui).unwrap();
        assert_eq!(prontos.len(), 1);
        assert!(prontos[0].nome.ends_with(SUFIXO_AUTOMATICO));

        let sem_banco = Conexao {
            banco: "nao_existe".to_string(),
            ..conexao
        };
        assert!(fazer(&raiz, sem_banco).await.is_err());
        let restantes = fs::read_dir(pasta_dos_backups(&raiz)).unwrap().count();
        fs::remove_dir_all(&raiz).unwrap();
        assert_eq!(restantes, 1);
    }
}
