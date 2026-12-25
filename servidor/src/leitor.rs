use nucleo::{comum::ErroApi, conexao::Conexao};
use sqlx::{ConnectOptions, Connection, Executor, PgConnection};

use crate::{app::App, codigo};

/// Usuário do banco que só lê. O backup de todas as contas entra com ele.
const USUARIO: &str = "organizalis_leitor";
const SEM_ACESSO: &str =
    "O usuário do backup não consegue ler todas as tabelas. Use o endereço do dono do banco.";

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

/// Uma conta nova entra no backup sozinha, se o usuário dele já foi criado.
pub async fn liberar_se_existe(conexao: &mut PgConnection) -> Result<(), ErroApi> {
    if existe(conexao).await? {
        liberar(conexao).await?;
    }
    Ok(())
}

/// Sem registro de comandos: criar o usuário leva a senha no texto.
async fn conectar(conexao: &Conexao) -> Result<PgConnection, sqlx::Error> {
    PgConnection::connect_with(&conexao.opcoes().disable_statement_logging()).await
}

async fn existe(conexao: &mut PgConnection) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)")
        .bind(USUARIO)
        .fetch_one(conexao)
        .await
}

/// Vale também para as tabelas que as próximas migrações criarem.
async fn liberar(conexao: &mut PgConnection) -> Result<(), ErroApi> {
    let banco: String = sqlx::query_scalar("SELECT quote_ident(current_database())")
        .fetch_one(&mut *conexao)
        .await?;
    conexao
        .execute(
            format!(
                "GRANT CONNECT ON DATABASE {banco} TO {USUARIO}; \
                 GRANT USAGE ON SCHEMA public TO {USUARIO}; \
                 GRANT SELECT ON ALL TABLES IN SCHEMA public TO {USUARIO}; \
                 GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO {USUARIO}; \
                 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO {USUARIO}; \
                 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO {USUARIO}"
            )
            .as_str(),
        )
        .await?;
    // O PostgreSQL só avisa, sem dar erro, quando não pode liberar uma tabela.
    let completo: bool = sqlx::query_scalar(
        "SELECT COALESCE(bool_and(CASE relkind \
                 WHEN 'S' THEN has_sequence_privilege($1, oid, 'SELECT') \
                 ELSE has_table_privilege($1, oid, 'SELECT') END), true) \
         FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'S')",
    )
    .bind(USUARIO)
    .fetch_one(conexao)
    .await?;
    if !completo {
        return Err(ErroApi::interno(SEM_ACESSO));
    }
    Ok(())
}
