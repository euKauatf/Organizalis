use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, FromRequestParts, Path, State},
    http::{StatusCode, request::Parts},
    routing::{delete, get, post},
};
use chrono::{DateTime, Utc};
use nucleo::comum::{Corpo, ErroApi};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::FromRow;

use crate::{
    acesso::{Ip, Sessao},
    app::App,
    codigo,
    contas::{MAXIMO_DO_CORPO, confirmar, ler_email},
};

const DIAS_DO_CONVITE: i32 = 3;
const SEM_CONTA: &str = "Essa conta não existe.";

pub fn rotas() -> Router<App> {
    Router::new()
        .route("/api/contas", get(listar_contas))
        .route("/api/contas/{id}/redefinir", post(criar_redefinicao))
        .route("/api/convites", get(listar_convites).post(convidar))
        .route("/api/convites/{id}", delete(cancelar_convite))
        .layer(DefaultBodyLimit::max(MAXIMO_DO_CORPO))
}

struct Dono(Sessao);

impl FromRequestParts<App> for Dono {
    type Rejection = ErroApi;

    async fn from_request_parts(partes: &mut Parts, app: &App) -> Result<Self, ErroApi> {
        let sessao = Sessao::from_request_parts(partes, app).await?;
        if !sessao.dono {
            return Err(ErroApi::com(
                StatusCode::FORBIDDEN,
                "Só quem cuida do Organizalis pode fazer isso.",
            ));
        }
        Ok(Self(sessao))
    }
}

/// O código vai depois do `#`, que o navegador não manda ao servidor nem a outros sites.
pub async fn link_de_convite(app: &App, email: &str, dono: bool) -> Result<String, ErroApi> {
    let email = ler_email(email).ok_or_else(|| ErroApi::ruim("Esse e-mail não parece certo."))?;
    let pool = app.contas().await?;
    let existe: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM contas WHERE email = $1)")
        .bind(&email)
        .fetch_one(pool)
        .await?;
    if existe {
        return Err(ErroApi::conflito("Já existe uma conta com esse e-mail."));
    }
    let codigo = codigo::sortear()?;
    sqlx::query(
        "INSERT INTO convites (codigo, email, dono, vence_em) \
         VALUES ($1, $2, $3, now() + make_interval(days => $4))",
    )
    .bind(codigo::resumo(&codigo))
    .bind(email)
    .bind(dono)
    .bind(DIAS_DO_CONVITE)
    .execute(pool)
    .await?;
    Ok(format!("{}/convite#{codigo}", app.site()))
}

/// Vale por 1 hora e substitui o link anterior.
pub async fn link_de_redefinicao(app: &App, email: &str) -> Result<String, ErroApi> {
    let codigo = codigo::sortear()?;
    let mut transacao = app.contas().await?.begin().await?;
    let conta_id: i32 = sqlx::query_scalar("SELECT id FROM contas WHERE email = $1 FOR UPDATE")
        .bind(email.trim().to_ascii_lowercase())
        .fetch_optional(&mut *transacao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(SEM_CONTA))?;
    sqlx::query("DELETE FROM redefinicoes WHERE conta_id = $1 OR vence_em < now()")
        .bind(conta_id)
        .execute(&mut *transacao)
        .await?;
    sqlx::query(
        "INSERT INTO redefinicoes (codigo, conta_id, vence_em) \
         VALUES ($1, $2, now() + interval '1 hour')",
    )
    .bind(codigo::resumo(&codigo))
    .bind(conta_id)
    .execute(&mut *transacao)
    .await?;
    transacao.commit().await?;
    Ok(format!("{}/redefinir#{codigo}", app.site()))
}

#[derive(Serialize, FromRow)]
struct Pessoa {
    id: i32,
    nome: String,
    email: String,
    dono: bool,
    criada_em: DateTime<Utc>,
}

async fn listar_contas(State(app): State<App>, _: Dono) -> Result<Json<Vec<Pessoa>>, ErroApi> {
    let pessoas = sqlx::query_as("SELECT id, nome, email, dono, criada_em FROM contas ORDER BY id")
        .fetch_all(app.contas().await?)
        .await?;
    Ok(Json(pessoas))
}

#[derive(Serialize, FromRow)]
struct Convite {
    id: i32,
    email: String,
    criado_em: DateTime<Utc>,
    vence_em: DateTime<Utc>,
}

async fn listar_convites(State(app): State<App>, _: Dono) -> Result<Json<Vec<Convite>>, ErroApi> {
    let convites = sqlx::query_as(
        "SELECT id, email, criado_em, vence_em FROM convites \
         WHERE usado_em IS NULL AND vence_em > now() AND NOT dono ORDER BY id",
    )
    .fetch_all(app.contas().await?)
    .await?;
    Ok(Json(convites))
}

#[derive(Deserialize)]
struct Convidado {
    email: String,
}

async fn convidar(
    State(app): State<App>,
    _: Dono,
    Corpo(convidado): Corpo<Convidado>,
) -> Result<Json<Value>, ErroApi> {
    let link = link_de_convite(&app, &convidado.email, false).await?;
    Ok(Json(json!({ "link": link })))
}

async fn cancelar_convite(
    State(app): State<App>,
    _: Dono,
    Path(id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    // Vencer em vez de apagar: um banco pela metade continua anotado.
    let cancelou = sqlx::query(
        "UPDATE convites SET vence_em = now() \
         WHERE id = $1 AND usado_em IS NULL AND vence_em > now() AND NOT dono",
    )
    .bind(id)
    .execute(app.contas().await?)
    .await?
    .rows_affected();
    if cancelou == 0 {
        return Err(ErroApi::nao_encontrado(
            "Esse convite não está mais aberto.",
        ));
    }
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct Confirmacao {
    senha: String,
}

/// Pede a senha do dono: uma sessão roubada não pode abrir a conta dos outros.
async fn criar_redefinicao(
    State(app): State<App>,
    Dono(sessao): Dono,
    ip: Ip,
    Path(id): Path<i32>,
    Corpo(Confirmacao { senha }): Corpo<Confirmacao>,
) -> Result<Json<Value>, ErroApi> {
    confirmar(&app, &sessao, ip, &senha).await?;
    let email: String = sqlx::query_scalar("SELECT email FROM contas WHERE id = $1")
        .bind(id)
        .fetch_optional(app.contas().await?)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(SEM_CONTA))?;
    let link = link_de_redefinicao(&app, &email).await?;
    Ok(Json(json!({ "link": link })))
}
