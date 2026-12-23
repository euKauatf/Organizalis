use nucleo::conexao::Conexao;

const COFRE: &str = "Organizalis";
const ENTRADA: &str = "banco";
const ENTRADA_DA_NUVEM: &str = "banco-nuvem";

pub fn ler() -> Result<Option<Conexao>, String> {
    ler_da_entrada(ENTRADA)
}

/// A última conexão com a nuvem, guardada mesmo depois de trocar para o banco daqui. A
/// senha dela não aparece em nenhum outro lugar.
pub fn nuvem() -> Option<Conexao> {
    ler_da_entrada(ENTRADA_DA_NUVEM).ok().flatten()
}

fn ler_da_entrada(nome: &str) -> Result<Option<Conexao>, String> {
    let falha = |erro: &dyn std::fmt::Display| {
        log::error!("não consegui ler o cofre de credenciais: {erro}");
        "Não consegui ler a conexão guardada no Windows. Informe de novo.".to_string()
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
    let falha = |erro: &dyn std::fmt::Display| {
        log::error!("não consegui gravar no cofre de credenciais: {erro}");
        "Conectei, mas não consegui guardar a conexão no Windows. Tente de novo.".to_string()
    };
    let texto = serde_json::to_string(conexao).map_err(|erro| falha(&erro))?;
    let gravar = |nome| {
        entrada(nome)
            .and_then(|entrada| entrada.set_password(&texto))
            .map_err(|erro| falha(&erro))
    };
    if !conexao.local() {
        gravar(ENTRADA_DA_NUVEM)?;
    }
    gravar(ENTRADA)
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
