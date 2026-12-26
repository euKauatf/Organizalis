mod agenda;
mod ajustes;
mod anotacoes;
mod banco;
pub mod comum;
pub mod conexao;
mod envio;
pub mod estrutura;
mod financas;
mod habitos;
pub mod hoje;
mod imagens_home;
pub mod leitor;

use std::{sync::Arc, time::Duration};

use axum::{
    Router,
    extract::Request,
    response::{IntoResponse, Response},
};
use sqlx::PgPool;
use tokio::time::timeout;
use tower::ServiceExt;

use comum::{DEMOROU, ErroApi};
use conexao::Conexao;
use estrutura::{Estrutura, MIGRACOES};

pub use banco::criar_pool;

const ESPERA_POR_RESPOSTA: Duration = Duration::from_secs(60);

/// As rotas do Organizalis ligadas a um banco. Cada conta do servidor tem a sua.
#[derive(Clone)]
pub struct Ligada {
    pool: PgPool,
    rotas: Router,
    estrutura: Arc<Estrutura>,
}

impl Ligada {
    pub fn nova(conexao: &Conexao, conexoes: u32, extras: Router<PgPool>) -> Self {
        let pool = criar_pool(conexao, conexoes);
        let rotas = Router::new()
            .merge(agenda::rotas())
            .merge(ajustes::rotas())
            .merge(anotacoes::rotas(conexoes))
            .merge(financas::rotas())
            .merge(habitos::rotas())
            .merge(imagens_home::rotas())
            .merge(extras)
            .with_state(pool.clone());
        Self {
            rotas,
            estrutura: Arc::new(Estrutura::nova(pool.clone(), MIGRACOES)),
            pool,
        }
    }

    pub fn pool(&self) -> &PgPool {
        &self.pool
    }

    pub async fn atender(&self, pedido: Request) -> Response {
        let responder = async {
            match self.estrutura.conferir().await {
                Ok(()) => self.atender_direto(pedido).await,
                Err(erro) => erro.into_response(),
            }
        };
        match timeout(ESPERA_POR_RESPOSTA, responder).await {
            Ok(resposta) => resposta,
            Err(_) => ErroApi::indisponivel(DEMOROU).into_response(),
        }
    }

    /// Sem limite de tempo e sem conferir a versão do banco.
    pub async fn atender_direto(&self, pedido: Request) -> Response {
        self.rotas.clone().oneshot(pedido).await.into_response()
    }
}
