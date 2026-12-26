use sqlx::{Executor, PgConnection};

use crate::comum::ErroApi;

/// Usuário do banco que só lê. O backup de todas as contas do servidor entra com ele.
pub const USUARIO: &str = "organizalis_leitor";
const SEM_ACESSO: &str =
    "O usuário do backup não consegue ler todas as tabelas. Use o endereço do dono do banco.";

/// Um banco novo entra no backup sozinho, se o usuário dele já foi criado.
pub async fn liberar_se_existe(conexao: &mut PgConnection) -> Result<(), ErroApi> {
    if existe(conexao).await? {
        liberar(conexao).await?;
    }
    Ok(())
}

pub async fn existe(conexao: &mut PgConnection) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)")
        .bind(USUARIO)
        .fetch_one(conexao)
        .await
}

/// Vale também para as tabelas que as próximas migrações criarem.
pub async fn liberar(conexao: &mut PgConnection) -> Result<(), ErroApi> {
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
