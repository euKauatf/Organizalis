use axum::{
    extract::{FromRequest, FromRequestParts, Json, Query, Request, rejection::JsonRejection},
    http::{StatusCode, request::Parts},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Deserializer, de::DeserializeOwned};
use serde_json::json;
use sqlx::PgConnection;

const SEM_CONEXAO: &str = "Não consegui falar com o banco de dados. Confira a internet e, se o banco fica neste computador, se o PostgreSQL está ligado.";
pub const DEMOROU: &str =
    "O banco de dados demorou demais para responder. Confira a internet e tente de novo.";
const ENTRADA_RECUSADA: &str = "O PostgreSQL recusou a entrada. Se ele acabou de ligar, espere um pouco. Se a senha mudou, troque a conexão.";
const SENHA_RECUSADA: &str =
    "O banco de dados recusou a senha guardada. Troque a conexão em Configurações > Dados.";

const SEM_PERMISSAO: &str = "O usuário do banco não tem permissão para fazer essa mudança.";
const APP_ANTIGO: &str = "Atualize o Organizalis para continuar.";
const PARADO: &str = "Este banco ficou só para consulta, porque os dados foram para outro lugar. Para usar os de agora, veja Configurações > Dados.";
const LIMITE_DE_USO: &str =
    "O limite de uso do banco na nuvem acabou. Veja no painel do serviço quando ele volta.";
const SEM_ESPACO: &str = "O espaço do banco de dados acabou, então nada foi salvo.";
const SUMIU: &str = "Algo usado aqui acabou de ser apagado. Atualize a página e tente de novo.";
const AO_MESMO_TEMPO: &str = "Outra mudança foi gravada no mesmo instante. Tente de novo.";

#[derive(Clone)]
pub struct ErroApi(StatusCode, String);

impl ErroApi {
    pub fn com(codigo: StatusCode, mensagem: &str) -> Self {
        Self(codigo, mensagem.to_string())
    }

    pub fn ruim(mensagem: &str) -> Self {
        Self(StatusCode::BAD_REQUEST, mensagem.to_string())
    }

    pub fn nao_encontrado(mensagem: &str) -> Self {
        Self(StatusCode::NOT_FOUND, mensagem.to_string())
    }

    pub fn conflito(mensagem: &str) -> Self {
        Self(StatusCode::CONFLICT, mensagem.to_string())
    }

    pub fn interno(mensagem: &str) -> Self {
        Self(StatusCode::INTERNAL_SERVER_ERROR, mensagem.to_string())
    }

    pub fn indisponivel(mensagem: &str) -> Self {
        Self(StatusCode::SERVICE_UNAVAILABLE, mensagem.to_string())
    }

    pub fn grande_demais(mensagem: &str) -> Self {
        Self(StatusCode::PAYLOAD_TOO_LARGE, mensagem.to_string())
    }

    pub fn app_antigo() -> Self {
        Self(StatusCode::UPGRADE_REQUIRED, APP_ANTIGO.to_string())
    }

    pub fn banco_parado(&self) -> bool {
        self.1 == PARADO
    }

    pub fn mensagem(self) -> String {
        self.1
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
        log::error!("erro no banco: {erro}");
        if sem_conexao(&erro) {
            return Self::indisponivel(SEM_CONEXAO);
        }
        if matches!(erro, sqlx::Error::Protocol(_)) {
            return Self::indisponivel(ENTRADA_RECUSADA);
        }
        match codigo_do_banco(&erro).as_deref() {
            Some("57014") => return Self::indisponivel(DEMOROU),
            Some("25006") => return Self::conflito(PARADO),
            Some("53000") => return Self::indisponivel(LIMITE_DE_USO),
            Some("53100") => return Self::indisponivel(SEM_ESPACO),
            Some("42501") => return Self::interno(SEM_PERMISSAO),
            Some("23503") => return Self::conflito(SUMIU),
            Some("40P01" | "40001") => return Self::conflito(AO_MESMO_TEMPO),
            Some(codigo) if codigo.starts_with("28") => return Self::indisponivel(SENHA_RECUSADA),
            _ => {}
        }
        Self::interno("Erro interno ao acessar o banco.")
    }
}

fn sem_conexao(erro: &sqlx::Error) -> bool {
    match erro {
        sqlx::Error::Io(_)
        | sqlx::Error::Tls(_)
        | sqlx::Error::PoolTimedOut
        | sqlx::Error::PoolClosed => true,
        _ => codigo_do_banco(erro).is_some_and(|codigo| {
            codigo.starts_with("08")
                || codigo.starts_with("57P")
                || matches!(codigo.as_str(), "53300" | "25P03")
        }),
    }
}

pub fn codigo_do_banco(erro: &sqlx::Error) -> Option<String> {
    erro.as_database_error()?
        .code()
        .map(|codigo| codigo.into_owned())
}

/// Segura uma trava até o fim da transação: quem usa o mesmo número espera a vez, em qualquer PC.
pub async fn esperar_a_vez(conexao: &mut PgConnection, trava: i64) -> Result<(), sqlx::Error> {
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(trava)
        .execute(conexao)
        .await?;
    Ok(())
}

// Distingue "campo não enviado" (None) de "enviado como null" (Some(None)).
pub fn duplo<'de, T, D>(entrada: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Option::<T>::deserialize(entrada).map(Some)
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
            .map_err(|erro: JsonRejection| match erro.status() {
                StatusCode::PAYLOAD_TOO_LARGE => {
                    ErroApi::grande_demais("Isso é grande demais para salvar de uma vez.")
                }
                _ => ErroApi::sem_processar(erro.body_text()),
            })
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
