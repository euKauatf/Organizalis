mod agenda;
mod banco;
mod comum;
mod financas;

use axum::{Router, http::HeaderValue};
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

pub async fn iniciar(porta: u16) -> std::io::Result<()> {
    let pool = banco::criar_pool().await.map_err(std::io::Error::other)?;
    let mut origens = vec![
        HeaderValue::from_static("http://localhost:5173"),
        HeaderValue::from_static("http://127.0.0.1:5173"),
    ];
    // Origens extras separadas por vírgula, por exemplo para testar o front em outra porta.
    if let Ok(extras) = std::env::var("ORGANIZALIS_ORIGENS") {
        origens.extend(
            extras
                .split(',')
                .filter_map(|origem| HeaderValue::from_str(origem.trim()).ok()),
        );
    }
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(origens))
        .allow_methods(Any)
        .allow_headers(Any);
    let app = Router::new()
        .merge(agenda::rotas())
        .merge(financas::rotas())
        .layer(cors)
        .with_state(pool);
    let ouvinte = tokio::net::TcpListener::bind(("127.0.0.1", porta)).await?;
    axum::serve(ouvinte, app).await
}
