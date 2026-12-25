use std::{collections::BTreeSet, sync::Arc};

use axum::{
    Extension, Json,
    extract::{Path, State, rejection::JsonRejection},
    http::{StatusCode, header},
    response::IntoResponse,
};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{PgConnection, PgPool};
use tokio::sync::Semaphore;

use super::super::comum::ErroApi;

const TAMANHO_MAXIMO: usize = 8 * 1024 * 1024;
const TAMANHO_DO_CODIGO: usize = 32;
const ENDERECO: &str = "/arquivos/anotacoes/";
const TIPOS: &[(&str, &str)] = &[
    ("image/jpeg", ".jpg"),
    ("image/png", ".png"),
    ("image/webp", ".webp"),
    ("image/gif", ".gif"),
];

/// Sobram conexões do pool para o resto do app enquanto as imagens chegam.
#[derive(Clone)]
pub struct Vez(Arc<Semaphore>);

impl Vez {
    pub fn nova(conexoes: u32) -> Self {
        Self(Arc::new(Semaphore::new(conexoes.div_ceil(2) as usize)))
    }
}

#[derive(Deserialize)]
pub struct Envio {
    dados: String,
}

pub async fn enviar(
    State(pool): State<PgPool>,
    envio: Result<Json<Envio>, JsonRejection>,
) -> Result<Json<Value>, ErroApi> {
    let Json(Envio { dados }) = envio.map_err(|erro| match erro.status() {
        StatusCode::PAYLOAD_TOO_LARGE => passa_do_tamanho(),
        _ => ErroApi::sem_processar(erro.body_text()),
    })?;
    let (tipo, extensao, codigo) = abrir(&dados).ok_or(ErroApi::ruim(
        "Só dá para enviar imagens JPG, PNG, WEBP ou GIF.",
    ))?;
    let imagem = BASE64_STANDARD
        .decode(codigo)
        .map_err(|_| ErroApi::ruim("Não consegui ler essa imagem."))?;
    if imagem.len() > TAMANHO_MAXIMO {
        return Err(passa_do_tamanho());
    }
    let nome = format!("{}{extensao}", uuid::Uuid::new_v4().simple());
    sqlx::query("INSERT INTO anotacoes_imagens (nome, tipo, dados) VALUES ($1, $2, $3)")
        .bind(&nome)
        .bind(tipo)
        .bind(imagem)
        .execute(&pool)
        .await?;
    Ok(Json(json!({ "url": format!("{ENDERECO}{nome}") })))
}

pub async fn mostrar(
    State(pool): State<PgPool>,
    Extension(Vez(vez)): Extension<Vez>,
    Path(nome): Path<String>,
) -> Result<impl IntoResponse, ErroApi> {
    let nao_existe = || ErroApi::nao_encontrado("Essa imagem não existe mais.");
    if tamanho_do_nome(&nome) != Some(nome.len()) {
        return Err(nao_existe());
    }
    let _vez = vez.acquire().await;
    let (tipo, dados): (String, Vec<u8>) =
        sqlx::query_as("SELECT tipo, dados FROM anotacoes_imagens WHERE nome = $1")
            .bind(nome)
            .fetch_optional(&pool)
            .await?
            .ok_or_else(nao_existe)?;
    Ok((
        [
            (header::CONTENT_TYPE, tipo),
            (
                header::CACHE_CONTROL,
                "private, max-age=31536000, immutable".to_string(),
            ),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_string()),
        ],
        dados,
    ))
}

fn abrir(dados: &str) -> Option<(&'static str, &'static str, &str)> {
    let (tipo, codigo) = dados.strip_prefix("data:")?.split_once(";base64,")?;
    let (tipo, extensao) = TIPOS.iter().find(|(aceito, _)| *aceito == tipo)?;
    (!codigo.is_empty()).then_some((*tipo, *extensao, codigo))
}

fn passa_do_tamanho() -> ErroApi {
    ErroApi::grande_demais("A imagem passa de 8 MB.")
}

fn tamanho_do_nome(texto: &str) -> Option<usize> {
    let codigo = texto.get(..TAMANHO_DO_CODIGO)?;
    if !codigo
        .bytes()
        .all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
    {
        return None;
    }
    TIPOS
        .iter()
        .find(|(_, extensao)| texto[TAMANHO_DO_CODIGO..].starts_with(extensao))
        .map(|(_, extensao)| TAMANHO_DO_CODIGO + extensao.len())
}

pub fn eh_endereco(texto: &str) -> bool {
    texto
        .strip_prefix(ENDERECO)
        .is_some_and(|nome| tamanho_do_nome(nome) == Some(nome.len()))
}

pub fn citadas<'a>(textos: impl IntoIterator<Item = Option<&'a str>>) -> BTreeSet<String> {
    textos
        .into_iter()
        .flatten()
        .flat_map(|texto| texto.split(ENDERECO).skip(1))
        .filter_map(|depois| Some(depois[..tamanho_do_nome(depois)?].to_string()))
        .collect()
}

/// Quem recorta e cola, desfaz ou tem a nota aberta em outro PC ainda pode precisar dela.
pub async fn marcar_soltas(
    conexao: &mut PgConnection,
    nomes: &BTreeSet<String>,
) -> Result<(), sqlx::Error> {
    if nomes.is_empty() {
        return Ok(());
    }
    let nomes: Vec<&str> = nomes.iter().map(String::as_str).collect();
    sqlx::query("UPDATE anotacoes_imagens SET solta_em = now() WHERE nome = ANY($1)")
        .bind(nomes)
        .execute(conexao)
        .await?;
    Ok(())
}

pub async fn apagar_vencidas(conexao: &mut PgConnection, dias: i32) -> Result<(), sqlx::Error> {
    let vencidas: Vec<String> = sqlx::query_scalar(
        "SELECT nome FROM anotacoes_imagens WHERE solta_em < now() - make_interval(days => $1)",
    )
    .bind(dias)
    .fetch_all(&mut *conexao)
    .await?;
    apagar_soltas(conexao, &vencidas.into_iter().collect()).await
}

pub async fn apagar_soltas(
    conexao: &mut PgConnection,
    nomes: &BTreeSet<String>,
) -> Result<(), sqlx::Error> {
    if nomes.is_empty() {
        return Ok(());
    }
    let nomes: Vec<&str> = nomes.iter().map(String::as_str).collect();
    sqlx::query(
        "DELETE FROM anotacoes_imagens i WHERE i.nome = ANY($1) AND NOT EXISTS (\
             SELECT 1 FROM anotacoes a \
             WHERE strpos(a.conteudo, i.nome) > 0 OR strpos(a.capa, i.nome) > 0\
         ) AND NOT EXISTS (\
             SELECT 1 FROM anotacoes_versoes v WHERE strpos(v.conteudo, i.nome) > 0\
         )",
    )
    .bind(nomes)
    .execute(conexao)
    .await?;
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    const NOME: &str = "0123456789abcdef0123456789abcdef.png";

    #[test]
    fn acha_as_imagens_citadas_no_texto() {
        let html = format!(
            r#"<img src="http://localhost:8000/arquivos/anotacoes/{NOME}"><img src="/arquivos/anotacoes/curto.png">"#
        );
        let achadas = citadas([Some(html.as_str()), None]);
        assert_eq!(achadas.into_iter().collect::<Vec<_>>(), [NOME]);
    }

    #[test]
    fn so_aceita_capa_do_proprio_app() {
        assert!(eh_endereco(&format!("/arquivos/anotacoes/{NOME}")));
        assert!(!eh_endereco(&format!("/arquivos/anotacoes/{NOME}x")));
        assert!(!eh_endereco(&format!(
            "http://outro.site/arquivos/anotacoes/{NOME}"
        )));
        assert!(!eh_endereco(
            "/arquivos/anotacoes/ação-ação-ação-ação-ação.png"
        ));
    }
}
