use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::{HeaderMap, StatusCode, header},
    response::{AppendHeaders, IntoResponse, Response},
    routing::{delete, get, post, put},
};
use chrono::{DateTime, Utc};
use nucleo::comum::{Corpo, ErroApi};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool};

use crate::{
    acesso::{self, Ip, Sessao},
    app::App,
    codigo, nova, senha,
    tentativas::Tentativa,
};

pub const MAXIMO_DO_CORPO: usize = 16 * 1024;
const MAXIMO_DO_NOME: usize = 80;
const NAO_CONFERE: &str = "E-mail ou senha não conferem.";
pub const LINK_VENCIDO: &str = "Este link venceu ou já foi usado. Peça um novo.";

pub fn rotas() -> Router<App> {
    Router::new()
        .route("/api/conta", get(minha_conta))
        .route("/api/conta/entrar", post(entrar))
        .route("/api/conta/sair", post(sair))
        .route("/api/conta/senha", put(trocar_senha))
        .route("/api/conta/redefinir", post(redefinir))
        .route("/api/conta/convite", post(aceitar_convite))
        .route("/api/conta/convite/ver", post(ver_convite))
        .route(
            "/api/conta/sessoes",
            get(listar_sessoes).delete(encerrar_outras),
        )
        .route("/api/conta/sessoes/{id}", delete(encerrar))
        .layer(DefaultBodyLimit::max(MAXIMO_DO_CORPO))
}

/// Um e-mail aceito, sempre em minúsculas.
pub fn ler_email(texto: &str) -> Option<String> {
    let email = texto.trim().to_ascii_lowercase();
    let (nome, dominio) = email.split_once('@')?;
    let bom = email.len() <= 254
        && email.bytes().all(|b| b.is_ascii_graphic())
        && !nome.is_empty()
        && dominio.contains('.')
        && !dominio.contains('@');
    bom.then_some(email)
}

/// Um e-mail aceito e ainda sem conta.
pub async fn email_livre(pool: &PgPool, texto: &str) -> Result<String, ErroApi> {
    let email = ler_email(texto).ok_or_else(|| ErroApi::ruim("Esse e-mail não parece certo."))?;
    let existe: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM contas WHERE email = $1)")
        .bind(&email)
        .fetch_one(pool)
        .await?;
    if existe {
        return Err(ErroApi::conflito("Já existe uma conta com esse e-mail."));
    }
    Ok(email)
}

#[derive(Deserialize)]
struct Aparelho {
    /// O app do computador recebe a sessão no corpo, porque não usa cookie.
    #[serde(default)]
    app: bool,
    aparelho: Option<String>,
}

impl Aparelho {
    fn nome(&self, cabecalhos: &HeaderMap) -> String {
        acesso::aparelho(self.aparelho.as_deref(), cabecalhos)
    }

    fn responder(&self, token: &str, id: i32, nome: &str, email: &str, dono: bool) -> Response {
        let mut corpo = json!({ "id": id, "nome": nome, "email": email, "dono": dono });
        if self.app {
            corpo["sessao"] = Value::from(token);
            return Json(corpo).into_response();
        }
        (
            AppendHeaders([(header::SET_COOKIE, acesso::cookie(token))]),
            Json(corpo),
        )
            .into_response()
    }
}

#[derive(Deserialize)]
struct Entrada {
    email: String,
    senha: String,
    #[serde(flatten)]
    aparelho: Aparelho,
}

#[derive(FromRow)]
struct Conta {
    id: i32,
    nome: String,
    senha: String,
    dono: bool,
}

async fn entrar(
    State(app): State<App>,
    Ip(ip): Ip,
    cabecalhos: HeaderMap,
    Corpo(dados): Corpo<Entrada>,
) -> Result<Response, ErroApi> {
    let pool = app.contas().await?;
    let email = dados.email.trim().to_ascii_lowercase();
    let tentativa = Tentativa::nova(&email, ip);
    tentativa.contar(pool).await?;
    let conta: Option<Conta> =
        sqlx::query_as("SELECT id, nome, senha, dono FROM contas WHERE email = $1")
            .bind(&email)
            .fetch_optional(pool)
            .await?;
    let guardada = conta.as_ref().map(|conta| conta.senha.clone());
    let certa = senha::confere(&dados.senha, guardada).await?;
    let recusar = || ErroApi::com(StatusCode::UNAUTHORIZED, NAO_CONFERE);
    let conta = conta.filter(|_| certa).ok_or_else(recusar)?;

    let aparelho = dados.aparelho.nome(&cabecalhos);
    let token = acesso::abrir(pool, conta.id, &conta.senha, &aparelho)
        .await?
        .ok_or_else(recusar)?;
    tentativa.acertou(pool).await?;
    if !dados.aparelho.app {
        acesso::encerrar_anterior(pool, &cabecalhos).await?;
    }
    Ok(dados
        .aparelho
        .responder(&token, conta.id, &conta.nome, &email, conta.dono))
}

async fn minha_conta(sessao: Sessao) -> Json<Value> {
    Json(json!({
        "id": sessao.conta_id,
        "nome": sessao.nome,
        "email": sessao.email,
        "dono": sessao.dono,
    }))
}

async fn sair(State(app): State<App>, sessao: Sessao) -> Result<Response, ErroApi> {
    sqlx::query("DELETE FROM sessoes WHERE id = $1")
        .bind(sessao.id)
        .execute(app.contas().await?)
        .await?;
    Ok((
        AppendHeaders([
            (header::SET_COOKIE, acesso::sem_cookie()),
            (
                header::HeaderName::from_static("clear-site-data"),
                "\"cache\"".to_string(),
            ),
        ]),
        Json(json!({ "ok": true })),
    )
        .into_response())
}

/// Pede a senha de novo antes de algo delicado, com o mesmo limite de tentativas do login.
pub async fn confirmar(app: &App, sessao: &Sessao, ip: Ip, senha: &str) -> Result<(), ErroApi> {
    let pool = app.contas().await?;
    let tentativa = Tentativa::com_sessao(&sessao.email, ip.0);
    tentativa.contar(pool).await?;
    if !senha::confere(senha, Some(sessao.senha.clone())).await? {
        return Err(ErroApi::com(
            StatusCode::FORBIDDEN,
            "A sua senha não confere.",
        ));
    }
    tentativa.acertou(pool).await
}

#[derive(Deserialize)]
struct Troca {
    atual: String,
    nova: String,
}

async fn trocar_senha(
    State(app): State<App>,
    sessao: Sessao,
    ip: Ip,
    Corpo(troca): Corpo<Troca>,
) -> Result<Json<Value>, ErroApi> {
    senha::conferir_regras(&troca.nova, &sessao.email)?;
    confirmar(&app, &sessao, ip, &troca.atual).await?;
    let nova = senha::cifrar(&troca.nova).await?;
    let mut transacao = app.contas().await?.begin().await?;
    let trocou = sqlx::query("UPDATE contas SET senha = $1 WHERE id = $2 AND senha = $3")
        .bind(nova)
        .bind(sessao.conta_id)
        .bind(&sessao.senha)
        .execute(&mut *transacao)
        .await?
        .rows_affected();
    if trocou == 0 {
        return Err(ErroApi::conflito(
            "A senha mudou em outro aparelho. Entre de novo.",
        ));
    }
    sqlx::query("DELETE FROM redefinicoes WHERE conta_id = $1")
        .bind(sessao.conta_id)
        .execute(&mut *transacao)
        .await?;
    sqlx::query("DELETE FROM sessoes WHERE conta_id = $1 AND id <> $2")
        .bind(sessao.conta_id)
        .bind(sessao.id)
        .execute(&mut *transacao)
        .await?;
    transacao.commit().await?;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct Redefinicao {
    codigo: String,
    senha: String,
}

async fn redefinir(
    State(app): State<App>,
    Ip(ip): Ip,
    Corpo(dados): Corpo<Redefinicao>,
) -> Result<Json<Value>, ErroApi> {
    let vencido = || ErroApi::ruim(LINK_VENCIDO);
    let pool = app.contas().await?;
    let codigo = codigo::resumo(&dados.codigo);
    let (conta_id, email): (i32, String) = sqlx::query_as(
        "SELECT c.id, c.email FROM redefinicoes r JOIN contas c ON c.id = r.conta_id \
         WHERE r.codigo = $1 AND r.vence_em > now()",
    )
    .bind(codigo)
    .fetch_optional(pool)
    .await?
    .ok_or_else(vencido)?;
    senha::conferir_regras(&dados.senha, &email)?;
    let nova = senha::cifrar(&dados.senha).await?;

    let mut transacao = pool.begin().await?;
    sqlx::query("UPDATE contas SET senha = $1 WHERE id = $2")
        .bind(nova)
        .bind(conta_id)
        .execute(&mut *transacao)
        .await?;
    let usou = sqlx::query("DELETE FROM redefinicoes WHERE codigo = $1 AND vence_em > now()")
        .bind(codigo)
        .execute(&mut *transacao)
        .await?
        .rows_affected();
    if usou == 0 {
        return Err(vencido());
    }
    sqlx::query("DELETE FROM sessoes WHERE conta_id = $1")
        .bind(conta_id)
        .execute(&mut *transacao)
        .await?;
    transacao.commit().await?;
    // A senha já mudou: falhar aqui não pode virar um aviso de erro.
    let _ = Tentativa::nova(&email, ip).acertou(pool).await;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct Codigo {
    codigo: String,
}

async fn ver_convite(
    State(app): State<App>,
    Corpo(Codigo { codigo }): Corpo<Codigo>,
) -> Result<Json<Value>, ErroApi> {
    let email = email_do_convite(app.contas().await?, &codigo).await?;
    Ok(Json(json!({ "email": email })))
}

/// O e-mail que o convite já traz, ou vazio se quem recebeu é que escolhe.
async fn email_do_convite(pool: &PgPool, codigo: &str) -> Result<String, ErroApi> {
    let (email, usado): (String, bool) = sqlx::query_as(
        "SELECT email, usado_em IS NOT NULL FROM convites \
         WHERE codigo = $1 AND (usado_em IS NOT NULL OR vence_em > now())",
    )
    .bind(codigo::resumo(codigo))
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ErroApi::ruim(LINK_VENCIDO))?;
    if usado {
        return Err(ErroApi::conflito(
            "Este convite já foi usado. Se foi você, entre com o seu e-mail e a sua senha.",
        ));
    }
    Ok(email)
}

#[derive(Deserialize)]
struct Aceite {
    codigo: String,
    /// Só vale quando o convite não traz um.
    #[serde(default)]
    email: String,
    nome: String,
    senha: String,
    #[serde(flatten)]
    aparelho: Aparelho,
}

async fn aceitar_convite(
    State(app): State<App>,
    cabecalhos: HeaderMap,
    Corpo(dados): Corpo<Aceite>,
) -> Result<Response, ErroApi> {
    let nome = dados.nome.trim().to_string();
    if nome.is_empty() || nome.chars().count() > MAXIMO_DO_NOME {
        return Err(ErroApi::ruim("Escreva seu nome, com até 80 letras."));
    }
    let pool = app.contas().await?;
    let do_convite = email_do_convite(pool, &dados.codigo).await?;
    let email = if do_convite.is_empty() {
        email_livre(pool, &dados.email).await?
    } else {
        do_convite
    };
    let codigo = codigo::resumo(&dados.codigo);
    senha::conferir_regras(&dados.senha, &email)?;
    let cifrada = senha::cifrar(&dados.senha).await?;

    // Numa tarefa à parte, fechar a página no meio não deixa a conta pela metade.
    let conta = tokio::spawn({
        let (app, cifrada) = (app.clone(), cifrada.clone());
        let (email, nome) = (email.clone(), nome.clone());
        async move { nova::criar(&app, codigo, &email, &nome, &cifrada).await }
    })
    .await
    .map_err(|erro| {
        log::error!("a criação da conta parou: {erro}");
        ErroApi::interno("Não consegui criar a conta. Tente de novo.")
    })??;

    let aparelho = dados.aparelho.nome(&cabecalhos);
    let token = acesso::abrir(pool, conta.id, &cifrada, &aparelho)
        .await?
        .ok_or_else(|| ErroApi::conflito("A conta foi criada. Entre com a sua senha."))?;
    if !dados.aparelho.app {
        acesso::encerrar_anterior(pool, &cabecalhos).await?;
    }
    Ok(dados
        .aparelho
        .responder(&token, conta.id, &nome, &email, conta.dono))
}

#[derive(Serialize, FromRow)]
struct Conectado {
    id: i32,
    aparelho: String,
    criada_em: DateTime<Utc>,
    usada_em: DateTime<Utc>,
    atual: bool,
}

async fn listar_sessoes(
    State(app): State<App>,
    sessao: Sessao,
) -> Result<Json<Vec<Conectado>>, ErroApi> {
    let sessoes = sqlx::query_as(
        "SELECT id, aparelho, criada_em, usada_em, id = $1 AS atual FROM sessoes \
         WHERE conta_id = $2 ORDER BY usada_em DESC, id DESC",
    )
    .bind(sessao.id)
    .bind(sessao.conta_id)
    .fetch_all(app.contas().await?)
    .await?;
    Ok(Json(sessoes))
}

async fn encerrar(
    State(app): State<App>,
    sessao: Sessao,
    Path(id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let encerrou = sqlx::query("DELETE FROM sessoes WHERE id = $1 AND conta_id = $2")
        .bind(id)
        .bind(sessao.conta_id)
        .execute(app.contas().await?)
        .await?
        .rows_affected();
    if encerrou == 0 {
        return Err(ErroApi::nao_encontrado("Esse aparelho já saiu."));
    }
    Ok(Json(json!({ "ok": true })))
}

async fn encerrar_outras(State(app): State<App>, sessao: Sessao) -> Result<Json<Value>, ErroApi> {
    sqlx::query("DELETE FROM sessoes WHERE conta_id = $1 AND id <> $2")
        .bind(sessao.conta_id)
        .bind(sessao.id)
        .execute(app.contas().await?)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_o_email() {
        assert_eq!(
            ler_email(" Alguem@Exemplo.COM ").as_deref(),
            Some("alguem@exemplo.com")
        );
        for ruim in [
            "",
            "a",
            "a@b",
            "@b.com",
            "a b@c.com",
            "a@b@c.com",
            "á@b.com",
        ] {
            assert_eq!(ler_email(ruim), None, "{ruim}");
        }
    }
}
