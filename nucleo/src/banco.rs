use std::time::Duration;

use sqlx::{
    Connection, Executor,
    postgres::{PgPool, PgPoolOptions},
};

use crate::conexao::Conexao;

const ESPERA_POR_CONEXAO: Duration = Duration::from_secs(10);
const DESCANSO: Duration = Duration::from_secs(4 * 60);
// Se este PC some no meio de uma gravação, o servidor encerra a sessão e solta as travas.
const PREPARO: &str = "SET statement_timeout = '30s'; \
     SET idle_in_transaction_session_timeout = '15s'; \
     SET client_min_messages = 'error'";

pub fn criar_pool(conexao: &Conexao, conexoes: u32) -> PgPool {
    PgPoolOptions::new()
        .max_connections(conexoes)
        .acquire_timeout(ESPERA_POR_CONEXAO)
        .idle_timeout(DESCANSO)
        .after_connect(|sessao, _| {
            Box::pin(async move {
                sessao.execute(PREPARO).await?;
                Ok(())
            })
        })
        // Pedido cancelado durante o BEGIN devolve a conexão com a transação aberta.
        .after_release(|sessao, _| {
            Box::pin(async move {
                sessao.execute("ROLLBACK").await?;
                sessao.shrink_buffers();
                Ok(true)
            })
        })
        .connect_lazy_with(conexao.opcoes())
}
