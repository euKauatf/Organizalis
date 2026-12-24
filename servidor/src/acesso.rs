use std::net::{IpAddr, SocketAddr};

use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{HeaderMap, HeaderName, HeaderValue, Method, StatusCode, header, request::Parts},
};
use chrono::{DateTime, Utc};
use nucleo::comum::ErroApi;
use sqlx::{FromRow, PgPool};
use url::Url;

use crate::{app::App, codigo};

const COOKIE: &str = "__Host-organizalis";
const CONTA: &str = "x-conta";
const TAMANHO_DO_TOKEN: usize = 43;
const DIAS_SEM_USO: i32 = 30;
const DIAS_NO_TOTAL: i32 = 180;
const MAXIMO_DO_APARELHO: usize = 80;

/// Quem está pedindo. A conta e o banco vêm só daqui, nunca do que o aparelho manda.
#[derive(Clone, FromRow)]
pub struct Sessao {
    pub id: i32,
    pub conta_id: i32,
    pub email: String,
    pub nome: String,
    pub senha: String,
    pub banco: String,
    pub dono: bool,
    usada_em: DateTime<Utc>,
    #[sqlx(skip)]
    pub do_navegador: bool,
}

impl FromRequestParts<App> for Sessao {
    type Rejection = ErroApi;

    async fn from_request_parts(partes: &mut Parts, app: &App) -> Result<Self, ErroApi> {
        let entrar = || {
            ErroApi::com(
                StatusCode::UNAUTHORIZED,
                "Entre na sua conta para continuar.",
            )
        };
        let (token, do_navegador) = token(&partes.headers).ok_or_else(entrar)?;
        if do_navegador && origem_certa(&partes.headers, &partes.method, app.site()) != Some(true) {
            return Err(outra_origem());
        }
        let sessao = buscar(app.contas().await?, token)
            .await?
            .ok_or_else(entrar)?;
        if informada(&partes.headers).is_some_and(|conta| conta != sessao.conta_id) {
            return Err(entrar());
        }
        Ok(Sessao {
            do_navegador,
            ..sessao
        })
    }
}

/// A conta que a página acha que está usando. Uma aba que ficou aberta com a conta de outra
/// pessoa não pode ler nem gravar na que entrou depois.
fn informada(cabecalhos: &HeaderMap) -> Option<i32> {
    let valor = cabecalhos.get(CONTA)?;
    Some(
        valor
            .to_str()
            .ok()
            .and_then(|texto| texto.parse().ok())
            .unwrap_or(0),
    )
}

impl Sessao {
    /// Pelo navegador, quem grava precisa dizer em qual conta.
    pub fn conferir_gravacao(&self, cabecalhos: &HeaderMap) -> Result<(), ErroApi> {
        if self.do_navegador && informada(cabecalhos).is_none() {
            return Err(ErroApi::ruim("Recarregue a página e tente de novo."));
        }
        Ok(())
    }
}

/// O token e se ele veio do cookie, que o navegador manda sozinho.
fn token(cabecalhos: &HeaderMap) -> Option<(&str, bool)> {
    if let Some(valor) = cabecalhos.get(header::AUTHORIZATION) {
        let token = valor.to_str().ok()?.strip_prefix("Bearer ")?;
        return Some((token, false));
    }
    do_cookie(cabecalhos).map(|token| (token, true))
}

fn do_cookie(cabecalhos: &HeaderMap) -> Option<&str> {
    cabecalhos
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|valor| valor.to_str().ok())
        .flat_map(|valor| valor.split(';'))
        .find_map(|par| par.trim().strip_prefix(COOKIE)?.strip_prefix('='))
}

async fn buscar(pool: &PgPool, token: &str) -> Result<Option<Sessao>, ErroApi> {
    if token.len() != TAMANHO_DO_TOKEN {
        return Ok(None);
    }
    let sessao: Option<Sessao> = sqlx::query_as(
        "SELECT s.id, s.usada_em, c.id AS conta_id, c.email, c.nome, c.senha, c.banco, c.dono \
         FROM sessoes s JOIN contas c ON c.id = s.conta_id \
         WHERE s.token = $1 AND s.usada_em > now() - make_interval(days => $2) \
             AND s.criada_em > now() - make_interval(days => $3)",
    )
    .bind(codigo::resumo(token))
    .bind(DIAS_SEM_USO)
    .bind(DIAS_NO_TOTAL)
    .fetch_optional(pool)
    .await?;
    if let Some(sessao) = &sessao
        && Utc::now() - sessao.usada_em > chrono::Duration::hours(1)
    {
        sqlx::query("UPDATE sessoes SET usada_em = now() WHERE id = $1")
            .bind(sessao.id)
            .execute(pool)
            .await?;
    }
    Ok(sessao)
}

/// Abre a sessão só se a senha ainda for a que acabou de ser conferida.
pub async fn abrir(
    pool: &PgPool,
    conta_id: i32,
    senha: &str,
    aparelho: &str,
) -> Result<Option<String>, ErroApi> {
    sqlx::query(
        "DELETE FROM sessoes WHERE usada_em < now() - make_interval(days => $1) \
             OR criada_em < now() - make_interval(days => $2)",
    )
    .bind(DIAS_SEM_USO)
    .bind(DIAS_NO_TOTAL)
    .execute(pool)
    .await?;
    let token = codigo::sortear()?;
    // O FOR SHARE espera uma troca de senha em andamento, que encerra as outras sessões.
    let abriu = sqlx::query(
        "INSERT INTO sessoes (token, conta_id, aparelho) \
         SELECT $1, id, $2 FROM contas WHERE id = $3 AND senha = $4 FOR SHARE",
    )
    .bind(codigo::resumo(&token))
    .bind(aparelho)
    .bind(conta_id)
    .bind(senha)
    .execute(pool)
    .await?
    .rows_affected()
        > 0;
    Ok(abriu.then_some(token))
}

/// Encerra a sessão que este navegador já tinha, ao entrar de novo.
pub async fn encerrar_anterior(pool: &PgPool, cabecalhos: &HeaderMap) -> Result<(), ErroApi> {
    if let Some(token) = do_cookie(cabecalhos) {
        sqlx::query("DELETE FROM sessoes WHERE token = $1")
            .bind(codigo::resumo(token))
            .execute(pool)
            .await?;
    }
    Ok(())
}

pub fn cookie(token: &str) -> String {
    let duracao = i64::from(DIAS_NO_TOTAL) * 24 * 60 * 60;
    format!("{COOKIE}={token}; Path=/; Max-Age={duracao}; Secure; HttpOnly; SameSite=Strict")
}

pub fn sem_cookie() -> String {
    format!("{COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict")
}

pub fn outra_origem() -> ErroApi {
    ErroApi::com(
        StatusCode::FORBIDDEN,
        "Esse pedido não veio do Organizalis.",
    )
}

/// Se o pedido veio do nosso site. `None` quando o aparelho não disse de onde veio.
pub fn origem_certa(cabecalhos: &HeaderMap, metodo: &Method, site: &str) -> Option<bool> {
    let ler = |nome: HeaderName| cabecalhos.get(nome).map(HeaderValue::as_bytes);
    if let Some(origem) = ler(header::ORIGIN) {
        return Some(origem == site.as_bytes());
    }
    if let Some(relacao) = ler(HeaderName::from_static("sec-fetch-site")) {
        // "none" é o endereço aberto pela própria pessoa, como uma imagem em outra aba.
        return Some(relacao == b"same-origin" || (relacao == b"none" && metodo == Method::GET));
    }
    // iPhone antes do iOS 16.4.
    let endereco = std::str::from_utf8(ler(header::REFERER)?).ok()?;
    Some(Url::parse(endereco).is_ok_and(|url| url.origin().ascii_serialization() == site))
}

pub struct Ip(pub IpAddr);

impl FromRequestParts<App> for Ip {
    type Rejection = ErroApi;

    async fn from_request_parts(partes: &mut Parts, app: &App) -> Result<Self, ErroApi> {
        let da_hospedagem = app
            .cabecalho_do_ip()
            .and_then(|nome| partes.headers.get(nome)?.to_str().ok()?.trim().parse().ok());
        if let Some(ip) = da_hospedagem {
            return Ok(Self(ip));
        }
        partes
            .extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map(|ConnectInfo(endereco)| Self(endereco.ip()))
            .ok_or_else(|| ErroApi::interno("Algo deu errado no servidor. Tente de novo."))
    }
}

/// Nome curto do aparelho, para a pessoa reconhecer na lista.
pub fn aparelho(informado: Option<&str>, cabecalhos: &HeaderMap) -> String {
    if let Some(nome) = informado.map(str::trim).filter(|nome| !nome.is_empty()) {
        return nome
            .chars()
            .filter(|letra| !letra.is_control())
            .take(MAXIMO_DO_APARELHO)
            .collect();
    }
    let texto = cabecalhos
        .get(header::USER_AGENT)
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or_default();
    let achar = |nomes: &[(&str, &'static str)]| {
        nomes
            .iter()
            .find(|(marca, _)| texto.contains(marca))
            .map(|(_, nome)| *nome)
    };
    let navegador = achar(&[
        ("Edg", "Edge"),
        ("OPR/", "Opera"),
        ("SamsungBrowser", "Samsung Internet"),
        ("Firefox", "Firefox"),
        ("FxiOS", "Firefox"),
        ("CriOS", "Chrome"),
        ("Chrome", "Chrome"),
        ("Safari", "Safari"),
    ]);
    let sistema = achar(&[
        ("iPhone", "iPhone"),
        ("iPad", "iPad"),
        ("Android", "Android"),
        ("Windows", "Windows"),
        ("Mac OS", "Mac"),
        ("Linux", "Linux"),
    ]);
    match (navegador, sistema) {
        (Some(navegador), Some(sistema)) => format!("{navegador} no {sistema}"),
        (Some(nome), None) | (None, Some(nome)) => nome.to_string(),
        (None, None) => "Aparelho desconhecido".to_string(),
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    const SITE: &str = "https://exemplo.fly.dev";

    fn com(pares: &[(&'static str, &str)]) -> HeaderMap {
        pares
            .iter()
            .map(|(nome, valor)| {
                (
                    HeaderName::from_static(nome),
                    HeaderValue::from_str(valor).unwrap(),
                )
            })
            .collect()
    }

    #[test]
    fn so_aceita_o_proprio_site() {
        let testar =
            |pares: &[(&'static str, &str)], metodo| origem_certa(&com(pares), &metodo, SITE);
        assert_eq!(testar(&[("origin", SITE)], Method::POST), Some(true));
        assert_eq!(testar(&[("origin", "null")], Method::POST), Some(false));
        assert_eq!(
            testar(&[("origin", "https://outro.fly.dev")], Method::GET),
            Some(false)
        );
        for (relacao, metodo, esperado) in [
            ("same-origin", Method::POST, true),
            ("same-site", Method::GET, false),
            ("cross-site", Method::GET, false),
            ("none", Method::GET, true),
            ("none", Method::POST, false),
        ] {
            assert_eq!(
                testar(&[("sec-fetch-site", relacao)], metodo),
                Some(esperado)
            );
        }
        let referencia = |endereco| testar(&[("referer", endereco)], Method::GET);
        assert_eq!(referencia("https://exemplo.fly.dev/agenda"), Some(true));
        assert_eq!(referencia("https://exemplo.fly.dev.mau.com/"), Some(false));
        assert_eq!(testar(&[], Method::GET), None);
    }

    #[test]
    fn le_o_token_so_do_lugar_certo() {
        let ler = |pares: &[(&'static str, &str)]| {
            token(&com(pares)).map(|(token, navegador)| (token.to_string(), navegador))
        };
        assert_eq!(
            ler(&[("cookie", "a=1; __Host-organizalis=abc; b=2")]),
            Some(("abc".to_string(), true))
        );
        assert_eq!(ler(&[("cookie", "organizalis=abc")]), None);
        assert_eq!(ler(&[("cookie", "x__Host-organizalis=abc")]), None);
        assert_eq!(ler(&[("cookie", "__Host-organizalis2=abc")]), None);
        assert_eq!(
            ler(&[("authorization", "Bearer abc")]),
            Some(("abc".to_string(), false))
        );
        assert_eq!(ler(&[("authorization", "Basic abc")]), None);
    }

    #[test]
    fn da_nome_ao_aparelho() {
        let de = |texto| aparelho(None, &com(&[("user-agent", texto)]));
        assert_eq!(
            de("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1"),
            "Safari no iPhone"
        );
        assert_eq!(
            de("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36"),
            "Chrome no Android"
        );
        assert_eq!(de("curl/8"), "Aparelho desconhecido");
        assert_eq!(
            aparelho(Some(" PC da sala "), &HeaderMap::new()),
            "PC da sala"
        );
    }
}
