pub(crate) mod backup;

use std::{
    net::TcpListener,
    path::{Path, PathBuf},
    sync::{Arc, RwLock},
};

use axum::{
    Router,
    extract::{Request, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use nucleo::{Ligada, comum::ErroApi, conexao::Conexao};
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

use crate::conta::{self, Repassador};

const CONEXOES: u32 = 5;
const ROTA_BACKUP: &str = "/api/backup";

/// De onde vêm os dados que a página pede.
#[derive(Clone, Default)]
enum Origem {
    #[default]
    Nenhuma,
    Banco(Ligada),
    Conta(Repassador),
}

#[derive(Clone)]
pub struct Api {
    documentos: PathBuf,
    origem: Arc<RwLock<Origem>>,
}

impl Api {
    pub fn nova(documentos: PathBuf) -> Self {
        Self {
            documentos,
            origem: Arc::default(),
        }
    }

    pub async fn ligar(&self, conexao: &Conexao) {
        let ligada = Ligada::nova(
            conexao,
            CONEXOES,
            backup::rotas(&self.documentos, conexao.clone()),
        );
        self.mudar(Origem::Banco(ligada));
    }

    pub fn usar_conta(&self, conta: Repassador) {
        self.mudar(Origem::Conta(conta));
    }

    pub fn desligar(&self) {
        self.mudar(Origem::Nenhuma);
    }

    pub fn conta(&self) -> Option<Repassador> {
        match self.origem() {
            Origem::Conta(conta) => Some(conta),
            _ => None,
        }
    }

    fn origem(&self) -> Origem {
        self.origem
            .read()
            .unwrap_or_else(|trava| trava.into_inner())
            .clone()
    }

    fn mudar(&self, origem: Origem) {
        *self
            .origem
            .write()
            .unwrap_or_else(|trava| trava.into_inner()) = origem;
    }

    /// Onde fica a pasta dos backups.
    pub fn documentos(&self) -> &Path {
        &self.documentos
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
        backup::dias_desde_o_ultimo(&self.documentos, backup::Tipo::Daqui)
            .await
            .map_err(|erro| erro.mensagem())
    }

    pub async fn dias_sem_backup_das_contas(&self) -> Result<Option<i64>, String> {
        backup::dias_desde_o_ultimo(&self.documentos, backup::Tipo::Contas)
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
    if !veio_do_app(pedido.headers(), &origens()) {
        return ErroApi::com(
            StatusCode::FORBIDDEN,
            "Esse pedido não veio do Organizalis.",
        )
        .into_response();
    }
    let ligada = match api.origem() {
        Origem::Conta(conta) => return conta.atender(pedido).await,
        // A página ainda está na conta, mas o app já voltou para o banco daqui: gravar misturaria os dois.
        Origem::Banco(_) if pedido.headers().contains_key(conta::CHAVE) => {
            return conta::sem_resposta();
        }
        Origem::Banco(ligada) => ligada,
        Origem::Nenhuma => {
            return ErroApi::indisponivel(
                "O Organizalis ainda não está ligado a um banco de dados.",
            )
            .into_response();
        }
    };
    if pedido.uri().path() == ROTA_BACKUP {
        ligada.atender_direto(pedido).await
    } else {
        ligada.atender(pedido).await
    }
}

/// Outro site aberto no navegador também alcança esta porta. O `Host` barra o que aponta o próprio
/// endereço para cá, e o `Origin`, os outros.
fn veio_do_app(cabecalhos: &HeaderMap, origens: &[HeaderValue]) -> bool {
    let daqui = cabecalhos
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
        .and_then(|host| host.rsplit_once(':'))
        .is_some_and(|(nome, _)| matches!(nome, "127.0.0.1" | "localhost"));
    daqui
        && cabecalhos
            .get(header::ORIGIN)
            .is_none_or(|origem| origens.contains(origem))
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

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_atende_quem_vem_do_app() {
        let app = [HeaderValue::from_static("http://tauri.localhost")];
        let testar = |host: &'static str, origem: Option<&'static str>| {
            let mut cabecalhos = HeaderMap::new();
            cabecalhos.insert(header::HOST, HeaderValue::from_static(host));
            if let Some(origem) = origem {
                cabecalhos.insert(header::ORIGIN, HeaderValue::from_static(origem));
            }
            veio_do_app(&cabecalhos, &app)
        };
        assert!(testar("127.0.0.1:8011", Some("http://tauri.localhost")));
        assert!(testar("localhost:8001", None));
        assert!(!testar("127.0.0.1:8011", Some("https://site.com")));
        assert!(!testar("127.0.0.1:8011", Some("null")));
        assert!(!testar("site.com:8011", None));
        assert!(!testar("127.0.0.1.site.com:8011", None));
        assert!(!veio_do_app(&HeaderMap::new(), &app));
    }
}
