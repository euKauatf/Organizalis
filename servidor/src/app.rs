use std::{net::SocketAddr, sync::Arc, time::Duration};

use axum::{
    Router,
    extract::{Request, State},
    handler::Handler,
    http::{HeaderName, HeaderValue, Method, StatusCode, header},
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
    site::{self, Site},
};

const DADOS: [&str; 2] = ["/api/", "/arquivos/"];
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
    paginas: Site,
}

impl App {
    pub fn novo(config: Config) -> Result<Self, String> {
        let paginas = match &config.paginas {
            Some(pasta) => Site::ler(pasta)
                .map_err(|erro| format!("Não consegui ler ORGANIZALIS_PAGINAS: {erro}."))?,
            None => Site::default(),
        };
        Ok(Self(Arc::new(Interior {
            pool: criar_pool(&config.banco, CONEXOES),
            preparado: OnceCell::new(),
            dados: Dados::novo(config.banco.clone(), config.cota),
            paginas,
            config,
        })))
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

    pub fn paginas(&self) -> &Site {
        &self.0.paginas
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
            .fallback(dado_ou_pagina)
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

/// Todo dado pede sessão: rota esquecida fica fechada, não aberta. Não é uma rota com curinga porque
/// o trecho capturado se somaria aos parâmetros das rotas do núcleo.
async fn dado_ou_pagina(State(app): State<App>, pedido: Request) -> Response {
    if pede_dado(&pedido) {
        dados::atender.call(pedido, app).await
    } else {
        site::atender.call(pedido, app).await
    }
}

fn pede_dado(pedido: &Request) -> bool {
    let caminho = pedido.uri().path();
    DADOS.iter().any(|inicio| caminho.starts_with(inicio))
}

async fn proteger(State(app): State<App>, pedido: Request, seguir: Next) -> Response {
    // As páginas não têm dados e podem ser abertas de um link em outro site, como uma mensagem.
    let pagina = matches!(*pedido.method(), Method::GET | Method::HEAD) && !pede_dado(&pedido);
    let de_fora =
        !pagina && origem_certa(pedido.headers(), pedido.method(), app.site()) == Some(false);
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
    for (nome, valor) in [
        (header::CACHE_CONTROL, "no-store"),
        (
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; frame-ancestors 'none'",
        ),
    ] {
        cabecalhos
            .entry(nome)
            .or_insert(HeaderValue::from_static(valor));
    }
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
