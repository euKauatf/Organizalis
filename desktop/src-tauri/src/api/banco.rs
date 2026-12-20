use sqlx::postgres::{PgConnectOptions, PgPool, PgPoolOptions};

pub async fn criar_pool() -> Result<PgPool, sqlx::Error> {
    let senha = ler_senha();
    let banco = std::env::var("ORGANIZALIS_BANCO").unwrap_or_else(|_| "brain_db".to_string());
    let opcoes = PgConnectOptions::new()
        .host("localhost")
        .port(5432)
        .username("postgres")
        .password(&senha)
        .database(&banco);
    PgPoolOptions::new()
        .max_connections(5)
        .connect_with(opcoes)
        .await
}

fn ler_senha() -> String {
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
