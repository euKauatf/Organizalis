use std::{
    sync::{Arc, RwLock},
    time::Duration,
};

use axum::{
    Json,
    body::{Body, to_bytes},
    extract::Request,
    http::{HeaderMap, HeaderName, HeaderValue, Method, StatusCode, header},
    response::{IntoResponse, Response},
};
use hyper_rustls::{HttpsConnector, HttpsConnectorBuilder};
use hyper_util::{
    client::legacy::{Client, connect::HttpConnector},
    rt::{TokioExecutor, TokioTimer},
};
use nucleo::comum::ErroApi;
use serde_json::Value;
use tokio::time::timeout;

const SERVIDOR: &str = "https://organizalis.onrender.com";
/// Só a página do app sabe a chave, que muda a cada vez que ele abre.
pub const CHAVE: &str = "x-organizalis";
const ENTRAR: &str = "/api/conta/entrar";
const SAIR: &str = "/api/conta/sair";
const IMAGENS: &str = "/arquivos/";
const APARELHO: &str = "App no Windows";
const ESPERA_POR_CONEXAO: Duration = Duration::from_secs(15);
// Acordar o servidor leva perto de um minuto.
const ESPERA_POR_RESPOSTA: Duration = Duration::from_secs(100);
const CONEXAO_PARADA: Duration = Duration::from_secs(50);
const LIMITE_DO_LOGIN: usize = 16 * 1024;
const VAO: [HeaderName; 5] = [
    header::CONTENT_TYPE,
    header::ACCEPT,
    header::IF_NONE_MATCH,
    HeaderName::from_static("x-conta"),
    HeaderName::from_static("x-envio"),
];
const VOLTAM: [HeaderName; 4] = [
    header::CONTENT_TYPE,
    header::CONTENT_LENGTH,
    header::ETAG,
    header::CACHE_CONTROL,
];

type GuardarSessao = fn(Option<&str>) -> Result<(), String>;

/// Leva os pedidos da página ao servidor com a sessão guardada no Windows. A página nunca vê a sessão.
#[derive(Clone)]
pub struct Repassador(Arc<Interior>);

struct Interior {
    cliente: Client<HttpsConnector<HttpConnector>, Body>,
    servidor: String,
    chave: String,
    sessao: RwLock<Option<String>>,
    guardar: GuardarSessao,
}

impl Repassador {
    pub fn novo(
        servidor: String,
        chave: String,
        sessao: Option<String>,
        guardar: GuardarSessao,
    ) -> Self {
        let mut conector = HttpConnector::new();
        conector.set_connect_timeout(Some(ESPERA_POR_CONEXAO));
        conector.set_nodelay(true);
        conector.enforce_http(false);
        #[expect(
            deprecated,
            reason = "o substituto do ring, com criptografia pós-quântica, seria mais um pacote"
        )]
        let conector = HttpsConnectorBuilder::new()
            .with_provider_and_webpki_roots(rustls::crypto::ring::default_provider())
            .expect("o ring aceita as versões padrão do TLS")
            .https_or_http()
            .enable_http1()
            .wrap_connector(conector);
        let cliente = Client::builder(TokioExecutor::new())
            .pool_timer(TokioTimer::new())
            .pool_idle_timeout(CONEXAO_PARADA)
            .build(conector);
        Self(Arc::new(Interior {
            cliente,
            servidor,
            chave,
            sessao: RwLock::new(sessao),
            guardar,
        }))
    }

    fn sessao(&self) -> Option<String> {
        self.0
            .sessao
            .read()
            .unwrap_or_else(|trava| trava.into_inner())
            .clone()
    }

    fn trocar_sessao(&self, nova: Option<String>) -> Result<Option<String>, String> {
        let mut sessao = self
            .0
            .sessao
            .write()
            .unwrap_or_else(|trava| trava.into_inner());
        (self.0.guardar)(nova.as_deref())?;
        Ok(std::mem::replace(&mut sessao, nova))
    }

    pub async fn atender(&self, pedido: Request) -> Response {
        let caminho = pedido.uri().path();
        let imagem = pedido.method() == Method::GET && caminho.starts_with(IMAGENS);
        // Uma imagem na página não leva cabeçalhos, mas o nome dela não dá para adivinhar.
        if !imagem && !self.da_pagina(pedido.headers()) {
            return sem_resposta();
        }
        if caminho == ENTRAR {
            return self
                .entrar(pedido)
                .await
                .unwrap_or_else(IntoResponse::into_response);
        }
        if !imagem && !caminho.starts_with("/api/") {
            return ErroApi::nao_encontrado("Não achei isso no Organizalis.").into_response();
        }
        let Some(sessao) = self.sessao() else {
            return ErroApi::com(
                StatusCode::UNAUTHORIZED,
                "Entre na sua conta para continuar.",
            )
            .into_response();
        };
        let saindo = caminho == SAIR;
        let resposta = self.levar(pedido, Some(&sessao)).await;
        let saiu = resposta.status().is_success() && eh_json(resposta.headers())
            || resposta.status() == StatusCode::UNAUTHORIZED;
        if saindo
            && saiu
            && let Err(erro) = self.trocar_sessao(None)
        {
            return ErroApi::interno(&erro).into_response();
        }
        resposta
    }

    fn da_pagina(&self, cabecalhos: &HeaderMap) -> bool {
        cabecalhos
            .get(CHAVE)
            .is_some_and(|valor| valor.as_bytes() == self.0.chave.as_bytes())
    }

    async fn entrar(&self, pedido: Request) -> Result<Response, ErroApi> {
        let (mut partes, corpo) = pedido.into_parts();
        let invalido = || ErroApi::ruim("Escreva o seu e-mail e a sua senha.");
        let corpo = to_bytes(corpo, LIMITE_DO_LOGIN)
            .await
            .map_err(|_| invalido())?;
        let mut dados: Value = serde_json::from_slice(&corpo).map_err(|_| invalido())?;
        let campos = dados.as_object_mut().ok_or_else(invalido)?;
        campos.insert("app".to_string(), Value::Bool(true));
        campos.insert("aparelho".to_string(), Value::from(APARELHO));
        partes.headers.remove(header::CONTENT_LENGTH);
        let resposta = self
            .levar(
                Request::from_parts(partes, Body::from(dados.to_string())),
                None,
            )
            .await;
        if !resposta.status().is_success() || !eh_json(resposta.headers()) {
            return Ok(resposta);
        }
        let corpo = to_bytes(resposta.into_body(), LIMITE_DO_LOGIN).await;
        let conta = corpo
            .ok()
            .and_then(|corpo| serde_json::from_slice::<Value>(&corpo).ok());
        let Some(mut conta) = conta else {
            return Ok(sem_resposta());
        };
        let sessao = conta
            .as_object_mut()
            .and_then(|campos| campos.remove("sessao"))
            .and_then(|valor| valor.as_str().map(str::to_string))
            .ok_or_else(|| ErroApi::interno("O servidor respondeu sem a sessão. Tente de novo."))?;
        match self.trocar_sessao(Some(sessao.clone())) {
            Ok(anterior) => {
                if let Some(anterior) = anterior {
                    self.encerrar(anterior);
                }
                Ok(Json(conta).into_response())
            }
            Err(erro) => {
                self.encerrar(sessao);
                Err(ErroApi::interno(&erro))
            }
        }
    }

    /// Tira do servidor uma sessão que o app não vai mais usar.
    fn encerrar(&self, sessao: String) {
        let aqui = self.clone();
        tokio::spawn(async move {
            let mut pedido = Request::new(Body::from("{}"));
            *pedido.method_mut() = Method::POST;
            *pedido.uri_mut() = SAIR.parse().unwrap_or_default();
            pedido.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/json"),
            );
            aqui.levar(pedido, Some(&sessao)).await;
        });
    }

    async fn levar(&self, pedido: Request, sessao: Option<&str>) -> Response {
        let (partes, corpo) = pedido.into_parts();
        let caminho = partes
            .uri
            .path_and_query()
            .map_or("/", |caminho| caminho.as_str());
        let mut novo = Request::new(corpo);
        *novo.method_mut() = partes.method;
        let Ok(endereco) = format!("{}{caminho}", self.0.servidor).parse() else {
            return ErroApi::ruim("Esse endereço não existe.").into_response();
        };
        *novo.uri_mut() = endereco;
        *novo.headers_mut() = so_os(&partes.headers, &VAO);
        novo.headers_mut().insert(
            header::USER_AGENT,
            HeaderValue::from_static("Organizalis para Windows"),
        );
        if let Some(sessao) = sessao {
            let Ok(mut valor) = HeaderValue::from_str(&format!("Bearer {sessao}")) else {
                return ErroApi::com(StatusCode::UNAUTHORIZED, "Entre de novo na sua conta.")
                    .into_response();
            };
            valor.set_sensitive(true);
            novo.headers_mut().insert(header::AUTHORIZATION, valor);
        }
        match timeout(ESPERA_POR_RESPOSTA, self.0.cliente.request(novo)).await {
            Ok(Ok(resposta)) => {
                let (partes, corpo) = resposta.into_parts();
                let mut resposta = Response::new(Body::new(corpo));
                *resposta.status_mut() = partes.status;
                *resposta.headers_mut() = so_os(&partes.headers, &VOLTAM);
                resposta
            }
            _ => sem_resposta(),
        }
    }

    /// O servidor dorme depois de 15 minutos sem pedidos.
    pub async fn manter_acordado(&self) {
        if self.sessao().is_none() {
            return;
        }
        let mut pedido = Request::new(Body::empty());
        *pedido.uri_mut() = "/saude".parse().unwrap_or_default();
        let resposta = self.levar(pedido, None).await;
        let _ = to_bytes(resposta.into_body(), LIMITE_DO_LOGIN).await;
    }
}

/// Sem JSON, a página entende como falta de conexão: guarda o que tem e tenta de novo.
pub fn sem_resposta() -> Response {
    (StatusCode::BAD_GATEWAY, "Sem resposta do servidor.").into_response()
}

fn eh_json(cabecalhos: &HeaderMap) -> bool {
    cabecalhos
        .get(header::CONTENT_TYPE)
        .and_then(|tipo| tipo.to_str().ok())
        .is_some_and(|tipo| tipo.starts_with("application/json"))
}

fn so_os(cabecalhos: &HeaderMap, nomes: &[HeaderName]) -> HeaderMap {
    nomes
        .iter()
        .filter_map(|nome| Some((nome.clone(), cabecalhos.get(nome)?.clone())))
        .collect()
}

#[cfg(not(debug_assertions))]
pub fn servidor() -> String {
    SERVIDOR.to_string()
}

#[cfg(debug_assertions)]
pub fn servidor() -> String {
    std::env::var("ORGANIZALIS_SERVIDOR").unwrap_or_else(|_| SERVIDOR.to_string())
}

#[cfg(test)]
mod testes {
    use std::sync::Mutex;

    use axum::{Router, routing::any};

    use super::*;

    type Recebidos = Arc<Mutex<Vec<(String, HeaderMap, String)>>>;

    /// Um servidor de mentira, que anota o que chegou.
    async fn servidor_falso() -> (String, Recebidos) {
        let recebidos = Recebidos::default();
        let anotar = recebidos.clone();
        let atender = move |pedido: Request| {
            let anotar = anotar.clone();
            async move {
                let (partes, corpo) = pedido.into_parts();
                let corpo = to_bytes(corpo, usize::MAX).await.unwrap();
                let caminho = partes.uri.path().to_string();
                anotar.lock().unwrap().push((
                    partes.uri.to_string(),
                    partes.headers,
                    String::from_utf8(corpo.to_vec()).unwrap(),
                ));
                match caminho.as_str() {
                    ENTRAR => Json(serde_json::json!({ "id": 7, "sessao": "segredo-novo" }))
                        .into_response(),
                    "/api/acordando" => "<html>espere</html>".into_response(),
                    "/api/vencida" => {
                        ErroApi::com(StatusCode::UNAUTHORIZED, "Entre.").into_response()
                    }
                    _ => (
                        [
                            (header::SET_COOKIE, "nao=passa"),
                            (header::ETAG, "\"etiqueta\""),
                        ],
                        Json(serde_json::json!({ "ok": true })),
                    )
                        .into_response(),
                }
            }
        };
        let ouvinte = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let endereco = format!("http://{}", ouvinte.local_addr().unwrap());
        let rotas = Router::new().fallback(any(atender));
        tokio::spawn(async move { axum::serve(ouvinte, rotas).await });
        (endereco, recebidos)
    }

    fn pedido(metodo: Method, caminho: &str, chave: Option<&str>, corpo: &str) -> Request {
        let mut construtor = Request::builder()
            .method(metodo)
            .uri(caminho)
            .header("content-type", "application/json")
            .header("origin", "http://tauri.localhost")
            .header("cookie", "a=b")
            .header("x-conta", "7");
        if let Some(chave) = chave {
            construtor = construtor.header(CHAVE, chave);
        }
        construtor.body(Body::from(corpo.to_string())).unwrap()
    }

    async fn texto(resposta: Response) -> String {
        let corpo = to_bytes(resposta.into_body(), usize::MAX).await.unwrap();
        String::from_utf8(corpo.to_vec()).unwrap()
    }

    fn com_sessao(servidor: String, sessao: Option<&str>) -> Repassador {
        Repassador::novo(
            servidor,
            "chave".to_string(),
            sessao.map(str::to_string),
            |_| Ok(()),
        )
    }

    #[tokio::test]
    async fn so_atende_a_pagina_do_app() {
        let (servidor, recebidos) = servidor_falso().await;
        let conta = com_sessao(servidor, Some("segredo"));
        for chave in [None, Some("outra"), Some("")] {
            let resposta = conta
                .atender(pedido(Method::GET, "/api/agenda", chave, ""))
                .await;
            assert_eq!(resposta.status(), StatusCode::BAD_GATEWAY);
        }
        assert!(recebidos.lock().unwrap().is_empty());
        let imagem = pedido(Method::GET, "/arquivos/anotacoes/a.png", None, "");
        assert_eq!(conta.atender(imagem).await.status(), StatusCode::OK);
        let gravar = pedido(Method::POST, "/arquivos/anotacoes/a.png", None, "");
        assert_eq!(
            conta.atender(gravar).await.status(),
            StatusCode::BAD_GATEWAY
        );
    }

    #[tokio::test]
    async fn leva_a_sessao_e_so_os_cabecalhos_previstos() {
        let (servidor, recebidos) = servidor_falso().await;
        let conta = com_sessao(servidor, Some("segredo"));
        let resposta = conta
            .atender(pedido(
                Method::PUT,
                "/api/agenda/1?a=b",
                Some("chave"),
                r#"{"x":1}"#,
            ))
            .await;
        assert_eq!(resposta.headers()[header::ETAG], "\"etiqueta\"");
        assert!(!resposta.headers().contains_key(header::SET_COOKIE));
        assert_eq!(texto(resposta).await, r#"{"ok":true}"#);
        let recebidos = recebidos.lock().unwrap();
        let (caminho, cabecalhos, corpo) = &recebidos[0];
        assert_eq!(caminho, "/api/agenda/1?a=b");
        assert_eq!(corpo, r#"{"x":1}"#);
        assert_eq!(cabecalhos[header::AUTHORIZATION], "Bearer segredo");
        assert_eq!(cabecalhos["x-conta"], "7");
        assert_eq!(cabecalhos[header::CONTENT_LENGTH], "7");
        for nome in ["origin", "cookie", CHAVE] {
            assert!(!cabecalhos.contains_key(nome), "{nome} foi junto");
        }
    }

    #[tokio::test]
    async fn a_sessao_nao_volta_para_a_pagina() {
        let (servidor, recebidos) = servidor_falso().await;
        let conta = com_sessao(servidor, None);
        let antes = conta
            .atender(pedido(Method::GET, "/api/agenda", Some("chave"), ""))
            .await;
        assert_eq!(antes.status(), StatusCode::UNAUTHORIZED);
        assert!(recebidos.lock().unwrap().is_empty());

        let login = r#"{"email":"a@b.c","senha":"x"}"#;
        let resposta = conta
            .atender(pedido(Method::POST, ENTRAR, Some("chave"), login))
            .await;
        assert_eq!(texto(resposta).await, r#"{"id":7}"#);
        assert_eq!(conta.sessao().as_deref(), Some("segredo-novo"));
        assert!(recebidos.lock().unwrap()[0].2.contains(r#""app":true"#));

        let sair = pedido(Method::POST, SAIR, Some("chave"), "{}");
        assert!(conta.atender(sair).await.status().is_success());
        assert_eq!(conta.sessao(), None);
    }

    #[tokio::test]
    async fn sessao_que_nao_coube_no_cofre_nao_vale() {
        let (servidor, recebidos) = servidor_falso().await;
        let conta = Repassador::novo(servidor, "chave".to_string(), None, |_| {
            Err("Não deu.".to_string())
        });
        let resposta = conta
            .atender(pedido(Method::POST, ENTRAR, Some("chave"), "{}"))
            .await;
        assert_eq!(resposta.status(), StatusCode::INTERNAL_SERVER_ERROR);
        assert_eq!(conta.sessao(), None);
        tokio::time::sleep(Duration::from_millis(200)).await;
        let recebidos = recebidos.lock().unwrap();
        assert_eq!(recebidos[1].0, SAIR);
        assert_eq!(recebidos[1].1[header::AUTHORIZATION], "Bearer segredo-novo");
    }

    #[tokio::test]
    async fn servidor_fora_do_ar_ou_acordando_nao_parece_resposta() {
        let conta = com_sessao("http://127.0.0.1:1".to_string(), Some("segredo"));
        let resposta = conta
            .atender(pedido(Method::GET, "/api/agenda", Some("chave"), ""))
            .await;
        assert_eq!(resposta.status(), StatusCode::BAD_GATEWAY);
        assert!(!eh_json(resposta.headers()));

        let (servidor, _) = servidor_falso().await;
        let conta = com_sessao(servidor, Some("segredo"));
        let acordando = conta
            .atender(pedido(Method::GET, "/api/acordando", Some("chave"), ""))
            .await;
        assert!(!eh_json(acordando.headers()));
        let vencida = conta
            .atender(pedido(Method::GET, "/api/vencida", Some("chave"), ""))
            .await;
        assert_eq!(vencida.status(), StatusCode::UNAUTHORIZED);
        assert!(conta.sessao().is_some());
    }
}
