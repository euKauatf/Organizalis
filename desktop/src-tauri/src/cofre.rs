use nucleo::conexao::Conexao;
use serde::{Deserialize, Serialize, de::DeserializeOwned};

const COFRE: &str = "Organizalis";
const NAO_LI: &str = "Não consegui ler a conexão guardada no Windows. Informe de novo.";
const ENTRADA: &str = "banco";
const ENTRADA_DO_LEITOR: &str = "leitor";
const ENTRADA_DA_NUVEM: &str = "banco-nuvem";
// O app instalado e o de desenvolvimento entram cada um com a sua sessão.
const ENTRADA_DA_CONTA: &str = if cfg!(debug_assertions) {
    "conta-desenvolvimento"
} else {
    "conta"
};

/// Se o app usa a conta ou a ligação direta com o banco. A sessão fica guardada nos dois casos.
#[derive(Default, Serialize, Deserialize)]
pub struct Conta {
    pub ligada: bool,
    pub sessao: Option<String>,
}

pub fn conta() -> Result<Option<Conta>, String> {
    ler_da_entrada(
        ENTRADA_DA_CONTA,
        "Não consegui ler a sua sessão guardada no Windows. Feche e abra o Organizalis de novo.",
    )
}

pub fn guardar_conta(conta: &Conta) -> Result<(), String> {
    gravar(
        ENTRADA_DA_CONTA,
        conta,
        "Não consegui guardar a sua sessão no Windows. Tente de novo.",
    )
}

pub fn ler() -> Result<Option<Conexao>, String> {
    ler_da_entrada(ENTRADA, NAO_LI)
}

/// A última conexão com a nuvem, guardada mesmo depois de trocar para o banco daqui. A
/// senha dela não aparece em nenhum outro lugar.
pub fn nuvem() -> Option<Conexao> {
    ler_da_entrada(ENTRADA_DA_NUVEM, NAO_LI).ok().flatten()
}

/// O usuário que só lê as contas do servidor, para o backup de todas elas.
pub fn leitor() -> Result<Option<Conexao>, String> {
    ler_da_entrada(
        ENTRADA_DO_LEITOR,
        "Não consegui ler o endereço do backup das contas guardado no Windows. Configure de novo.",
    )
}

pub fn guardar_leitor(leitor: &Conexao) -> Result<(), String> {
    gravar(
        ENTRADA_DO_LEITOR,
        leitor,
        "Não consegui guardar o endereço no Windows. Tente de novo.",
    )
}

pub fn esquecer_leitor() -> Result<(), String> {
    match entrada(ENTRADA_DO_LEITOR).and_then(|entrada| entrada.delete_credential()) {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(erro) => {
            log::error!("não consegui apagar do cofre de credenciais: {erro}");
            Err("Não consegui apagar o endereço guardado no Windows. Tente de novo.".to_string())
        }
    }
}

fn ler_da_entrada<T: DeserializeOwned>(nome: &str, aviso: &str) -> Result<Option<T>, String> {
    let falha = |erro: &dyn std::fmt::Display| {
        log::error!("não consegui ler o cofre de credenciais: {erro}");
        aviso.to_string()
    };
    let texto = match entrada(nome).and_then(|entrada| entrada.get_password()) {
        Ok(texto) => texto,
        Err(keyring::Error::NoEntry) => return Ok(None),
        Err(erro) => return Err(falha(&erro)),
    };
    serde_json::from_str(&texto)
        .map(Some)
        .map_err(|_| falha(&"conteúdo em formato desconhecido"))
}

pub fn guardar(conexao: &Conexao) -> Result<(), String> {
    const NAO_GUARDEI: &str =
        "Conectei, mas não consegui guardar a conexão no Windows. Tente de novo.";
    if !conexao.local() {
        gravar(ENTRADA_DA_NUVEM, conexao, NAO_GUARDEI)?;
    }
    gravar(ENTRADA, conexao, NAO_GUARDEI)
}

fn gravar<T: Serialize>(nome: &str, valor: &T, aviso: &str) -> Result<(), String> {
    let falha = |erro: &dyn std::fmt::Display| {
        log::error!("não consegui gravar no cofre de credenciais: {erro}");
        aviso.to_string()
    };
    let texto = serde_json::to_string(valor).map_err(|erro| falha(&erro))?;
    entrada(nome)
        .and_then(|entrada| entrada.set_password(&texto))
        .map_err(|erro| falha(&erro))
}

fn entrada(nome: &str) -> keyring::Result<keyring::Entry> {
    keyring::Entry::new(COFRE, &nome_da_entrada(nome))
}

/// As cópias de teste guardam a conexão delas em outra entrada, para não tocar na do usuário.
fn nome_da_entrada(nome: &str) -> String {
    match std::env::var("ORGANIZALIS_COFRE") {
        Ok(teste) if cfg!(debug_assertions) => format!("{teste}-{nome}"),
        _ => nome.to_string(),
    }
}
