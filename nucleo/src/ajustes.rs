use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, put},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};

use super::comum::{Corpo, ErroApi};

// As mesmas de `app/src/lib/sincronia.ts`.
const CHAVES: &[&str] = &[
    "brain-prefs",
    "organizalis-temas",
    "brain-layout",
    "brain-verso",
    "brain-verso-orientacao",
    "financas:modo",
    "agenda:preferencias",
];
const TAMANHO_MAXIMO: usize = 200 * 1024;
const FOLGA_DO_RELOGIO_MS: i64 = 60_000;

#[derive(Deserialize)]
struct Mudanca {
    valor: String,
    mudado_em: i64,
}

#[derive(Serialize, FromRow)]
struct Ajuste {
    chave: String,
    valor: String,
    mudado_em: i64,
}

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route("/api/ajustes", get(listar))
        .route("/api/ajustes/{chave}", put(guardar))
}

async fn listar(State(pool): State<PgPool>) -> Result<Json<Vec<Ajuste>>, ErroApi> {
    let ajustes = sqlx::query_as("SELECT chave, valor, mudado_em FROM ajustes")
        .fetch_all(&pool)
        .await?;
    Ok(Json(ajustes))
}

/// Só troca se a mudança for mais nova, e devolve o que ficou valendo.
async fn guardar(
    State(pool): State<PgPool>,
    Path(chave): Path<String>,
    Corpo(Mudanca { valor, mudado_em }): Corpo<Mudanca>,
) -> Result<Json<Ajuste>, ErroApi> {
    conferir(&chave, &valor)?;
    // Um aparelho com o relógio adiantado não pode vencer todos os outros por horas.
    let mudado_em = mudado_em.min(Utc::now().timestamp_millis() + FOLGA_DO_RELOGIO_MS);
    let mut transacao = pool.begin().await?;
    sqlx::query(
        "INSERT INTO ajustes (chave, valor, mudado_em) VALUES ($1, $2, $3) \
         ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, mudado_em = excluded.mudado_em \
         WHERE ajustes.mudado_em < excluded.mudado_em",
    )
    .bind(&chave)
    .bind(valor)
    .bind(mudado_em)
    .execute(&mut *transacao)
    .await?;
    let ficou = sqlx::query_as("SELECT chave, valor, mudado_em FROM ajustes WHERE chave = $1")
        .bind(chave)
        .fetch_one(&mut *transacao)
        .await?;
    transacao.commit().await?;
    Ok(Json(ficou))
}

fn conferir(chave: &str, valor: &str) -> Result<(), ErroApi> {
    if !CHAVES.contains(&chave) {
        return Err(ErroApi::nao_encontrado("Esse ajuste não existe."));
    }
    if valor.len() > TAMANHO_MAXIMO {
        return Err(ErroApi::grande_demais(
            "Esse ajuste é grande demais para guardar.",
        ));
    }
    serde_json::from_str::<serde::de::IgnoredAny>(valor)
        .map(|_| ())
        .map_err(|_| ErroApi::ruim("Esse ajuste não pôde ser lido."))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_aceita_ajuste_conhecido_e_inteiro() {
        assert!(conferir("brain-prefs", "{\"tema\":\"dark\"}").is_ok());
        assert!(conferir("financas:modo", "\"basico\"").is_ok());
        assert!(conferir("organizalis-notas-rapidas", "{}").is_err());
        assert!(conferir("brain-prefs", "{\"tema\":").is_err());
        assert!(conferir("brain-prefs", "").is_err());
        let grande = format!("\"{}\"", "a".repeat(TAMANHO_MAXIMO));
        assert!(conferir("brain-layout", &grande).is_err());
    }
}
