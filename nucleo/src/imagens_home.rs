use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State, rejection::JsonRejection},
    http::{StatusCode, header},
    response::IntoResponse,
    routing::{get, post},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::PgPool;

use super::comum::{Corpo, ErroApi};

const ENDERECO: &str = "/api/imagens-home";
const TAMANHO_MAXIMO: usize = 8 * 1024 * 1024;
const TAMANHO_DO_ENVIO: usize = 12 * 1024 * 1024;
const MAXIMO_CONFERIDAS: usize = 1000;
const DIAS_SEM_USO: i32 = 30;
const GRANDE_DEMAIS: &str = "A imagem passa de 8 MB.";
const TIPOS: &[(&str, &str)] = &[
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    ("image/webp", "webp"),
    ("image/gif", "gif"),
];

#[derive(Deserialize)]
struct Envio {
    dados: String,
}

#[derive(Deserialize)]
struct Conferencia {
    nomes: Vec<String>,
}

struct Foto {
    nome: String,
    tipo: &'static str,
    dados: Vec<u8>,
}

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route(ENDERECO, post(enviar))
        .route("/api/imagens-home/faltam", post(faltam))
        .route("/api/imagens-home/{nome}", get(mostrar))
        .layer(DefaultBodyLimit::max(TAMANHO_DO_ENVIO))
}

async fn enviar(
    State(pool): State<PgPool>,
    envio: Result<Json<Envio>, JsonRejection>,
) -> Result<Json<Value>, ErroApi> {
    let Json(Envio { dados }) = envio.map_err(|erro| match erro.status() {
        StatusCode::PAYLOAD_TOO_LARGE => ErroApi::ruim(GRANDE_DEMAIS),
        _ => ErroApi::sem_processar(erro.body_text()),
    })?;
    let Foto { nome, tipo, dados } = abrir(&dados).map_err(ErroApi::ruim)?;
    sqlx::query(
        "INSERT INTO imagens_home (nome, tipo, dados) VALUES ($1, $2, $3) \
         ON CONFLICT (nome) DO UPDATE SET solta_em = NULL",
    )
    .bind(&nome)
    .bind(tipo)
    .bind(dados)
    .execute(&pool)
    .await?;
    Ok(Json(json!({ "url": format!("{ENDERECO}/{nome}") })))
}

async fn faltam(
    State(pool): State<PgPool>,
    Corpo(Conferencia { nomes }): Corpo<Conferencia>,
) -> Result<Json<Vec<String>>, ErroApi> {
    if nomes.len() > MAXIMO_CONFERIDAS {
        return Err(ErroApi::ruim(
            "São imagens demais para conferir de uma vez.",
        ));
    }
    let guardadas: Vec<(String, bool)> =
        sqlx::query_as("SELECT nome, solta_em IS NOT NULL FROM imagens_home WHERE nome = ANY($1)")
            .bind(&nomes)
            .fetch_all(&pool)
            .await?;
    // Quem pergunta por uma foto ainda a usa, mesmo que os ajustes dele não tenham chegado.
    if guardadas.iter().any(|(_, solta)| *solta) {
        sqlx::query("UPDATE imagens_home SET solta_em = NULL WHERE nome = ANY($1)")
            .bind(&nomes)
            .execute(&pool)
            .await?;
    }
    let mut faltam = nomes;
    faltam.retain(|nome| !guardadas.iter().any(|(guardada, _)| guardada == nome));
    faltam.sort_unstable();
    faltam.dedup();
    Ok(Json(faltam))
}

async fn mostrar(
    State(pool): State<PgPool>,
    Path(nome): Path<String>,
) -> Result<impl IntoResponse, ErroApi> {
    let (tipo, dados): (String, Vec<u8>) =
        sqlx::query_as("SELECT tipo, dados FROM imagens_home WHERE nome = $1")
            .bind(nome)
            .fetch_optional(&pool)
            .await?
            .ok_or_else(|| ErroApi::nao_encontrado("Essa imagem não está mais guardada."))?;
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

/// Apaga as fotos que saíram dos ajustes há mais de 30 dias. Antes disso, um Desfazer ou outro
/// aparelho ainda podem precisar delas.
pub async fn apagar_sem_uso(pool: &PgPool) -> Result<(), sqlx::Error> {
    let mut transacao = pool.begin().await?;
    // Sem nenhum ajuste guardado, não dá para saber o que está em uso.
    let marcadas = sqlx::query(
        "UPDATE imagens_home i SET solta_em = CASE WHEN i.solta_em IS NULL THEN now() END \
         WHERE EXISTS (SELECT 1 FROM ajustes) \
             AND (i.solta_em IS NULL) \
                 = (NOT EXISTS (SELECT 1 FROM ajustes a WHERE strpos(a.valor, i.nome) > 0))",
    )
    .execute(&mut *transacao)
    .await?
    .rows_affected();
    let apagadas =
        sqlx::query("DELETE FROM imagens_home WHERE solta_em < now() - make_interval(days => $1)")
            .bind(DIAS_SEM_USO)
            .execute(&mut *transacao)
            .await?
            .rows_affected();
    transacao.commit().await?;
    if marcadas + apagadas > 0 {
        log::info!("fotos da Home: {marcadas} mudaram de situação e {apagadas} foram apagadas");
    }
    Ok(())
}

fn abrir(texto: &str) -> Result<Foto, &'static str> {
    let (tipo, extensao, codigo) = texto
        .strip_prefix("data:")
        .and_then(|resto| resto.split_once(";base64,"))
        .and_then(|(pedido, codigo)| {
            let (tipo, extensao) = TIPOS.iter().find(|(aceito, _)| *aceito == pedido)?;
            Some((*tipo, *extensao, codigo))
        })
        .ok_or("Só dá para enviar imagens JPG, PNG, WEBP ou GIF.")?;
    let dados = BASE64_STANDARD
        .decode(codigo)
        .ok()
        .filter(|dados| !dados.is_empty())
        .ok_or("Não consegui ler essa imagem.")?;
    if dados.len() > TAMANHO_MAXIMO {
        return Err(GRANDE_DEMAIS);
    }
    let nome = format!("{:x}.{extensao}", Sha256::digest(&dados));
    Ok(Foto { nome, tipo, dados })
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_nome_vem_do_conteudo() {
        let foto = abrir("data:image/png;base64,YWJj").ok().unwrap();
        assert_eq!(
            foto.nome,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.png"
        );
        assert_eq!(foto.tipo, "image/png");
        assert_eq!(foto.dados, b"abc");
    }

    #[test]
    fn recusa_o_que_nao_e_imagem() {
        for texto in [
            "",
            "abc",
            "https://exemplo.com/foto.png",
            "data:image/svg+xml;base64,YWJj",
            "data:text/html;base64,YWJj",
            "data:image/png;base64,",
            "data:image/png;base64,%%%",
            "data:image/png,abc",
        ] {
            assert!(abrir(texto).is_err(), "{texto}");
        }
    }

    #[test]
    fn recusa_imagem_grande_demais() {
        let codigo = BASE64_STANDARD.encode(vec![0u8; TAMANHO_MAXIMO + 1]);
        let erro = abrir(&format!("data:image/png;base64,{codigo}")).err();
        assert_eq!(erro, Some(GRANDE_DEMAIS));
    }
}
