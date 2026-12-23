use std::{net::SocketAddr, sync::Arc, time::Duration};

use axum::{
    Router,
    extract::{Request, State},
    http::{HeaderName, HeaderValue, StatusCode, header},
    middleware::{Next, from_fn_with_state},
    response::{IntoResponse, Response},
    routing::get,
};
use nucleo::{
    comum::ErroApi,
    criar_pool,
    estrutura::{Migracoes, aplicar},
};
use sqlx::PgPool;
use tokio::{net::TcpListener, sync::OnceCell, time::timeout};

use crate::{
    acesso::{origem_certa, outra_origem},
    config::Config,
    contas,
    dados::{self, Dados},
    dono,
};

const CONEXOES: u32 = 3;
const LIMITE_DO_PEDIDO: Duration = Duration::from_secs(90);
const MIGRACOES: Migracoes = &[(
    1,
    "001_contas.sql",
    include_str!("../migracoes/001_contas.sql"),
)];
const SEM_OS_DADOS: &str =
    "Não consegui falar com os seus dados agora. Espere um minuto e tente de novo.";

#[derive(Clone)]
pub struct App(Arc<Interior>);

struct Interior {
    config: Config,
    pool: PgPool,
    preparado: OnceCell<()>,
    dados: Dados,
}

impl App {
    pub fn novo(config: Config) -> Self {
        Self(Arc::new(Interior {
            pool: criar_pool(&config.banco, CONEXOES),
            preparado: OnceCell::new(),
            dados: Dados::novo(config.banco.clone(), config.cota),
            config,
        }))
    }

    pub fn site(&self) -> &str {
        &self.0.config.site
    }

    pub fn cabecalho_do_ip(&self) -> Option<&str> {
        self.0.config.cabecalho_do_ip.as_deref()
    }

    pub fn config(&self) -> &Config {
        &self.0.config
    }

    pub fn dados(&self) -> &Dados {
        &self.0.dados
    }

    /// O banco das contas, com as tabelas em dia. Só é acessado quando alguém pede algo.
    pub async fn contas(&self) -> Result<&PgPool, ErroApi> {
        self.0
            .preparado
            .get_or_try_init(|| aplicar(&self.0.pool, MIGRACOES))
            .await?;
        Ok(&self.0.pool)
    }

    pub async fn servir(self, ouvinte: TcpListener) -> std::io::Result<()> {
        let rotas = Router::new()
            .route("/saude", get(|| async { "ok" }))
            .merge(contas::rotas())
            .merge(dono::rotas())
            // Todo o resto pede sessão: rota esquecida fica fechada, não aberta.
            .fallback(dados::atender)
            .layer(from_fn_with_state(self.clone(), proteger))
            .with_state(self);
        axum::serve(
            ouvinte,
            rotas.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(aviso_de_parada())
        .await
    }
}

async fn proteger(State(app): State<App>, pedido: Request, seguir: Next) -> Response {
    let de_fora = origem_certa(pedido.headers(), pedido.method(), app.site()) == Some(false);
    let mut resposta = if de_fora {
        outra_origem().into_response()
    } else {
        match timeout(LIMITE_DO_PEDIDO, seguir.run(pedido)).await {
            Ok(resposta) => resposta,
            Err(_) => ErroApi::indisponivel(SEM_OS_DADOS).into_response(),
        }
    };
    if resposta.status() == StatusCode::SERVICE_UNAVAILABLE {
        // Os avisos do núcleo falam do PostgreSQL deste computador.
        resposta = ErroApi::indisponivel(SEM_OS_DADOS).into_response();
    }
    let cabecalhos = resposta.headers_mut();
    let fixos = [
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::REFERRER_POLICY, "same-origin"),
        (header::X_FRAME_OPTIONS, "DENY"),
        (
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; frame-ancestors 'none'",
        ),
        (
            HeaderName::from_static("cross-origin-resource-policy"),
            "same-origin",
        ),
    ];
    for (nome, valor) in fixos {
        cabecalhos.insert(nome, HeaderValue::from_static(valor));
    }
    if app.site().starts_with("https://") {
        cabecalhos.insert(
            header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=31536000"),
        );
    }
    cabecalhos
        .entry(header::CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    resposta
}

async fn aviso_de_parada() {
    let tecla = tokio::signal::ctrl_c();
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        if let Ok(mut termino) = signal(SignalKind::terminate()) {
            tokio::select! {
                _ = tecla => {}
                _ = termino.recv() => {}
            }
            return;
        }
    }
    let _ = tecla.await;
}
