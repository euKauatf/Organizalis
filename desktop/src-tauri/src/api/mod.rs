mod agenda;
mod anotacoes;
mod backup;
mod banco;
mod comum;
mod envio;
mod estrutura;
mod financas;
mod imagens_home;

use std::{
    net::TcpListener,
    path::PathBuf,
    sync::{Arc, RwLock},
    time::Duration,
};

use axum::{
    Router,
    extract::{Request, State},
    http::HeaderValue,
    response::{IntoResponse, Response},
};
use tokio::time::timeout;
use tower::ServiceExt;
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

use crate::conexao::Conexao;
use comum::{DEMOROU, ErroApi};
use estrutura::Estrutura;

const ESPERA_POR_RESPOSTA: Duration = Duration::from_secs(60);
const ROTA_BACKUP: &str = "/api/backup";

#[derive(Clone)]
struct Ligada {
    rotas: Router,
    estrutura: Arc<Estrutura>,
}

#[derive(Clone)]
pub struct Api {
    documentos: PathBuf,
    ligada: Arc<RwLock<Option<Ligada>>>,
}

impl Api {
    pub fn nova(documentos: PathBuf) -> Self {
        Self {
            documentos,
            ligada: Arc::default(),
        }
    }

    pub async fn ligar(&self, conexao: &Conexao) {
        let pool = banco::criar_pool(conexao);
        let rotas = Router::new()
            .merge(agenda::rotas())
            .merge(anotacoes::rotas())
            .merge(financas::rotas())
            .merge(imagens_home::rotas())
            .merge(backup::rotas(&self.documentos, conexao.clone()))
            .with_state(pool.clone());
        *self
            .ligada
            .write()
            .unwrap_or_else(|trava| trava.into_inner()) = Some(Ligada {
            rotas,
            estrutura: Arc::new(Estrutura::nova(pool)),
        });
    }

    /// Faz um backup do banco e devolve o caminho do arquivo.
    pub async fn fazer_backup(&self, conexao: &Conexao) -> Result<PathBuf, String> {
        backup::fazer(&self.documentos, conexao.clone())
            .await
            .map_err(|erro| erro.mensagem())
    }

    pub async fn servir(self, ouvinte: TcpListener) -> std::io::Result<()> {
        ouvinte.set_nonblocking(true)?;
        let ouvinte = tokio::net::TcpListener::from_std(ouvinte)?;
        let app = Router::new().fallback(despachar).with_state(self).layer(
            CorsLayer::new()
                .allow_origin(AllowOrigin::list(origens()))
                .allow_methods(Any)
                .allow_headers(Any),
        );
        axum::serve(ouvinte, app).await
    }
}

async fn despachar(State(api): State<Api>, pedido: Request) -> Response {
    let ligada = api
        .ligada
        .read()
        .unwrap_or_else(|trava| trava.into_inner())
        .clone();
    let Some(Ligada { rotas, estrutura }) = ligada else {
        return ErroApi::indisponivel("O Organizalis ainda não está ligado a um banco de dados.")
            .into_response();
    };
    if pedido.uri().path() == ROTA_BACKUP {
        return rotas.oneshot(pedido).await.into_response();
    }
    let responder = async {
        match estrutura.conferir().await {
            Ok(()) => rotas.oneshot(pedido).await.into_response(),
            Err(erro) => erro.into_response(),
        }
    };
    match timeout(ESPERA_POR_RESPOSTA, responder).await {
        Ok(resposta) => resposta,
        Err(_) => ErroApi::indisponivel(DEMOROU).into_response(),
    }
}

#[cfg(not(debug_assertions))]
fn origens() -> Vec<HeaderValue> {
    vec![HeaderValue::from_static("http://tauri.localhost")]
}

#[cfg(debug_assertions)]
fn origens() -> Vec<HeaderValue> {
    let mut origens = vec![
        HeaderValue::from_static("http://localhost:5173"),
        HeaderValue::from_static("http://127.0.0.1:5173"),
    ];
    if let Ok(extras) = std::env::var("ORGANIZALIS_ORIGENS") {
        origens.extend(
            extras
                .split(',')
                .filter_map(|origem| HeaderValue::from_str(origem.trim()).ok()),
        );
    }
    origens
}
