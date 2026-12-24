mod backup;

use std::{
    net::TcpListener,
    path::PathBuf,
    sync::{Arc, RwLock},
};

use axum::{
    Router,
    extract::{Request, State},
    http::HeaderValue,
    response::{IntoResponse, Response},
};
use nucleo::{Ligada, comum::ErroApi, conexao::Conexao};
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

const CONEXOES: u32 = 5;
const ROTA_BACKUP: &str = "/api/backup";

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
        let ligada = Ligada::nova(
            conexao,
            CONEXOES,
            backup::rotas(&self.documentos, conexao.clone()),
        );
        *self
            .ligada
            .write()
            .unwrap_or_else(|trava| trava.into_inner()) = Some(ligada);
    }

    /// Faz um backup do banco e devolve o caminho do arquivo.
    pub async fn fazer_backup(&self, conexao: &Conexao) -> Result<PathBuf, String> {
        backup::fazer(&self.documentos, conexao.clone())
            .await
            .map_err(|erro| erro.mensagem())
    }

    /// Faz o backup automático se o último for antigo. Devolve se fez.
    pub async fn backup_da_semana(&self, conexao: &Conexao, dias: i64) -> Result<bool, String> {
        backup::fazer_se_passou(&self.documentos, conexao.clone(), dias)
            .await
            .map_err(|erro| erro.mensagem())
    }

    /// Dias desde o último backup, ou `None` se ainda não há nenhum.
    pub async fn dias_sem_backup(&self) -> Result<Option<i64>, String> {
        backup::dias_desde_o_ultimo(&self.documentos)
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
    let Some(ligada) = ligada else {
        return ErroApi::indisponivel("O Organizalis ainda não está ligado a um banco de dados.")
            .into_response();
    };
    if pedido.uri().path() == ROTA_BACKUP {
        ligada.atender_direto(pedido).await
    } else {
        ligada.atender(pedido).await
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
