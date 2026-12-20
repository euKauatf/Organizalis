use axum::{
    extract::{FromRequest, FromRequestParts, Json, Query, Request, rejection::JsonRejection},
    http::{StatusCode, request::Parts},
    response::{IntoResponse, Response},
};
use serde::de::DeserializeOwned;
use serde_json::json;

pub struct ErroApi(StatusCode, String);

impl ErroApi {
    pub fn ruim(mensagem: &str) -> Self {
        Self(StatusCode::BAD_REQUEST, mensagem.to_string())
    }

    pub fn nao_encontrado(mensagem: &str) -> Self {
        Self(StatusCode::NOT_FOUND, mensagem.to_string())
    }

    pub fn sem_processar(mensagem: String) -> Self {
        Self(StatusCode::UNPROCESSABLE_ENTITY, mensagem)
    }
}

impl IntoResponse for ErroApi {
    fn into_response(self) -> Response {
        (self.0, axum::Json(json!({ "detail": self.1 }))).into_response()
    }
}

impl From<sqlx::Error> for ErroApi {
    fn from(erro: sqlx::Error) -> Self {
        eprintln!("erro no banco: {erro}");
        Self(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Erro interno ao acessar o banco.".to_string(),
        )
    }
}

pub struct Corpo<T>(pub T);

impl<S, T> FromRequest<S> for Corpo<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ErroApi;

    async fn from_request(req: Request, estado: &S) -> Result<Self, Self::Rejection> {
        Json::<T>::from_request(req, estado)
            .await
            .map(|Json(valor)| Corpo(valor))
            .map_err(|erro: JsonRejection| ErroApi::sem_processar(erro.body_text()))
    }
}

pub struct Consulta<T>(pub T);

impl<S, T> FromRequestParts<S> for Consulta<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ErroApi;

    async fn from_request_parts(partes: &mut Parts, estado: &S) -> Result<Self, Self::Rejection> {
        Query::<T>::from_request_parts(partes, estado)
            .await
            .map(|Query(valor)| Consulta(valor))
            .map_err(|erro| ErroApi::sem_processar(erro.body_text()))
    }
}
