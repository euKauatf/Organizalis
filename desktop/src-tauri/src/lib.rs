mod api;
mod backup_automatico;
mod backup_contas;
mod bandeja;
mod cofre;
mod conta;
mod enderecos;
mod ferramentas;
mod inicio;
mod mudanca;
mod nuvem;
mod opcoes;

use std::net::TcpListener;
use std::str::FromStr;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use nucleo::conexao::Conexao;
use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

use api::Api;
use backup_automatico::BackupAutomatico;
use bandeja::Bandeja;
use conta::Repassador;

const INSTALADO: bool = !cfg!(debug_assertions);
const PORTA_INSTALADO: u16 = 8011;
const PORTA_DESENVOLVIMENTO: u16 = 8001;
const ENTRE_ACENOS: Duration = Duration::from_secs(10 * 60);

static ABRINDO_PRINCIPAL: AtomicBool = AtomicBool::new(false);

struct AtalhoNota(Mutex<Shortcut>);

#[derive(Default)]
struct Ligacao {
    conexao: Option<Conexao>,
    falha_do_cofre: Option<String>,
    falha_da_conta: Option<String>,
    falha_da_porta: Option<String>,
}

struct Banco {
    api: Api,
    ligacao: Mutex<Ligacao>,
    /// Prova, em cada pedido à API, que ele veio da página deste app.
    chave: String,
}

impl Banco {
    fn ligacao(&self) -> std::sync::MutexGuard<'_, Ligacao> {
        self.ligacao
            .lock()
            .unwrap_or_else(|trava| trava.into_inner())
    }

    async fn trocar(&self, conexao: &Conexao) -> Result<(), String> {
        cofre::guardar(conexao)?;
        self.api.ligar(conexao).await;
        let mut ligacao = self.ligacao();
        ligacao.conexao = Some(conexao.clone());
        ligacao.falha_do_cofre = None;
        Ok(())
    }
}

#[derive(Serialize)]
struct SituacaoConexao {
    instalado: bool,
    configurada: bool,
    destino: Option<String>,
    local: bool,
    nuvem_guardada: Option<String>,
    problema: Option<String>,
}

#[derive(Serialize)]
struct SituacaoConta {
    ligada: bool,
    chave: String,
    tem_banco: bool,
    /// Se há uma sessão guardada, mesmo com o app usando o banco direto.
    entrou: bool,
}

#[derive(Serialize)]
struct OpcoesApp {
    instalado: bool,
    versao: String,
    bandeja: bool,
    com_o_windows: bool,
}

#[derive(Deserialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
enum PedidoConexao {
    Endereco { endereco: String },
    Local { senha: String },
    Nuvem,
}

fn atalho_padrao() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

#[cfg(desktop)]
fn registrar_atalho_nota(app: &tauri::App) -> tauri::Result<()> {
    use tauri::Emitter;
    use tauri_plugin_global_shortcut::ShortcutState;

    let atalho = atalho_padrao();
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, _apertado, evento| {
                if evento.state() == ShortcutState::Pressed {
                    let _ = app.emit("atalho-nota-rapida", ());
                }
            })
            .build(),
    )?;
    if let Err(erro) = app.global_shortcut().register(atalho) {
        log::warn!(
            "não consegui registrar Ctrl+Shift+Espaço (outro programa pode estar usando): {erro}"
        );
    }
    Ok(())
}

#[tauri::command]
fn definir_atalho_nota(
    app: tauri::AppHandle,
    estado: tauri::State<'_, AtalhoNota>,
    atalho: String,
) -> Result<(), String> {
    let novo = Shortcut::from_str(&atalho).map_err(|erro| format!("Atalho inválido: {erro}"))?;
    let mut atual = estado
        .0
        .lock()
        .map_err(|_| "Não consegui ler o atalho atual.".to_string())?;
    if *atual == novo && app.global_shortcut().is_registered(novo) {
        return Ok(());
    }
    app.global_shortcut()
        .register(novo)
        .map_err(|_| "Esse atalho já está sendo usado por outro programa.".to_string())?;
    if *atual != novo {
        let _ = app.global_shortcut().unregister(*atual);
    }
    *atual = novo;
    Ok(())
}

#[tauri::command]
fn situacao_conexao(banco: tauri::State<'_, Banco>) -> SituacaoConexao {
    let ligacao = banco.ligacao();
    if banco.api.conta().is_some() {
        return SituacaoConexao {
            instalado: INSTALADO,
            configurada: true,
            destino: None,
            local: false,
            nuvem_guardada: None,
            problema: ligacao.falha_da_porta.clone(),
        };
    }
    let local = ligacao.conexao.as_ref().is_some_and(Conexao::local);
    SituacaoConexao {
        instalado: INSTALADO,
        configurada: ligacao.conexao.is_some(),
        destino: ligacao.conexao.as_ref().map(Conexao::destino),
        local,
        nuvem_guardada: cofre::nuvem()
            .filter(|_| local && recusar_na_copia_de_teste().is_ok())
            .map(|nuvem| nuvem.destino()),
        problema: ligacao
            .falha_da_porta
            .clone()
            .or_else(|| ligacao.falha_da_conta.clone())
            .or_else(|| ligacao.falha_do_cofre.clone()),
    }
}

#[tauri::command]
fn situacao_conta(banco: tauri::State<'_, Banco>) -> SituacaoConta {
    SituacaoConta {
        ligada: banco.api.conta().is_some(),
        chave: banco.chave.clone(),
        tem_banco: banco.ligacao().conexao.is_some(),
        entrou: sessao_guardada().is_ok_and(|sessao| sessao.is_some()),
    }
}

fn sessao_guardada() -> Result<Option<String>, String> {
    recusar_na_copia_de_teste()?;
    Ok(cofre::conta()?.and_then(|conta| conta.sessao))
}

/// Passa a pedir os dados ao servidor, com login. A ligação direta continua guardada.
#[tauri::command]
async fn usar_conta(banco: tauri::State<'_, Banco>) -> Result<(), String> {
    let sessao = sessao_guardada()?;
    let conta = cofre::Conta {
        ligada: true,
        sessao,
    };
    cofre::guardar_conta(&conta)?;
    banco.api.usar_conta(repassador(&banco.chave, conta.sessao));
    banco.ligacao().falha_da_conta = None;
    Ok(())
}

#[tauri::command]
async fn usar_banco(banco: tauri::State<'_, Banco>) -> Result<(), String> {
    let sessao = sessao_guardada()?;
    cofre::guardar_conta(&cofre::Conta {
        ligada: false,
        sessao,
    })?;
    let conexao = banco.ligacao().conexao.clone();
    match conexao {
        Some(conexao) => banco.api.ligar(&conexao).await,
        None => banco.api.desligar(),
    }
    Ok(())
}

fn repassador(chave: &str, sessao: Option<String>) -> Repassador {
    Repassador::novo(conta::servidor(), chave.to_string(), sessao, |sessao| {
        cofre::guardar_conta(&cofre::Conta {
            ligada: true,
            sessao: sessao.map(str::to_string),
        })
    })
}

#[tauri::command]
fn opcoes_app(app: tauri::AppHandle, bandeja: tauri::State<'_, Bandeja>) -> OpcoesApp {
    OpcoesApp {
        instalado: INSTALADO,
        versao: app.package_info().version.to_string(),
        bandeja: bandeja.ligada(),
        com_o_windows: INSTALADO && inicio::com_o_windows(),
    }
}

#[tauri::command]
async fn ligar_ao_banco(
    banco: tauri::State<'_, Banco>,
    pedido: PedidoConexao,
) -> Result<(), String> {
    recusar_na_copia_de_teste()?;
    let conexao = match pedido {
        PedidoConexao::Endereco { endereco } => Conexao::do_endereco(&endereco)?,
        PedidoConexao::Local { senha } => Conexao::deste_computador(senha, "brain_db".to_string()),
        PedidoConexao::Nuvem => {
            cofre::nuvem().ok_or("Não achei a conexão da nuvem guardada neste computador.")?
        }
    };
    conexao.testar().await?;
    banco.trocar(&conexao).await
}

#[tauri::command]
async fn levar_para_nuvem(
    app: tauri::AppHandle,
    banco: tauri::State<'_, Banco>,
    endereco: String,
) -> Result<nuvem::Resumo, String> {
    use tauri::Emitter;

    recusar_na_copia_de_teste()?;
    let origem = banco
        .ligacao()
        .conexao
        .clone()
        .ok_or("O Organizalis ainda não está ligado a um banco de dados.")?;
    let avisar = |passo| {
        let _ = app.emit("levar-para-nuvem", passo);
    };
    nuvem::levar(&banco.api, &origem, &endereco, avisar, async |nova| {
        banco.trocar(nova).await
    })
    .await
}

/// Copia a conexão pelo Rust, para a senha não passar pela página.
#[tauri::command]
fn copiar_conexao(banco: tauri::State<'_, Banco>) -> Result<(), String> {
    let conexao = banco.ligacao().conexao.clone();
    match conexao {
        Some(conexao) if !conexao.local() => copiar_texto(&conexao.endereco()).map_err(|erro| {
            log::error!("não consegui copiar a conexão: {erro}");
            "Não consegui copiar. Tente de novo.".to_string()
        }),
        _ => Err("Só dá para usar em outro computador um banco que está na nuvem.".to_string()),
    }
}

#[cfg(windows)]
fn copiar_texto(texto: &str) -> std::io::Result<()> {
    use std::{io::Write, os::windows::process::CommandExt, process::Stdio};

    const SEM_JANELA: u32 = 0x0800_0000;
    let mut clip = std::process::Command::new("clip")
        .stdin(Stdio::piped())
        .creation_flags(SEM_JANELA)
        .spawn()?;
    if let Some(mut entrada) = clip.stdin.take() {
        entrada.write_all(texto.as_bytes())?;
    }
    if clip.wait()?.success() {
        Ok(())
    } else {
        Err(std::io::Error::other("o clip recusou o texto"))
    }
}

#[cfg(not(windows))]
fn copiar_texto(_: &str) -> std::io::Result<()> {
    Err(std::io::ErrorKind::Unsupported.into())
}

fn recusar_na_copia_de_teste() -> Result<(), String> {
    if banco_de_teste() && std::env::var_os("ORGANIZALIS_COFRE").is_none() {
        return Err("Esta é uma cópia de teste, com a conexão fixa.".to_string());
    }
    Ok(())
}

/// Sem nenhuma ligação guardada, o app instalado começa pelo login.
fn conta_inicial(ligacao: &mut Ligacao) -> Option<cofre::Conta> {
    if recusar_na_copia_de_teste().is_err() {
        return None;
    }
    match cofre::conta() {
        Ok(Some(conta)) => conta.ligada.then_some(conta),
        Ok(None) => (INSTALADO && ligacao.conexao.is_none() && ligacao.falha_do_cofre.is_none())
            .then(cofre::Conta::default),
        Err(falha) => {
            ligacao.falha_da_conta = Some(falha);
            None
        }
    }
}

fn banco_de_teste() -> bool {
    !INSTALADO
        && ["ORGANIZALIS_BANCO", "ORGANIZALIS_API_PORTA"]
            .iter()
            .any(|nome| std::env::var_os(nome).is_some())
}

#[cfg(not(debug_assertions))]
fn conexao_inicial() -> Result<Option<Conexao>, String> {
    cofre::ler()
}

#[cfg(debug_assertions)]
fn conexao_inicial() -> Result<Option<Conexao>, String> {
    let olhar_o_cofre = !banco_de_teste() || std::env::var_os("ORGANIZALIS_COFRE").is_some();
    if olhar_o_cofre && let Some(conexao) = cofre::ler()? {
        return Ok(Some(conexao));
    }
    let banco = std::env::var("ORGANIZALIS_BANCO").unwrap_or_else(|_| "brain_db".to_string());
    Ok(Some(Conexao::deste_computador(senha_do_env(), banco)))
}

#[cfg(debug_assertions)]
fn senha_do_env() -> String {
    if let Ok(valor) = std::env::var("password") {
        return valor;
    }
    let caminho = concat!(env!("CARGO_MANIFEST_DIR"), "/../../api/.env");
    std::fs::read_to_string(caminho)
        .ok()
        .and_then(|texto| {
            texto.lines().find_map(|linha| {
                let (chave, valor) = linha.split_once('=')?;
                (chave.trim() == "password").then(|| {
                    valor
                        .trim()
                        .trim_matches(|c| c == '"' || c == '\'')
                        .to_string()
                })
            })
        })
        .unwrap_or_default()
}

fn porta() -> u16 {
    if INSTALADO {
        return PORTA_INSTALADO;
    }
    std::env::var("ORGANIZALIS_API_PORTA")
        .ok()
        .and_then(|valor| valor.parse().ok())
        .unwrap_or(PORTA_DESENVOLVIMENTO)
}

async fn subir_api(api: &Api, chave: &str) -> Ligacao {
    let mut ligacao = Ligacao::default();
    match conexao_inicial() {
        Ok(conexao) => ligacao.conexao = conexao,
        Err(falha) => ligacao.falha_do_cofre = Some(falha),
    }
    if let Some(conta) = conta_inicial(&mut ligacao) {
        api.usar_conta(repassador(chave, conta.sessao));
    } else if let Some(conexao) = &ligacao.conexao {
        api.ligar(conexao).await;
    }
    let porta = porta();
    match TcpListener::bind(("127.0.0.1", porta)) {
        Ok(ouvinte) => {
            let api = api.clone();
            tauri::async_runtime::spawn(async move {
                if let Err(erro) = api.servir(ouvinte).await {
                    log::error!("a API parou: {erro}");
                }
            });
        }
        Err(erro) => {
            log::error!("a API não subiu na porta {porta}: {erro}");
            ligacao.falha_da_porta = Some(format!(
                "Outro programa está usando a porta {porta}, que o Organizalis precisa. Feche-o e abra o Organizalis de novo."
            ));
        }
    }
    ligacao
}

/// Enquanto o app está aberto, mesmo na bandeja, o servidor não dorme.
fn manter_servidor_acordado(api: Api) {
    tauri::async_runtime::spawn(async move {
        loop {
            if let Some(conta) = api.conta() {
                conta.manter_acordado().await;
            }
            tokio::time::sleep(ENTRE_ACENOS).await;
        }
    });
}

/// Aberto direto, sem o atalho, o app de desenvolvimento não tem o front no ar. O roteiro do
/// atalho liga o front e abre o app de novo.
#[cfg(all(debug_assertions, windows))]
fn abrir_pelo_atalho() -> bool {
    use std::{net::TcpStream, os::windows::process::CommandExt};

    const SEM_JANELA: u32 = 0x0800_0000;
    const ROTEIRO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../Abrir-Organizalis.ps1");
    if banco_de_teste() || TcpStream::connect(("localhost", 5173)).is_ok() {
        return false;
    }
    std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ROTEIRO])
        .creation_flags(SEM_JANELA)
        .spawn()
        .is_ok()
}

fn mostrar_janela_principal(app: &tauri::AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        let _ = janela.unminimize();
        let _ = janela.show();
        let _ = janela.set_focus();
        bandeja::recarregar_se_virou_o_dia(app, &janela);
        return;
    }
    let ainda_abrindo = app.try_state::<Banco>().is_none();
    if ainda_abrindo || ABRINDO_PRINCIPAL.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Some(janela) = app.config().app.windows.first() {
            let criada = tauri::WebviewWindowBuilder::from_config(&app, janela)
                .and_then(|construtor| construtor.visible(true).build());
            if let Err(erro) = criada {
                log::error!("não consegui abrir a janela principal: {erro}");
            }
        }
        ABRINDO_PRINCIPAL.store(false, Ordering::SeqCst);
    });
}

fn esconder_na_bandeja(app: &tauri::AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        let _ = janela.hide();
        app.state::<Bandeja>().escondeu_agora();
    }
}

fn registro_de_erros() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    use tauri_plugin_log::{Builder, RotationStrategy, Target, TargetKind};

    let (nivel, destino) = if INSTALADO {
        (
            log::LevelFilter::Warn,
            TargetKind::LogDir {
                file_name: Some("organizalis".to_string()),
            },
        )
    } else {
        (log::LevelFilter::Info, TargetKind::Stdout)
    };
    Builder::new()
        .level(nivel)
        .targets([Target::new(destino)])
        .max_file_size(1_000_000)
        .rotation_strategy(RotationStrategy::KeepOne)
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(all(debug_assertions, windows))]
    if abrir_pelo_atalho() {
        return;
    }
    let mut construtor = tauri::Builder::default();
    let copia_de_teste = !INSTALADO && std::env::var_os("ORGANIZALIS_API_PORTA").is_some();
    if !copia_de_teste {
        construtor = construtor.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            mostrar_janela_principal(app);
        }));
    }
    construtor
        .plugin(registro_de_erros())
        .manage(AtalhoNota(Mutex::new(atalho_padrao())))
        .manage(Bandeja::default())
        .manage(BackupAutomatico::default())
        .on_window_event(|janela, evento| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = evento
                && janela.label() == "main"
                && janela.state::<Bandeja>().ligada()
            {
                api.prevent_close();
                esconder_na_bandeja(janela.app_handle());
            }
        })
        .invoke_handler(tauri::generate_handler![
            definir_atalho_nota,
            situacao_conexao,
            situacao_conta,
            usar_conta,
            usar_banco,
            ligar_ao_banco,
            levar_para_nuvem,
            copiar_conexao,
            mudanca::conferir_conta,
            mudanca::levar_para_conta,
            opcoes_app,
            backup_automatico::situacao_backup,
            backup_automatico::definir_backup_automatico,
            backup_automatico::situacao_backup_contas,
            backup_contas::guardar_leitor,
            backup_contas::esquecer_leitor,
            backup_contas::fazer_backup_contas,
            bandeja::definir_bandeja,
            enderecos::abrir_endereco,
            enderecos::abrir_pasta_dos_backups,
            inicio::definir_inicio_com_windows
        ])
        .setup(|app| {
            #[cfg(desktop)]
            registrar_atalho_nota(app)?;
            bandeja::iniciar(app.handle());
            let comeca_escondido = app.state::<Bandeja>().ligada()
                && std::env::args().any(|argumento| argumento == inicio::SEGUNDO_PLANO);
            if comeca_escondido {
                esconder_na_bandeja(app.handle());
            } else {
                mostrar_janela_principal(app.handle());
            }
            let documentos = app
                .path()
                .document_dir()
                .or_else(|_| app.path().app_data_dir())?;
            let api = Api::nova(documentos);
            let chave = uuid::Uuid::new_v4().simple().to_string();
            let ligacao = tauri::async_runtime::block_on(subir_api(&api, &chave));
            manter_servidor_acordado(api.clone());
            app.manage(Banco {
                api,
                ligacao: Mutex::new(ligacao),
                chave,
            });
            backup_automatico::iniciar(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
