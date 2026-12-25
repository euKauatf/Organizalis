mod imagens;
mod texto;
mod versoes;

use std::collections::BTreeSet;

use axum::{
    Extension, Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    routing::{get, post, put},
};
use chrono::{DateTime, NaiveDateTime, Timelike, Utc};
use serde::{Deserialize, Serialize, Serializer};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection, PgPool, QueryBuilder};

use super::{
    comum::{self, Consulta, Corpo, ErroApi, duplo},
    envio::Envio,
    hoje::{agora, em_brasilia},
};
use texto::{achar, normalizar, recortar, sem_acento, texto_do_html};
use versoes::Motivo;
pub use versoes::limpar as limpar_versoes;

const NAO_EXISTE: &str = "Essa anotação não existe mais.";
const NA_LIXEIRA: &str = "Essa anotação está na lixeira.";
const PASTA_APAGADA: &str = "Essa pasta foi apagada. Escolha outro lugar.";
const LUGAR_INVALIDO: &str = "Não dá para mover para esse lugar.";
const MUDOU_EM_OUTRO_LUGAR: &str = "Essa anotação mudou em outro lugar. Abra de novo e repita.";
const SUFIXO_DA_COPIA: &str = " (outra versão)";
const MAXIMO_DO_TITULO: usize = 255;
const DIAS_NA_LIXEIRA: i32 = 30;
const MAXIMO_RECENTES: i64 = 8;
const MAXIMO_ACHADOS: usize = 30;
const MAXIMO_DA_BUSCA: usize = 200;
const MAXIMO_NA_DISPOSICAO: usize = 1000;
const TAMANHO_DO_ENVIO: usize = 48 * 1024 * 1024;
const TRAVA_DE_MUDANCA: i64 = 7_203_001;

const COLUNAS: &str = "a.id, a.titulo, a.emoji, a.cor, a.tipo, a.parent_id, a.conteudo, \
    a.data_criacao, a.ordem, a.largura, a.altura, a.capa, a.apagado_em, a.editado_em, \
    a.fixado_em, a.enquadre_x, a.enquadre_y, a.versao";

const TOTAL_ITENS: &str = "(SELECT COUNT(*) FROM anotacoes f \
    WHERE f.parent_id = a.id AND f.apagado_em IS NULL) AS total_itens";

const VISIVEIS: &str = "WITH RECURSIVE visivel AS (\
        SELECT id, titulo::text AS titulo, ARRAY[]::text[] AS caminho \
        FROM anotacoes WHERE parent_id IS NULL AND apagado_em IS NULL \
        UNION ALL \
        SELECT a.id, a.titulo::text, v.caminho || v.titulo \
        FROM anotacoes a JOIN visivel v ON a.parent_id = v.id WHERE a.apagado_em IS NULL\
    )";

const ARVORE: &str = "WITH RECURSIVE arvore AS (\
        SELECT id FROM anotacoes WHERE id = ANY($1) \
        UNION \
        SELECT a.id FROM anotacoes a JOIN arvore t ON a.parent_id = t.id \
        WHERE a.apagado_em IS NULL\
    )";

pub fn rotas(conexoes: u32) -> Router<PgPool> {
    Router::new()
        .route("/api/anotacoes", get(listar).post(criar))
        .route("/api/anotacoes/inicio", get(inicio))
        .route("/api/anotacoes/busca", get(buscar))
        .route(
            "/api/anotacoes/lixeira",
            get(listar_lixeira).delete(esvaziar_lixeira),
        )
        .route("/api/anotacoes/imagens", post(imagens::enviar))
        .route("/api/anotacoes/disposicao", put(salvar_disposicao))
        .route(
            "/api/anotacoes/{item_id}",
            get(ler).put(atualizar).delete(apagar),
        )
        .route("/api/anotacoes/{item_id}/caminho", get(caminho))
        .route("/api/anotacoes/{item_id}/lixeira", put(mandar_para_lixeira))
        .route("/api/anotacoes/{item_id}/restaurar", put(restaurar))
        .route("/api/anotacoes/{item_id}/juntar", put(juntar_ao_fim))
        .route("/api/anotacoes/{item_id}/versoes", get(versoes::listar))
        .route(
            "/api/anotacoes/{item_id}/versoes/{versao_id}",
            get(versoes::ler),
        )
        .route("/api/arquivos", get(listar_arquivos))
        .route("/arquivos/anotacoes/{nome}", get(imagens::mostrar))
        .layer(DefaultBodyLimit::max(TAMANHO_DO_ENVIO))
        .layer(Extension(imagens::Vez::nova(conexoes)))
}

fn ser_momento<S: Serializer>(valor: &Option<DateTime<Utc>>, s: S) -> Result<S::Ok, S::Error> {
    valor
        .map(|momento| {
            em_brasilia(&momento)
                .format("%Y-%m-%dT%H:%M:%S%.6f%:z")
                .to_string()
        })
        .serialize(s)
}

fn ser_criacao<S: Serializer>(valor: &Option<NaiveDateTime>, s: S) -> Result<S::Ok, S::Error> {
    let formato = match valor {
        Some(momento) if momento.nanosecond() > 0 => "%Y-%m-%dT%H:%M:%S%.6f",
        _ => "%Y-%m-%dT%H:%M:%S",
    };
    valor
        .map(|momento| momento.format(formato).to_string())
        .serialize(s)
}

#[derive(Serialize, FromRow)]
struct Item {
    id: i32,
    titulo: String,
    emoji: Option<String>,
    cor: Option<String>,
    tipo: Option<String>,
    parent_id: Option<i32>,
    conteudo: Option<String>,
    #[serde(serialize_with = "ser_criacao")]
    data_criacao: Option<NaiveDateTime>,
    ordem: Option<i32>,
    largura: Option<i16>,
    altura: Option<i16>,
    capa: Option<String>,
    #[serde(serialize_with = "ser_momento")]
    apagado_em: Option<DateTime<Utc>>,
    #[serde(serialize_with = "ser_momento")]
    editado_em: Option<DateTime<Utc>>,
    #[serde(serialize_with = "ser_momento")]
    fixado_em: Option<DateTime<Utc>>,
    enquadre_x: Option<i16>,
    enquadre_y: Option<i16>,
    versao: i32,
}

#[derive(Serialize, FromRow)]
struct ItemContado {
    #[serde(flatten)]
    #[sqlx(flatten)]
    item: Item,
    total_itens: i64,
}

#[derive(Serialize, FromRow)]
struct ItemFixado {
    #[serde(flatten)]
    #[sqlx(flatten)]
    item: Item,
    total_itens: i64,
    caminho: Vec<String>,
}

#[derive(Serialize, FromRow)]
struct ItemComCaminho {
    #[serde(flatten)]
    #[sqlx(flatten)]
    item: Item,
    caminho: Vec<String>,
}

#[derive(Serialize, FromRow)]
struct ItemNaLixeira {
    #[serde(flatten)]
    #[sqlx(flatten)]
    item: Item,
    total_itens: i64,
    pasta: Option<String>,
    dias_restantes: i32,
}

#[derive(Serialize)]
struct Inicio {
    fixados: Vec<ItemFixado>,
    recentes: Vec<ItemComCaminho>,
}

#[derive(FromRow)]
struct ItemProcurado {
    id: i32,
    titulo: String,
    emoji: Option<String>,
    cor: Option<String>,
    tipo: Option<String>,
    parent_id: Option<i32>,
    conteudo: Option<String>,
    editado_em: Option<DateTime<Utc>>,
    fixado_em: Option<DateTime<Utc>>,
    enquadre_x: Option<i16>,
    enquadre_y: Option<i16>,
    caminho: Vec<String>,
}

#[derive(Serialize)]
struct Achado {
    id: i32,
    titulo: String,
    emoji: Option<String>,
    cor: Option<String>,
    tipo: Option<String>,
    parent_id: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    conteudo: Option<String>,
    #[serde(serialize_with = "ser_momento")]
    editado_em: Option<DateTime<Utc>>,
    #[serde(serialize_with = "ser_momento")]
    fixado_em: Option<DateTime<Utc>>,
    enquadre_x: Option<i16>,
    enquadre_y: Option<i16>,
    caminho: Vec<String>,
    trecho: String,
}

#[derive(Serialize)]
struct Achados {
    itens: Vec<Achado>,
    total: usize,
}

#[derive(Serialize, FromRow)]
struct Passo {
    id: i32,
    titulo: String,
    emoji: Option<String>,
}

#[derive(Serialize, FromRow)]
struct Arquivo {
    id: i32,
    titulo: String,
    emoji: Option<String>,
    cor: Option<String>,
    parent_id: Option<i32>,
}

#[derive(Deserialize)]
struct FiltroPasta {
    parent_id: Option<i32>,
}

#[derive(Deserialize)]
struct FiltroBusca {
    #[serde(default)]
    q: String,
}

#[derive(Deserialize, Clone, Copy, Default)]
#[serde(rename_all = "lowercase")]
enum Tipo {
    #[default]
    Pasta,
    Arquivo,
    Texto,
    Imagem,
}

impl Tipo {
    fn como_texto(self) -> &'static str {
        match self {
            Self::Pasta => "pasta",
            Self::Arquivo => "arquivo",
            Self::Texto => "texto",
            Self::Imagem => "imagem",
        }
    }
}

#[derive(Deserialize)]
struct Criar {
    titulo: String,
    emoji: String,
    cor: String,
    parent_id: Option<i32>,
    #[serde(default)]
    tipo: Tipo,
    conteudo: Option<String>,
}

#[derive(Deserialize)]
struct Atualizar {
    #[serde(default, deserialize_with = "duplo")]
    conteudo: Option<Option<String>>,
    titulo: Option<String>,
    #[serde(default, deserialize_with = "duplo")]
    emoji: Option<Option<String>>,
    #[serde(default, deserialize_with = "duplo")]
    cor: Option<Option<String>>,
    #[serde(default, deserialize_with = "duplo")]
    parent_id: Option<Option<i32>>,
    #[serde(default, deserialize_with = "duplo")]
    capa: Option<Option<String>>,
    #[serde(default, deserialize_with = "duplo")]
    enquadre_x: Option<Option<i16>>,
    #[serde(default, deserialize_with = "duplo")]
    enquadre_y: Option<Option<i16>>,
    #[serde(default, deserialize_with = "duplo")]
    fixado: Option<Option<bool>>,
    versao: Option<i32>,
    gravador: Option<String>,
    vez: Option<i32>,
    /// A página está fechando e talvez não veja a resposta.
    #[serde(default)]
    saindo: bool,
    /// O texto veio do histórico: o de agora fica guardado antes de dar lugar a ele.
    #[serde(default)]
    guardar_antes: bool,
}

#[derive(Deserialize)]
struct Juntar {
    conteudo: String,
}

#[derive(Deserialize)]
struct Posicao {
    id: i32,
    ordem: i32,
    largura: i16,
    altura: i16,
}

#[derive(Deserialize)]
struct Disposicao {
    itens: Vec<Posicao>,
}

#[derive(FromRow)]
struct Anterior {
    titulo: String,
    emoji: Option<String>,
    cor: Option<String>,
    tipo: Option<String>,
    parent_id: Option<i32>,
    conteudo: Option<String>,
    capa: Option<String>,
    largura: Option<i16>,
    altura: Option<i16>,
    enquadre_x: Option<i16>,
    enquadre_y: Option<i16>,
    versao: i32,
    gravada_por: Option<String>,
    gravada_vez: Option<i32>,
    editado_em: Option<DateTime<Utc>>,
    versao_guardada_em: Option<DateTime<Utc>>,
}

fn ate(texto: &str, maximo: usize, mensagem: &str) -> Result<(), ErroApi> {
    if texto.chars().count() > maximo {
        return Err(ErroApi::sem_processar(mensagem.to_string()));
    }
    Ok(())
}

fn validar_titulo(titulo: &str) -> Result<(), ErroApi> {
    if titulo.is_empty() {
        return Err(ErroApi::sem_processar("Dê um título.".to_string()));
    }
    ate(
        titulo,
        MAXIMO_DO_TITULO,
        "O título pode ter no máximo 255 letras.",
    )
}

fn validar_aparencia(emoji: Option<&str>, cor: Option<&str>) -> Result<(), ErroApi> {
    ate(emoji.unwrap_or_default(), 10, "Esse ícone é grande demais.")?;
    ate(cor.unwrap_or_default(), 50, "Essa cor não é válida.")
}

fn sem_fim_vazio(html: Option<&str>) -> &str {
    html.unwrap_or_default().trim_end_matches("<p></p>")
}

fn titulo_da_copia(titulo: &str) -> String {
    let base = titulo.strip_suffix(SUFIXO_DA_COPIA).unwrap_or(titulo);
    let espaco = MAXIMO_DO_TITULO - SUFIXO_DA_COPIA.chars().count();
    let curto: String = base.chars().take(espaco).collect();
    format!("{curto}{SUFIXO_DA_COPIA}")
}

/// Quem numera ou move vários itens espera a vez, para dois pedidos não travarem um ao outro.
async fn esperar_a_vez(conexao: &mut PgConnection) -> Result<(), sqlx::Error> {
    comum::esperar_a_vez(conexao, TRAVA_DE_MUDANCA).await
}

async fn esta_na_lixeira(conexao: &mut PgConnection, item_id: i32) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar(
        "WITH RECURSIVE cadeia AS (\
             SELECT id, parent_id, apagado_em FROM anotacoes WHERE id = $1 \
             UNION \
             SELECT a.id, a.parent_id, a.apagado_em \
             FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id\
         ) \
         SELECT EXISTS (SELECT 1 FROM cadeia WHERE apagado_em IS NOT NULL)",
    )
    .bind(item_id)
    .fetch_one(conexao)
    .await
}

async fn proxima_ordem(conexao: &mut PgConnection, pasta: Option<i32>) -> Result<i32, sqlx::Error> {
    sqlx::query(
        "UPDATE anotacoes a SET ordem = n.nova \
         FROM (\
             SELECT id, ROW_NUMBER() OVER (ORDER BY data_criacao, id) \
                 + (SELECT COALESCE(MAX(ordem), -1) FROM anotacoes \
                    WHERE parent_id IS NOT DISTINCT FROM $1) AS nova \
             FROM anotacoes WHERE parent_id IS NOT DISTINCT FROM $1 AND ordem IS NULL\
         ) n \
         WHERE a.id = n.id",
    )
    .bind(pasta)
    .execute(&mut *conexao)
    .await?;
    sqlx::query_scalar(
        "SELECT COALESCE(MAX(ordem), -1) + 1 FROM anotacoes \
         WHERE parent_id IS NOT DISTINCT FROM $1",
    )
    .bind(pasta)
    .fetch_one(conexao)
    .await
}

/// O que foi para a lixeira por conta própria tem o seu prazo, então é solto da pasta em vez de ir junto.
async fn apagar_de_vez(conexao: &mut PgConnection, ids: &[i32]) -> Result<(), sqlx::Error> {
    if ids.is_empty() {
        return Ok(());
    }
    sqlx::query(&format!(
        "{ARVORE} UPDATE anotacoes SET parent_id = NULL, ordem = NULL \
         WHERE apagado_em IS NOT NULL AND id <> ALL($1) \
           AND parent_id IN (SELECT id FROM arvore)"
    ))
    .bind(ids)
    .execute(&mut *conexao)
    .await?;
    let apagados: Vec<(Option<String>, Option<String>)> = sqlx::query_as(&format!(
        "{ARVORE} DELETE FROM anotacoes WHERE id IN (SELECT id FROM arvore) \
         RETURNING conteudo, capa"
    ))
    .bind(ids)
    .fetch_all(&mut *conexao)
    .await?;
    let citadas = imagens::citadas(
        apagados
            .iter()
            .flat_map(|(conteudo, capa)| [conteudo.as_deref(), capa.as_deref()]),
    );
    imagens::apagar_soltas(conexao, &citadas).await
}

async fn apagar_vencidos(conexao: &mut PgConnection) -> Result<(), sqlx::Error> {
    let banco_parado: bool =
        sqlx::query_scalar("SELECT current_setting('transaction_read_only')::bool")
            .fetch_one(&mut *conexao)
            .await?;
    if banco_parado {
        return Ok(());
    }
    let vencidos: Vec<i32> = sqlx::query_scalar(
        "SELECT id FROM anotacoes WHERE apagado_em < now() - make_interval(days => $1)",
    )
    .bind(DIAS_NA_LIXEIRA)
    .fetch_all(&mut *conexao)
    .await?;
    apagar_de_vez(conexao, &vencidos).await?;
    imagens::apagar_vencidas(conexao, DIAS_NA_LIXEIRA).await
}

async fn listar(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroPasta>,
) -> Result<Json<Vec<ItemContado>>, ErroApi> {
    let itens = sqlx::query_as(&format!(
        "SELECT {COLUNAS}, {TOTAL_ITENS} FROM anotacoes a \
         WHERE a.parent_id IS NOT DISTINCT FROM $1 AND a.apagado_em IS NULL \
         ORDER BY a.ordem ASC NULLS LAST, a.data_criacao ASC, a.id ASC"
    ))
    .bind(filtro.parent_id.filter(|id| *id != 0))
    .fetch_all(&pool)
    .await?;
    Ok(Json(itens))
}

async fn inicio(State(pool): State<PgPool>) -> Result<Json<Inicio>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    let fixados = sqlx::query_as(&format!(
        "{VISIVEIS} SELECT {COLUNAS}, v.caminho, {TOTAL_ITENS} \
         FROM anotacoes a JOIN visivel v ON v.id = a.id \
         WHERE a.fixado_em IS NOT NULL \
         ORDER BY a.fixado_em ASC, a.id ASC"
    ))
    .fetch_all(&mut *conexao)
    .await?;
    let recentes = sqlx::query_as(&format!(
        "{VISIVEIS} SELECT {COLUNAS}, v.caminho \
         FROM anotacoes a JOIN visivel v ON v.id = a.id \
         WHERE a.tipo IN ('arquivo', 'texto') AND a.fixado_em IS NULL \
         ORDER BY a.editado_em DESC NULLS LAST, a.id DESC \
         LIMIT $1"
    ))
    .bind(MAXIMO_RECENTES)
    .fetch_all(&mut *conexao)
    .await?;
    Ok(Json(Inicio { fixados, recentes }))
}

async fn buscar(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroBusca>,
) -> Result<Json<Achados>, ErroApi> {
    ate(
        &filtro.q,
        MAXIMO_DA_BUSCA,
        "A busca pode ter no máximo 200 letras.",
    )?;
    let frase = sem_acento(&normalizar(&filtro.q));
    if frase.is_empty() {
        return Ok(Json(Achados {
            itens: Vec::new(),
            total: 0,
        }));
    }
    let itens: Vec<ItemProcurado> = sqlx::query_as(&format!(
        "{VISIVEIS} SELECT a.id, a.titulo, a.emoji, a.cor, a.tipo, a.parent_id, a.conteudo, \
             a.editado_em, a.fixado_em, a.enquadre_x, a.enquadre_y, v.caminho \
         FROM anotacoes a JOIN visivel v ON v.id = a.id \
         ORDER BY a.editado_em DESC NULLS LAST, a.id DESC"
    ))
    .fetch_all(&pool)
    .await?;
    let achados = tokio::task::spawn_blocking(move || procurar(itens, &frase))
        .await
        .map_err(|erro| {
            log::error!("a busca nas anotações parou: {erro}");
            ErroApi::interno("Não consegui fazer a busca.")
        })?;
    Ok(Json(achados))
}

fn procurar(itens: Vec<ItemProcurado>, frase: &[char]) -> Achados {
    let mut achados: Vec<(u8, Achado)> = itens
        .into_iter()
        .filter_map(|item| comparar(item, frase))
        .collect();
    achados.sort_by_key(|(nota, _)| *nota);
    Achados {
        total: achados.len(),
        itens: achados
            .into_iter()
            .take(MAXIMO_ACHADOS)
            .map(|(_, achado)| achado)
            .collect(),
    }
}

fn comparar(item: ItemProcurado, frase: &[char]) -> Option<(u8, Achado)> {
    let eh_imagem = item.tipo.as_deref() == Some("imagem");
    let titulo = if item.tipo.as_deref() == Some("texto") {
        Vec::new()
    } else {
        sem_acento(&normalizar(&item.titulo))
    };
    let conteudo = if eh_imagem {
        Vec::new()
    } else {
        texto_do_html(item.conteudo.as_deref().unwrap_or_default())
    };
    let corpo = sem_acento(&conteudo);
    let termos: Vec<&[char]> = frase.split(|letra| *letra == ' ').collect();
    let no_titulo = |termo: &&[char]| achar(&titulo, termo).is_some();
    if !termos
        .iter()
        .all(|termo| no_titulo(termo) || achar(&corpo, termo).is_some())
    {
        return None;
    }
    let frase_no_corpo = achar(&corpo, frase);
    let nota = if titulo.starts_with(frase) {
        0
    } else if termos.iter().all(no_titulo) {
        1
    } else if frase_no_corpo.is_some() {
        2
    } else {
        3
    };
    let trecho = frase_no_corpo
        .or_else(|| termos.iter().find_map(|termo| achar(&corpo, termo)))
        .map(|posicao| recortar(&conteudo, posicao))
        .unwrap_or_default();
    let achado = Achado {
        id: item.id,
        titulo: item.titulo,
        emoji: item.emoji,
        cor: item.cor,
        tipo: item.tipo,
        parent_id: item.parent_id,
        conteudo: item.conteudo.filter(|_| eh_imagem),
        editado_em: item.editado_em,
        fixado_em: item.fixado_em,
        enquadre_x: item.enquadre_x,
        enquadre_y: item.enquadre_y,
        caminho: item.caminho,
        trecho,
    };
    Some((nota, achado))
}

async fn listar_lixeira(State(pool): State<PgPool>) -> Result<Json<Vec<ItemNaLixeira>>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    apagar_vencidos(&mut transacao).await?;
    let itens = sqlx::query_as(&format!(
        "SELECT {COLUNAS}, {TOTAL_ITENS}, p.titulo AS pasta, \
             GREATEST(1, CEIL($1 - EXTRACT(EPOCH FROM now() - a.apagado_em) / 86400))::int \
                 AS dias_restantes \
         FROM anotacoes a LEFT JOIN anotacoes p ON p.id = a.parent_id \
         WHERE a.apagado_em IS NOT NULL \
         ORDER BY a.apagado_em DESC, a.id DESC"
    ))
    .bind(DIAS_NA_LIXEIRA)
    .fetch_all(&mut *transacao)
    .await?;
    transacao.commit().await?;
    Ok(Json(itens))
}

async fn esvaziar_lixeira(State(pool): State<PgPool>) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    let ids: Vec<i32> = sqlx::query_scalar("SELECT id FROM anotacoes WHERE apagado_em IS NOT NULL")
        .fetch_all(&mut *transacao)
        .await?;
    apagar_de_vez(&mut transacao, &ids).await?;
    transacao.commit().await?;
    Ok(Json(json!({ "mensagem": "Lixeira vazia!" })))
}

async fn mandar_para_lixeira(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    let achou =
        sqlx::query("UPDATE anotacoes SET apagado_em = COALESCE(apagado_em, now()) WHERE id = $1")
            .bind(item_id)
            .execute(&mut *transacao)
            .await?
            .rows_affected()
            > 0;
    apagar_vencidos(&mut transacao).await?;
    transacao.commit().await?;
    if !achou {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE));
    }
    Ok(Json(json!({ "mensagem": "Item na lixeira!" })))
}

async fn restaurar(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    let mut pasta: Option<i32> = sqlx::query_scalar(
        "UPDATE anotacoes SET apagado_em = NULL WHERE id = $1 RETURNING parent_id",
    )
    .bind(item_id)
    .fetch_optional(&mut *transacao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;
    if let Some(id) = pasta
        && esta_na_lixeira(&mut transacao, id).await?
    {
        pasta = None;
        let ordem = proxima_ordem(&mut transacao, None).await?;
        sqlx::query("UPDATE anotacoes SET parent_id = NULL, ordem = $1 WHERE id = $2")
            .bind(ordem)
            .bind(item_id)
            .execute(&mut *transacao)
            .await?;
    }
    transacao.commit().await?;
    Ok(Json(
        json!({ "mensagem": "Item restaurado!", "parent_id": pasta }),
    ))
}

async fn ler(State(pool): State<PgPool>, Path(item_id): Path<i32>) -> Result<Json<Item>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    let item: Item = sqlx::query_as(&format!(
        "SELECT {COLUNAS} FROM anotacoes a WHERE a.id = $1"
    ))
    .bind(item_id)
    .fetch_optional(&mut *conexao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;
    if esta_na_lixeira(&mut conexao, item_id).await? {
        return Err(ErroApi::nao_encontrado(NA_LIXEIRA));
    }
    Ok(Json(item))
}

async fn conferir_se_existe(conexao: &mut PgConnection, item_id: i32) -> Result<(), ErroApi> {
    let existe: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM anotacoes WHERE id = $1)")
        .bind(item_id)
        .fetch_one(&mut *conexao)
        .await?;
    if !existe {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE));
    }
    if esta_na_lixeira(conexao, item_id).await? {
        return Err(ErroApi::nao_encontrado(NA_LIXEIRA));
    }
    Ok(())
}

async fn caminho(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
) -> Result<Json<Vec<Passo>>, ErroApi> {
    let passos = sqlx::query_as(
        "WITH RECURSIVE cadeia AS (\
             SELECT id, titulo, emoji, parent_id, 0 AS nivel FROM anotacoes WHERE id = $1 \
             UNION ALL \
             SELECT a.id, a.titulo, a.emoji, a.parent_id, c.nivel + 1 \
             FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id\
         ) \
         SELECT id, titulo, emoji FROM cadeia ORDER BY nivel DESC",
    )
    .bind(item_id)
    .fetch_all(&pool)
    .await?;
    Ok(Json(passos))
}

async fn criar(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(novo): Corpo<Criar>,
) -> Result<Json<Value>, ErroApi> {
    validar_titulo(&novo.titulo)?;
    validar_aparencia(Some(&novo.emoji), Some(&novo.cor))?;
    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    if let Some(pasta) = novo.parent_id
        && !pode_receber(&mut transacao, pasta).await?
    {
        return Err(ErroApi::ruim(PASTA_APAGADA));
    }
    let (id, versao): (i32, i32) = sqlx::query_as(
        "INSERT INTO anotacoes (titulo, emoji, cor, parent_id, tipo, conteudo, data_criacao) \
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, versao",
    )
    .bind(&novo.titulo)
    .bind(&novo.emoji)
    .bind(&novo.cor)
    .bind(novo.parent_id)
    .bind(novo.tipo.como_texto())
    .bind(novo.conteudo.unwrap_or_default())
    .bind(agora())
    .fetch_one(&mut *transacao)
    .await?;
    let resposta = json!({
        "mensagem": "Item criado com sucesso!",
        "id": id,
        "versao": versao,
    });
    envio.concluir(transacao, resposta).await
}

async fn pode_receber(conexao: &mut PgConnection, pasta: i32) -> Result<bool, sqlx::Error> {
    let eh_pasta: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM anotacoes WHERE id = $1 AND tipo = 'pasta')",
    )
    .bind(pasta)
    .fetch_one(&mut *conexao)
    .await?;
    Ok(eh_pasta && !esta_na_lixeira(conexao, pasta).await?)
}

async fn fica_dentro(
    conexao: &mut PgConnection,
    pasta: i32,
    item_id: i32,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar(
        "WITH RECURSIVE cadeia AS (\
             SELECT id, parent_id FROM anotacoes WHERE id = $1 \
             UNION \
             SELECT a.id, a.parent_id FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id\
         ) \
         SELECT EXISTS (SELECT 1 FROM cadeia WHERE id = $2)",
    )
    .bind(pasta)
    .bind(item_id)
    .fetch_one(conexao)
    .await
}

async fn salvar_disposicao(
    State(pool): State<PgPool>,
    Corpo(dados): Corpo<Disposicao>,
) -> Result<Json<Value>, ErroApi> {
    let valida = dados.itens.len() <= MAXIMO_NA_DISPOSICAO
        && dados
            .itens
            .iter()
            .all(|p| p.ordem >= 0 && (3..=12).contains(&p.largura) && (1..=18).contains(&p.altura));
    if !valida {
        return Err(ErroApi::sem_processar(
            "Essa disposição não é válida.".to_string(),
        ));
    }
    let ids: Vec<i32> = dados.itens.iter().map(|p| p.id).collect();
    let ordens: Vec<i32> = dados.itens.iter().map(|p| p.ordem).collect();
    let larguras: Vec<i16> = dados.itens.iter().map(|p| p.largura).collect();
    let alturas: Vec<i16> = dados.itens.iter().map(|p| p.altura).collect();
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    sqlx::query(
        "UPDATE anotacoes a SET ordem = p.ordem, largura = p.largura, altura = p.altura \
         FROM UNNEST($1::int[], $2::int[], $3::smallint[], $4::smallint[]) \
             AS p(id, ordem, largura, altura) \
         WHERE a.id = p.id",
    )
    .bind(ids)
    .bind(ordens)
    .bind(larguras)
    .bind(alturas)
    .execute(&mut *transacao)
    .await?;
    transacao.commit().await?;
    Ok(Json(json!({ "mensagem": "Disposição salva!" })))
}

impl Atualizar {
    fn vazia(&self) -> bool {
        self.conteudo.is_none()
            && self.titulo.is_none()
            && self.emoji.is_none()
            && self.cor.is_none()
            && self.parent_id.is_none()
            && self.capa.is_none()
            && self.enquadre_x.is_none()
            && self.enquadre_y.is_none()
            && self.fixado.is_none()
    }

    fn validar(&mut self) -> Result<(), ErroApi> {
        if let Some(titulo) = &self.titulo {
            validar_titulo(titulo)?;
        }
        validar_aparencia(
            self.emoji.as_ref().and_then(|v| v.as_deref()),
            self.cor.as_ref().and_then(|v| v.as_deref()),
        )?;
        if let Some(capa) = &mut self.capa {
            *capa = capa.take().filter(|endereco| !endereco.is_empty());
            if capa
                .as_deref()
                .is_some_and(|endereco| !imagens::eh_endereco(endereco))
            {
                return Err(ErroApi::sem_processar(
                    "A capa precisa ser uma imagem enviada pelo próprio app.".to_string(),
                ));
            }
        }
        let fora =
            |valor: Option<Option<i16>>| valor.flatten().is_some_and(|v| !(0..=100).contains(&v));
        if fora(self.enquadre_x) || fora(self.enquadre_y) {
            return Err(ErroApi::sem_processar(
                "Esse enquadramento não é válido.".to_string(),
            ));
        }
        if let Some(gravador) = &self.gravador {
            ate(gravador, 36, "Essa gravação não é válida.")?;
        }
        Ok(())
    }
}

async fn atualizar(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
    Corpo(mut dados): Corpo<Atualizar>,
) -> Result<Json<Value>, ErroApi> {
    if dados.vazia() {
        return Ok(Json(json!({ "mensagem": "Nada para atualizar." })));
    }
    dados.validar()?;
    let mut transacao = pool.begin().await?;
    if dados.parent_id.is_some() || dados.gravador.is_some() {
        esperar_a_vez(&mut transacao).await?;
    }
    let anterior: Anterior = sqlx::query_as(
        "SELECT titulo, emoji, cor, tipo, parent_id, conteudo, capa, largura, altura, \
             enquadre_x, enquadre_y, versao, gravada_por, gravada_vez, \
             editado_em, versao_guardada_em \
         FROM anotacoes WHERE id = $1 FOR UPDATE",
    )
    .bind(item_id)
    .fetch_optional(&mut *transacao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;

    let mudou_texto = dados.conteudo.as_ref().is_some_and(|conteudo| {
        sem_fim_vazio(conteudo.as_deref()) != sem_fim_vazio(anterior.conteudo.as_deref())
    });
    let mesmo_gravador = dados.gravador.is_some() && dados.gravador == anterior.gravada_por;
    let veio_texto = dados.conteudo.is_some();
    let ja_salvo = |versao: Option<i32>, mudou_depois: bool| {
        Ok(Json(json!({
            "mensagem": "Já tem um texto mais novo salvo.",
            "id": item_id,
            "versao": versao,
            "copia": false,
            "mudou_depois": mudou_depois,
        })))
    };
    if veio_texto && mesmo_gravador && dados.vez.is_some() && dados.vez <= anterior.gravada_vez {
        return ja_salvo(Some(anterior.versao), false);
    }
    let mudou_em_outro_lugar =
        !mesmo_gravador && dados.versao.is_some_and(|versao| versao != anterior.versao);
    if mudou_texto && mudou_em_outro_lugar {
        let Some(gravador) = &dados.gravador else {
            return Err(ErroApi::conflito(MUDOU_EM_OUTRO_LUGAR));
        };
        if ja_saiu(&mut transacao, gravador, dados.vez).await?
            && !tem_copia(&mut transacao, item_id, gravador).await?
        {
            // A versão atual é de outro editor, e este ainda não leu o texto dela.
            return ja_salvo(dados.versao, true);
        }
        let conteudo = dados.conteudo.flatten().unwrap_or_default();
        let titulo = dados.titulo.as_deref();
        let assinatura = (gravador.as_str(), dados.vez);
        let copia = guardar_copia(
            &mut transacao,
            item_id,
            &anterior,
            titulo,
            &conteudo,
            assinatura,
        )
        .await?;
        if dados.saindo {
            anotar_saida(&mut transacao, &dados.gravador, dados.vez).await?;
        }
        transacao.commit().await?;
        return Ok(Json(copia));
    }

    if let Some(Some(destino)) = dados.parent_id
        && (!pode_receber(&mut transacao, destino).await?
            || fica_dentro(&mut transacao, destino, item_id).await?)
    {
        return Err(ErroApi::ruim(LUGAR_INVALIDO));
    }
    let nova_ordem = match dados.parent_id {
        Some(destino) => Some(proxima_ordem(&mut transacao, destino).await?),
        None => None,
    };
    let mudou_capa = dados
        .capa
        .as_ref()
        .is_some_and(|capa| *capa != anterior.capa);
    if mudou_capa {
        dados.enquadre_x.get_or_insert(None);
        dados.enquadre_y.get_or_insert(None);
    }
    let mudou_titulo = dados
        .titulo
        .as_ref()
        .is_some_and(|titulo| *titulo != anterior.titulo);

    let guardar = match (&dados.conteudo, sem_fim_vazio(anterior.conteudo.as_deref())) {
        (Some(_), antes) if mudou_texto && dados.guardar_antes && !antes.is_empty() => {
            Some(Motivo::Volta)
        }
        (Some(conteudo), antes) if mudou_texto && anterior.tipo.as_deref() != Some("imagem") => {
            versoes::motivo(
                antes,
                sem_fim_vazio(conteudo.as_deref()),
                mesmo_gravador,
                anterior.versao_guardada_em,
            )
        }
        _ => None,
    };

    let mut sql = QueryBuilder::new("UPDATE anotacoes SET ");
    let mut campos = sql.separated(", ");
    if let Some(conteudo) = &dados.conteudo {
        campos.push("conteudo = ").push_bind_unseparated(conteudo);
    }
    if let Some(titulo) = &dados.titulo {
        campos.push("titulo = ").push_bind_unseparated(titulo);
    }
    if let Some(emoji) = &dados.emoji {
        campos.push("emoji = ").push_bind_unseparated(emoji);
    }
    if let Some(cor) = &dados.cor {
        campos.push("cor = ").push_bind_unseparated(cor);
    }
    if let Some(destino) = dados.parent_id {
        campos.push("parent_id = ").push_bind_unseparated(destino);
        campos.push("ordem = ").push_bind_unseparated(nova_ordem);
    }
    if let Some(capa) = &dados.capa {
        campos.push("capa = ").push_bind_unseparated(capa);
    }
    if let Some(x) = dados.enquadre_x {
        campos.push("enquadre_x = ").push_bind_unseparated(x);
    }
    if let Some(y) = dados.enquadre_y {
        campos.push("enquadre_y = ").push_bind_unseparated(y);
    }
    if let Some(fixado) = dados.fixado {
        campos.push(if fixado == Some(true) {
            "fixado_em = now()"
        } else {
            "fixado_em = NULL"
        });
    }
    if mudou_texto || mudou_titulo {
        campos.push("editado_em = now()");
    }
    if mudou_texto {
        campos.push("versao = versao + 1");
    }
    if guardar.is_some() {
        campos.push("versao_guardada_em = now()");
    }
    let assina = veio_texto && dados.gravador.is_some() && !mudou_em_outro_lugar;
    if mudou_texto || assina {
        campos
            .push("gravada_por = ")
            .push_bind_unseparated(&dados.gravador);
        campos
            .push("gravada_vez = ")
            .push_bind_unseparated(dados.vez);
    }
    let versao: i32 = sql
        .push(" WHERE id = ")
        .push_bind(item_id)
        .push(" RETURNING versao")
        .build_query_scalar()
        .fetch_one(&mut *transacao)
        .await?;

    if let (Some(motivo), Some(antes)) = (guardar, &anterior.conteudo) {
        versoes::guardar(&mut transacao, item_id, antes, anterior.editado_em, motivo).await?;
    }
    if dados.capa.is_some() || dados.conteudo.is_some() {
        let antes = imagens::citadas([anterior.conteudo.as_deref(), anterior.capa.as_deref()]);
        let depois = imagens::citadas([
            dados.conteudo.as_ref().and_then(|v| v.as_deref()),
            dados.capa.as_ref().and_then(|v| v.as_deref()),
        ]);
        let tiradas: BTreeSet<String> = antes.difference(&depois).cloned().collect();
        imagens::marcar_soltas(&mut transacao, &tiradas).await?;
    }
    let na_lixeira = mudou_texto && esta_na_lixeira(&mut transacao, item_id).await?;
    if dados.saindo && veio_texto {
        anotar_saida(&mut transacao, &dados.gravador, dados.vez).await?;
    }
    if (mudou_texto || assina) && !mesmo_gravador {
        anotar_saida(&mut transacao, &anterior.gravada_por, anterior.gravada_vez).await?;
    }
    transacao.commit().await?;
    Ok(Json(json!({
        "mensagem": "Anotação salva!",
        "id": item_id,
        "versao": versao,
        "copia": false,
        "na_lixeira": na_lixeira,
    })))
}

/// A nota mudou em outro lugar: quem chegou depois escreve numa cópia ao lado, e continua nela.
async fn ja_saiu(
    conexao: &mut PgConnection,
    gravador: &str,
    vez: Option<i32>,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM anotacoes_saidas WHERE gravador = $1 AND vez >= $2)",
    )
    .bind(gravador)
    .bind(vez)
    .fetch_one(conexao)
    .await
}

async fn tem_copia(
    conexao: &mut PgConnection,
    item_id: i32,
    gravador: &str,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM anotacoes \
         WHERE copia_de = $1 AND gravada_por = $2 AND apagado_em IS NULL)",
    )
    .bind(item_id)
    .bind(gravador)
    .fetch_one(conexao)
    .await
}

/// Quem fechou a página ou perdeu a nota para outro editor pode não ter visto a resposta e repetir.
async fn anotar_saida(
    conexao: &mut PgConnection,
    gravador: &Option<String>,
    vez: Option<i32>,
) -> Result<(), sqlx::Error> {
    let (Some(gravador), Some(vez)) = (gravador, vez) else {
        return Ok(());
    };
    sqlx::query(
        "INSERT INTO anotacoes_saidas (gravador, vez) VALUES ($1, $2) \
         ON CONFLICT (gravador) DO UPDATE \
             SET vez = GREATEST(anotacoes_saidas.vez, excluded.vez), quando = now()",
    )
    .bind(gravador)
    .bind(vez)
    .execute(conexao)
    .await?;
    Ok(())
}

async fn guardar_copia(
    conexao: &mut PgConnection,
    item_id: i32,
    original: &Anterior,
    titulo: Option<&str>,
    conteudo: &str,
    (gravador, vez): (&str, Option<i32>),
) -> Result<Value, sqlx::Error> {
    let ja_criada: Option<(i32, Option<i32>)> = sqlx::query_as(
        "SELECT id, gravada_vez FROM anotacoes \
         WHERE copia_de = $1 AND gravada_por = $2 AND apagado_em IS NULL \
         ORDER BY id LIMIT 1 FOR UPDATE",
    )
    .bind(item_id)
    .bind(gravador)
    .fetch_optional(&mut *conexao)
    .await?;
    let (id, versao, titulo): (i32, i32, String) = match ja_criada {
        Some((copia, gravada_vez)) => {
            let atrasado = vez.is_some() && vez <= gravada_vez;
            sqlx::query_as(
                "UPDATE anotacoes SET \
                     conteudo = CASE WHEN $1 THEN conteudo ELSE $2 END, \
                     gravada_vez = CASE WHEN $1 THEN gravada_vez ELSE $3 END, \
                     editado_em = CASE WHEN $1 THEN editado_em ELSE now() END, \
                     versao = CASE WHEN $1 THEN versao ELSE versao + 1 END \
                 WHERE id = $4 RETURNING id, versao, titulo",
            )
            .bind(atrasado)
            .bind(conteudo)
            .bind(vez)
            .bind(copia)
            .fetch_one(conexao)
            .await?
        }
        None => {
            let da_pasta = original.tipo.as_deref() == Some("pasta");
            let (lugar, tipo, emoji) = if da_pasta {
                (Some(item_id), Some("texto"), Some("🗒️"))
            } else {
                (
                    original.parent_id,
                    original.tipo.as_deref(),
                    original.emoji.as_deref(),
                )
            };
            let lugar = match lugar {
                Some(pasta) if esta_na_lixeira(conexao, pasta).await? => None,
                lugar => lugar,
            };
            sqlx::query_as(
                "INSERT INTO anotacoes (titulo, emoji, cor, parent_id, tipo, conteudo, \
                     data_criacao, largura, altura, capa, enquadre_x, enquadre_y, \
                     gravada_por, gravada_vez, copia_de) \
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) \
                 RETURNING id, versao, titulo",
            )
            .bind(titulo_da_copia(titulo.unwrap_or(&original.titulo)))
            .bind(emoji)
            .bind(&original.cor)
            .bind(lugar)
            .bind(tipo)
            .bind(conteudo)
            .bind(agora())
            .bind(original.largura.filter(|_| !da_pasta))
            .bind(original.altura.filter(|_| !da_pasta))
            .bind(original.capa.as_ref().filter(|_| !da_pasta))
            .bind(original.enquadre_x.filter(|_| !da_pasta))
            .bind(original.enquadre_y.filter(|_| !da_pasta))
            .bind(gravador)
            .bind(vez)
            .bind(item_id)
            .fetch_one(conexao)
            .await?
        }
    };
    Ok(json!({
        "mensagem": "Essa nota mudou em outro lugar. O seu texto ficou numa cópia.",
        "id": id,
        "versao": versao,
        "copia": true,
        "titulo": titulo,
    }))
}

async fn juntar_ao_fim(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
    envio: Envio,
    Corpo(dados): Corpo<Juntar>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    if esta_na_lixeira(&mut transacao, item_id).await? {
        return Err(ErroApi::nao_encontrado(NA_LIXEIRA));
    }
    let (gravada_por, gravada_vez): (Option<String>, Option<i32>) =
        sqlx::query_as("SELECT gravada_por, gravada_vez FROM anotacoes WHERE id = $1 FOR UPDATE")
            .bind(item_id)
            .fetch_optional(&mut *transacao)
            .await?
            .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;
    anotar_saida(&mut transacao, &gravada_por, gravada_vez).await?;
    let versao: i32 = sqlx::query_scalar(
        "UPDATE anotacoes SET conteudo = COALESCE(conteudo, '') || $1, editado_em = now(), \
             versao = versao + 1, gravada_por = NULL, \
             gravada_vez = NULL \
         WHERE id = $2 AND tipo = 'arquivo' RETURNING versao",
    )
    .bind(&dados.conteudo)
    .bind(item_id)
    .fetch_optional(&mut *transacao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))?;
    let resposta = json!({ "mensagem": "Anotação salva!", "id": item_id, "versao": versao });
    envio.concluir(transacao, resposta).await
}

async fn apagar(
    State(pool): State<PgPool>,
    Path(item_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao).await?;
    apagar_de_vez(&mut transacao, &[item_id]).await?;
    transacao.commit().await?;
    Ok(Json(json!({ "mensagem": "Item apagado com sucesso!" })))
}

async fn listar_arquivos(State(pool): State<PgPool>) -> Result<Json<Vec<Arquivo>>, ErroApi> {
    let arquivos = sqlx::query_as(
        "WITH RECURSIVE na_lixeira AS (\
             SELECT id FROM anotacoes WHERE apagado_em IS NOT NULL \
             UNION \
             SELECT a.id FROM anotacoes a JOIN na_lixeira l ON a.parent_id = l.id\
         ) \
         SELECT id, titulo, emoji, cor, parent_id FROM anotacoes \
         WHERE tipo = 'arquivo' AND id NOT IN (SELECT id FROM na_lixeira) \
         ORDER BY titulo COLLATE \"pt-BR-x-icu\" ASC",
    )
    .fetch_all(&pool)
    .await?;
    Ok(Json(arquivos))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn paragrafo_vazio_no_fim_nao_conta() {
        assert_eq!(sem_fim_vazio(Some("<p>a</p><p></p><p></p>")), "<p>a</p>");
        assert_eq!(sem_fim_vazio(None), "");
    }

    #[test]
    fn titulo_da_copia_cabe_no_banco() {
        assert_eq!(titulo_da_copia("Ideias"), "Ideias (outra versão)");
        assert_eq!(
            titulo_da_copia("Ideias (outra versão)"),
            "Ideias (outra versão)"
        );
        assert_eq!(titulo_da_copia(&"á".repeat(255)).chars().count(), 255);
    }
}
