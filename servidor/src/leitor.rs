use nucleo::{
    comum::ErroApi,
    conexao::Conexao,
    leitor::{USUARIO, existe, liberar},
};
use sqlx::{ConnectOptions, Connection, Executor, PgConnection};

use crate::{app::App, codigo};

/// Cria o usuário, ou troca a senha dele, e libera a leitura de todas as contas. Devolve o
/// endereço para o backup, que leva a senha.
pub async fn criar(app: &App) -> Result<String, ErroApi> {
    let bancos: Vec<String> = sqlx::query_scalar("SELECT banco FROM contas ORDER BY id")
        .fetch_all(app.contas().await?)
        .await?;
    let dono = &app.config().banco;
    let leitor = Conexao {
        usuario: USUARIO.to_string(),
        senha: codigo::sortear()?,
        ..dono.clone()
    };

    let mut conexao = conectar(dono).await?;
    let acao = if existe(&mut conexao).await? {
        "ALTER"
    } else {
        "CREATE"
    };
    conexao
        .execute(format!("{acao} ROLE {USUARIO} LOGIN PASSWORD '{}'", leitor.senha).as_str())
        .await?;
    conexao
        .execute(format!("ALTER ROLE {USUARIO} SET default_transaction_read_only = on").as_str())
        .await?;
    liberar(&mut conexao).await?;
    conexao.close().await?;

    for banco in bancos {
        let mut conexao = conectar(&app.dados().conexao(&banco)).await?;
        liberar(&mut conexao).await?;
        conexao.close().await?;
    }
    Ok(leitor.endereco())
}

/// Sem registro de comandos: criar o usuário leva a senha no texto.
async fn conectar(conexao: &Conexao) -> Result<PgConnection, sqlx::Error> {
    PgConnection::connect_with(&conexao.opcoes().disable_statement_logging()).await
}
