use std::convert::Infallible;

use axum::{Json, extract::FromRequestParts, http::request::Parts};
use serde::Serialize;
use serde_json::Value;
use sqlx::{PgConnection, PgPool, Postgres, Transaction};

use super::comum::ErroApi;

const CABECALHO: &str = "x-envio";
const TAMANHO_DA_CHAVE: usize = 36;

/// Chave que o front manda ao criar algo. O mesmo pedido repetido traz a mesma chave.
pub struct Envio(Option<String>);

impl<S: Send + Sync> FromRequestParts<S> for Envio {
    type Rejection = Infallible;

    async fn from_request_parts(partes: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        let chave = partes
            .headers
            .get(CABECALHO)
            .and_then(|valor| valor.to_str().ok())
            .filter(|valor| !valor.is_empty() && valor.len() <= TAMANHO_DA_CHAVE)
            .map(str::to_string);
        Ok(Self(chave))
    }
}

impl Envio {
    /// A resposta de antes, se este envio já foi atendido. Senão, reserva a chave na transação.
    pub async fn repetido(
        &self,
        conexao: &mut PgConnection,
    ) -> Result<Option<Json<Value>>, ErroApi> {
        let Some(chave) = &self.0 else {
            return Ok(None);
        };
        let reservou = sqlx::query("INSERT INTO envios (chave) VALUES ($1) ON CONFLICT DO NOTHING")
            .bind(chave)
            .execute(&mut *conexao)
            .await?
            .rows_affected();
        if reservou > 0 {
            return Ok(None);
        }
        let resposta: Option<String> =
            sqlx::query_scalar("SELECT resposta FROM envios WHERE chave = $1")
                .bind(chave)
                .fetch_one(conexao)
                .await?;
        let resposta = resposta
            .and_then(|texto| serde_json::from_str(&texto).ok())
            .unwrap_or(Value::Null);
        Ok(Some(Json(resposta)))
    }

    /// Guarda a resposta junto com o que foi criado e confirma a transação.
    pub async fn concluir(
        self,
        mut transacao: Transaction<'_, Postgres>,
        resposta: impl Serialize,
    ) -> Result<Json<Value>, ErroApi> {
        let resposta = serde_json::to_value(resposta).map_err(|erro| {
            log::error!("não consegui montar a resposta: {erro}");
            ErroApi::interno("Erro interno ao montar a resposta.")
        })?;
        if let Some(chave) = self.0 {
            sqlx::query("UPDATE envios SET resposta = $1 WHERE chave = $2")
                .bind(resposta.to_string())
                .bind(chave)
                .execute(&mut *transacao)
                .await?;
        }
        transacao.commit().await?;
        Ok(Json(resposta))
    }
}

pub async fn apagar_antigos(pool: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM envios WHERE criado_em < now() - interval '7 days'")
        .execute(pool)
        .await?;
    sqlx::query("DELETE FROM anotacoes_saidas WHERE quando < now() - interval '30 days'")
        .execute(pool)
        .await?;
    Ok(())
}
