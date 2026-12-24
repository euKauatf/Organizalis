use std::{collections::HashMap, fs, io, path::Path};

use axum::{
    body::{Body, Bytes},
    extract::State,
    http::{HeaderMap, HeaderName, HeaderValue, Method, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};

use crate::app::App;

const INICIO: &str = "/index.html";
const COM_NOME_UNICO: &str = "/assets/";
// O estilo solto é do editor de notas e das fórmulas. Script, só o que veio nos arquivos do site.
const REGRAS: &str = "default-src 'none'; script-src 'self'; \
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
    font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; \
    connect-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; \
    base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/// As páginas do Organizalis, lidas uma vez ao ligar.
#[derive(Default)]
pub struct Site(HashMap<String, Arquivo>);

struct Arquivo {
    tipo: &'static str,
    etiqueta: HeaderValue,
    inteiro: Bytes,
    brotli: Option<Bytes>,
    gzip: Option<Bytes>,
}

impl Site {
    pub fn ler(pasta: &Path) -> io::Result<Self> {
        let mut lidos = HashMap::new();
        ler_pasta(pasta, "", &mut lidos)?;
        let mut prontos = HashMap::new();
        for (nome, dados) in &lidos {
            let Some(tipo) = tipo(nome) else { continue };
            let resumo = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(dados));
            prontos.insert(
                nome.clone(),
                Arquivo {
                    tipo,
                    etiqueta: HeaderValue::from_str(&format!("W/\"{resumo}\""))
                        .map_err(io::Error::other)?,
                    inteiro: dados.clone(),
                    brotli: lidos.get(&format!("{nome}.br")).cloned(),
                    gzip: lidos.get(&format!("{nome}.gz")).cloned(),
                },
            );
        }
        if !prontos.contains_key(INICIO) {
            return Err(io::Error::other("falta o index.html"));
        }
        Ok(Self(prontos))
    }

    /// Endereço que não é de arquivo abre a página, que decide o que mostrar.
    fn achar(&self, caminho: &str) -> Option<(&str, &Arquivo)> {
        let (nome, arquivo) = self.0.get_key_value(caminho).or_else(|| {
            let ultimo = caminho.rsplit('/').next().unwrap_or_default();
            (!ultimo.contains('.'))
                .then(|| self.0.get_key_value(INICIO))
                .flatten()
        })?;
        Some((nome, arquivo))
    }
}

fn ler_pasta(pasta: &Path, dentro: &str, lidos: &mut HashMap<String, Bytes>) -> io::Result<()> {
    for item in fs::read_dir(pasta)? {
        let item = item?;
        let nome = format!("{dentro}/{}", item.file_name().to_string_lossy());
        if item.file_type()?.is_dir() {
            ler_pasta(&item.path(), &nome, lidos)?;
        } else {
            lidos.insert(nome, fs::read(item.path())?.into());
        }
    }
    Ok(())
}

fn tipo(nome: &str) -> Option<&'static str> {
    Some(match nome.rsplit('.').next()? {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "webmanifest" => "application/manifest+json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" => "image/jpeg",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "txt" => "text/plain; charset=utf-8",
        _ => return None,
    })
}

pub async fn atender(
    State(app): State<App>,
    metodo: Method,
    endereco: Uri,
    cabecalhos: HeaderMap,
) -> Response {
    if metodo != Method::GET && metodo != Method::HEAD {
        return StatusCode::METHOD_NOT_ALLOWED.into_response();
    }
    match app.paginas().achar(endereco.path()) {
        Some((nome, arquivo)) => responder(nome, arquivo, &cabecalhos),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

fn responder(nome: &str, arquivo: &Arquivo, pedido: &HeaderMap) -> Response {
    let tem = |cabecalho: HeaderName, parte: &str| {
        pedido
            .get_all(cabecalho)
            .iter()
            .filter_map(|valor| valor.to_str().ok())
            .flat_map(|valor| valor.split(','))
            .any(|valor| valor.split(';').next().unwrap_or_default().trim() == parte)
    };
    let etiqueta = arquivo.etiqueta.to_str().unwrap_or_default();
    let mut resposta = if tem(header::IF_NONE_MATCH, etiqueta) {
        StatusCode::NOT_MODIFIED.into_response()
    } else {
        let (forma, dados) = match (&arquivo.brotli, &arquivo.gzip) {
            (Some(dados), _) if tem(header::ACCEPT_ENCODING, "br") => (Some("br"), dados),
            (_, Some(dados)) if tem(header::ACCEPT_ENCODING, "gzip") => (Some("gzip"), dados),
            _ => (None, &arquivo.inteiro),
        };
        let mut resposta = Response::new(Body::from(dados.clone()));
        let cabecalhos = resposta.headers_mut();
        cabecalhos.insert(header::CONTENT_TYPE, HeaderValue::from_static(arquivo.tipo));
        if let Some(forma) = forma {
            cabecalhos.insert(header::CONTENT_ENCODING, HeaderValue::from_static(forma));
        }
        resposta
    };
    let cabecalhos = resposta.headers_mut();
    let guardar = if nome.starts_with(COM_NOME_UNICO) {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    cabecalhos.insert(header::CACHE_CONTROL, HeaderValue::from_static(guardar));
    cabecalhos.insert(header::ETAG, arquivo.etiqueta.clone());
    cabecalhos.insert(header::VARY, HeaderValue::from_static("Accept-Encoding"));
    cabecalhos.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(REGRAS),
    );
    for (nome, valor) in [
        ("x-robots-tag", "noindex, nofollow"),
        ("cross-origin-opener-policy", "same-origin"),
        (
            "permissions-policy",
            "camera=(), microphone=(), geolocation=()",
        ),
    ] {
        cabecalhos.insert(
            HeaderName::from_static(nome),
            HeaderValue::from_static(valor),
        );
    }
    resposta
}

#[cfg(test)]
mod testes {
    use super::*;

    fn site() -> Site {
        let arquivo = |tipo, brotli: Option<&'static [u8]>| Arquivo {
            tipo,
            etiqueta: HeaderValue::from_static("W/\"abc\""),
            inteiro: Bytes::from_static(b"inteiro"),
            brotli: brotli.map(Bytes::from_static),
            gzip: None,
        };
        Site(HashMap::from([
            (INICIO.to_string(), arquivo("text/html", Some(b"br"))),
            ("/assets/a.js".to_string(), arquivo("text/javascript", None)),
        ]))
    }

    #[test]
    fn endereco_de_pagina_abre_o_inicio() {
        let site = site();
        let achar = |caminho| site.achar(caminho).map(|(nome, _)| nome);
        for pagina in ["/", "/convite", "/anotacao/12", "/index.html"] {
            assert_eq!(achar(pagina), Some(INICIO), "{pagina}");
        }
        assert_eq!(achar("/assets/a.js"), Some("/assets/a.js"));
        for fora in ["/assets/velho.js", "/.env", "/assets/../../.env"] {
            assert_eq!(achar(fora), None, "{fora}");
        }
    }

    #[test]
    fn so_o_arquivo_de_nome_unico_fica_guardado() {
        let site = site();
        let pedir = |caminho, pares: &[(HeaderName, &'static str)]| {
            let mut pedido = HeaderMap::new();
            for (nome, valor) in pares {
                pedido.insert(nome, HeaderValue::from_static(valor));
            }
            let (nome, arquivo) = site.achar(caminho).unwrap();
            responder(nome, arquivo, &pedido)
        };
        let ler = |resposta: &Response, nome: HeaderName| {
            resposta
                .headers()
                .get(nome)
                .map(|valor| valor.to_str().unwrap().to_string())
        };
        let pagina = pedir("/", &[(header::ACCEPT_ENCODING, "gzip, br;q=1.0")]);
        assert_eq!(
            ler(&pagina, header::CACHE_CONTROL).as_deref(),
            Some("no-cache")
        );
        assert_eq!(
            ler(&pagina, header::CONTENT_ENCODING).as_deref(),
            Some("br")
        );
        let script = pedir("/assets/a.js", &[(header::ACCEPT_ENCODING, "br")]);
        assert!(
            ler(&script, header::CACHE_CONTROL)
                .unwrap()
                .contains("immutable")
        );
        assert_eq!(ler(&script, header::CONTENT_ENCODING), None);
        let igual = pedir("/", &[(header::IF_NONE_MATCH, "W/\"abc\"")]);
        assert_eq!(igual.status(), StatusCode::NOT_MODIFIED);
    }
}
