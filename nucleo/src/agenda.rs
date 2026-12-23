use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, put},
};
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection, PgPool};

use super::{
    comum::{Consulta, Corpo, ErroApi, duplo},
    envio::Envio,
};

const NAO_EXISTE_TAREFA: &str = "Esse compromisso não existe mais.";
const NAO_EXISTE_CATEGORIA: &str = "Essa categoria não existe mais.";

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route("/api/agenda", get(listar_tarefas).post(criar_tarefa))
        .route(
            "/api/agenda/{tarefa_id}",
            put(atualizar_tarefa).delete(deletar_tarefa),
        )
        .route(
            "/api/agenda/categorias",
            get(listar_categorias).post(criar_categoria),
        )
        .route(
            "/api/agenda/categorias/{categoria_id}",
            put(atualizar_categoria).delete(deletar_categoria),
        )
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Recorrencia {
    Diaria,
    Semanal,
    Mensal,
    Anual,
}

impl Recorrencia {
    fn como_texto(self) -> &'static str {
        match self {
            Self::Diaria => "diaria",
            Self::Semanal => "semanal",
            Self::Mensal => "mensal",
            Self::Anual => "anual",
        }
    }
}

#[derive(Deserialize, Clone, Copy, Default)]
#[serde(rename_all = "lowercase")]
enum Cor {
    #[default]
    Azul,
    Verde,
    Roxo,
    Rosa,
    Laranja,
    Amarelo,
    Vermelho,
    Cinza,
}

impl Cor {
    fn como_texto(self) -> &'static str {
        match self {
            Self::Azul => "azul",
            Self::Verde => "verde",
            Self::Roxo => "roxo",
            Self::Rosa => "rosa",
            Self::Laranja => "laranja",
            Self::Amarelo => "amarelo",
            Self::Vermelho => "vermelho",
            Self::Cinza => "cinza",
        }
    }
}

#[derive(Clone, Copy)]
struct Hora(NaiveTime);

impl<'de> Deserialize<'de> for Hora {
    fn deserialize<D: Deserializer<'de>>(entrada: D) -> Result<Self, D::Error> {
        let texto = String::deserialize(entrada)?;
        ["%H:%M:%S%.f", "%H:%M:%S", "%H:%M"]
            .iter()
            .find_map(|formato| NaiveTime::parse_from_str(&texto, formato).ok())
            .map(Hora)
            .ok_or_else(|| serde::de::Error::custom("horário inválido"))
    }
}

fn escolher_opcional<T>(enviado: Option<Option<T>>, atual: Option<T>) -> Option<T> {
    match enviado {
        Some(valor) => valor,
        None => atual,
    }
}

// O FastAPI escreve a hora como "14:00:00" e, quando há microssegundos, com seis dígitos.
fn ser_fracao(base: String, micros: u32) -> String {
    if micros == 0 {
        base
    } else {
        format!("{base}.{micros:06}")
    }
}

fn ser_hora<S: Serializer>(valor: &Option<NaiveTime>, s: S) -> Result<S::Ok, S::Error> {
    match valor {
        None => s.serialize_none(),
        Some(hora) => s.serialize_str(&ser_fracao(
            hora.format("%H:%M:%S").to_string(),
            hora.nanosecond() / 1000,
        )),
    }
}

fn ser_datahora<S: Serializer>(valor: &Option<NaiveDateTime>, s: S) -> Result<S::Ok, S::Error> {
    match valor {
        None => s.serialize_none(),
        Some(momento) => s.serialize_str(&ser_fracao(
            momento.format("%Y-%m-%dT%H:%M:%S").to_string(),
            momento.nanosecond() / 1000,
        )),
    }
}

#[derive(Serialize, FromRow)]
struct Tarefa {
    id: i32,
    titulo: String,
    descricao: Option<String>,
    data_tarefa: NaiveDate,
    concluida: Option<bool>,
    #[serde(serialize_with = "ser_datahora")]
    criado_em: Option<NaiveDateTime>,
    #[serde(serialize_with = "ser_hora")]
    hora_inicio: Option<NaiveTime>,
    #[serde(serialize_with = "ser_hora")]
    hora_fim: Option<NaiveTime>,
    recorrencia: Option<String>,
    recorrencia_gerada: bool,
    categoria_id: Option<i32>,
}

#[derive(Serialize, FromRow)]
struct Categoria {
    id: i32,
    nome: String,
    cor: String,
}

#[derive(Deserialize)]
struct TarefaCriar {
    titulo: String,
    #[serde(default)]
    descricao: String,
    data_tarefa: NaiveDate,
    hora_inicio: Option<Hora>,
    hora_fim: Option<Hora>,
    recorrencia: Option<Recorrencia>,
    categoria_id: Option<i32>,
}

#[derive(Deserialize)]
struct TarefaAtualizar {
    #[serde(default, deserialize_with = "duplo")]
    concluida: Option<Option<bool>>,
    #[serde(default, deserialize_with = "duplo")]
    titulo: Option<Option<String>>,
    #[serde(default, deserialize_with = "duplo")]
    descricao: Option<Option<String>>,
    #[serde(default, deserialize_with = "duplo")]
    data_tarefa: Option<Option<NaiveDate>>,
    #[serde(default, deserialize_with = "duplo")]
    hora_inicio: Option<Option<Hora>>,
    #[serde(default, deserialize_with = "duplo")]
    hora_fim: Option<Option<Hora>>,
    #[serde(default, deserialize_with = "duplo")]
    recorrencia: Option<Option<Recorrencia>>,
    #[serde(default, deserialize_with = "duplo")]
    categoria_id: Option<Option<i32>>,
}

#[derive(Deserialize)]
struct CategoriaCriar {
    nome: String,
    #[serde(default)]
    cor: Cor,
}

#[derive(Deserialize)]
struct CategoriaAtualizar {
    nome: Option<String>,
    cor: Option<Cor>,
}

#[derive(Deserialize)]
struct FiltroMes {
    ano: Option<i32>,
    mes: Option<i32>,
}

fn validar_horario(inicio: Option<NaiveTime>, fim: Option<NaiveTime>) -> Result<(), ErroApi> {
    match (inicio, fim) {
        (None, Some(_)) => Err(ErroApi::ruim(
            "Informe o horário de início antes do término.",
        )),
        (Some(inicio), Some(fim)) if fim <= inicio => {
            Err(ErroApi::ruim("O término precisa ser depois do início."))
        }
        _ => Ok(()),
    }
}

async fn validar_categoria(conexao: &mut PgConnection, id: i32) -> Result<(), ErroApi> {
    let existe = sqlx::query("SELECT 1 FROM agenda_categorias WHERE id = $1")
        .bind(id)
        .fetch_optional(conexao)
        .await?;
    if existe.is_none() {
        return Err(ErroApi::ruim("Essa categoria não existe mais."));
    }
    Ok(())
}

fn ultimo_dia_do_mes(ano: i32, mes: u32) -> u32 {
    let (ano_seguinte, mes_seguinte) = if mes == 12 {
        (ano + 1, 1)
    } else {
        (ano, mes + 1)
    };
    NaiveDate::from_ymd_opt(ano_seguinte, mes_seguinte, 1)
        .and_then(|primeiro| primeiro.pred_opt())
        .map(|ultimo| ultimo.day())
        .unwrap_or(28)
}

fn proxima_data(data: NaiveDate, recorrencia: &str) -> NaiveDate {
    match recorrencia {
        "diaria" => data + Duration::days(1),
        "semanal" => data + Duration::weeks(1),
        _ => {
            let (ano, mes) = match recorrencia {
                "mensal" if data.month() == 12 => (data.year() + 1, 1),
                "mensal" => (data.year(), data.month() + 1),
                _ => (data.year() + 1, data.month()),
            };
            let dia = data.day().min(ultimo_dia_do_mes(ano, mes));
            NaiveDate::from_ymd_opt(ano, mes, dia).unwrap_or(data)
        }
    }
}

fn nome_categoria(nome: &str) -> Result<String, ErroApi> {
    let nome = nome.trim();
    if nome.is_empty() {
        return Err(ErroApi::ruim("Dê um nome para a categoria."));
    }
    if nome.chars().count() > 40 {
        return Err(ErroApi::ruim(
            "O nome da categoria pode ter no máximo 40 letras.",
        ));
    }
    Ok(nome.to_string())
}

async fn listar_tarefas(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<Vec<Tarefa>>, ErroApi> {
    const ORDEM: &str = "ORDER BY data_tarefa ASC, hora_inicio ASC NULLS FIRST, id ASC";
    let tarefas = match (filtro.ano, filtro.mes) {
        (Some(ano), Some(mes)) if ano != 0 && mes != 0 => {
            let sql = format!(
                "SELECT * FROM agenda_tarefas WHERE TO_CHAR(data_tarefa, 'YYYY-MM') = $1 {ORDEM}"
            );
            sqlx::query_as::<_, Tarefa>(&sql)
                .bind(format!("{ano}-{mes:02}"))
                .fetch_all(&pool)
                .await?
        }
        _ => {
            let sql = format!("SELECT * FROM agenda_tarefas {ORDEM}");
            sqlx::query_as::<_, Tarefa>(&sql).fetch_all(&pool).await?
        }
    };
    Ok(Json(tarefas))
}

async fn criar_tarefa(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(tarefa): Corpo<TarefaCriar>,
) -> Result<Json<Value>, ErroApi> {
    let titulo = tarefa.titulo.trim().to_string();
    if titulo.is_empty() {
        return Err(ErroApi::ruim("Dê um título para o compromisso."));
    }
    let inicio = tarefa.hora_inicio.map(|h| h.0);
    let fim = tarefa.hora_fim.map(|h| h.0);
    validar_horario(inicio, fim)?;

    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    if let Some(id_categoria) = tarefa.categoria_id {
        validar_categoria(&mut transacao, id_categoria).await?;
    }
    let id: i32 = sqlx::query_scalar(
        "INSERT INTO agenda_tarefas \
         (titulo, descricao, data_tarefa, hora_inicio, hora_fim, recorrencia, categoria_id) \
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    )
    .bind(titulo.as_str())
    .bind(tarefa.descricao.as_str())
    .bind(tarefa.data_tarefa)
    .bind(inicio)
    .bind(fim)
    .bind(tarefa.recorrencia.map(|r| r.como_texto()))
    .bind(tarefa.categoria_id)
    .fetch_one(&mut *transacao)
    .await?;
    let resposta = json!({"mensagem": "Tarefa adicionada à agenda!", "id": id});
    envio.concluir(transacao, resposta).await
}

async fn atualizar_tarefa(
    State(pool): State<PgPool>,
    Path(tarefa_id): Path<i32>,
    Corpo(dados): Corpo<TarefaAtualizar>,
) -> Result<Json<Value>, ErroApi> {
    match &dados.titulo {
        Some(None) => return Err(ErroApi::ruim("Dê um título para o compromisso.")),
        Some(Some(titulo)) if titulo.trim().is_empty() => {
            return Err(ErroApi::ruim("Dê um título para o compromisso."));
        }
        _ => {}
    }
    if matches!(dados.data_tarefa, Some(None)) {
        return Err(ErroApi::ruim("O compromisso precisa de uma data."));
    }

    let concluiu_agora = matches!(dados.concluida, Some(Some(true)));
    let descricao_enviada = match &dados.descricao {
        Some(Some(texto)) => Some(texto.clone()),
        Some(None) => Some(String::new()),
        None => None,
    };

    let mut transacao = pool.begin().await?;
    // A trava faz outro PC esperar: sem ela, concluir nos dois criaria duas repetições.
    let atual =
        sqlx::query_as::<_, Tarefa>("SELECT * FROM agenda_tarefas WHERE id = $1 FOR UPDATE")
            .bind(tarefa_id)
            .fetch_optional(&mut *transacao)
            .await?
            .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_TAREFA))?;

    let titulo = match &dados.titulo {
        Some(Some(texto)) => texto.clone(),
        _ => atual.titulo.clone(),
    };
    let descricao = descricao_enviada.or_else(|| atual.descricao.clone());
    let data_tarefa = match dados.data_tarefa {
        Some(Some(data)) => data,
        _ => atual.data_tarefa,
    };
    let hora_inicio =
        escolher_opcional(dados.hora_inicio.map(|v| v.map(|h| h.0)), atual.hora_inicio);
    let hora_fim = escolher_opcional(dados.hora_fim.map(|v| v.map(|h| h.0)), atual.hora_fim);
    let recorrencia = escolher_opcional(
        dados
            .recorrencia
            .map(|v| v.map(|r| r.como_texto().to_string())),
        atual.recorrencia.clone(),
    );
    let categoria_id = escolher_opcional(dados.categoria_id, atual.categoria_id);
    let concluida = match dados.concluida {
        Some(Some(valor)) => Some(valor),
        _ => atual.concluida,
    };

    validar_horario(hora_inicio, hora_fim)?;
    if let Some(Some(id_categoria)) = dados.categoria_id {
        validar_categoria(&mut transacao, id_categoria).await?;
    }

    sqlx::query(
        "UPDATE agenda_tarefas SET titulo = $1, descricao = $2, data_tarefa = $3, \
         concluida = $4, hora_inicio = $5, hora_fim = $6, recorrencia = $7, categoria_id = $8 \
         WHERE id = $9",
    )
    .bind(titulo.as_str())
    .bind(descricao.as_deref())
    .bind(data_tarefa)
    .bind(concluida)
    .bind(hora_inicio)
    .bind(hora_fim)
    .bind(recorrencia.as_deref())
    .bind(categoria_id)
    .bind(tarefa_id)
    .execute(&mut *transacao)
    .await?;

    // Concluir um compromisso que se repete cria o próximo, uma única vez.
    let mut proxima: Option<NaiveDate> = None;
    if concluiu_agora
        && !atual.recorrencia_gerada
        && let Some(recorrencia_atual) = recorrencia.as_deref()
    {
        let data_nova = proxima_data(data_tarefa, recorrencia_atual);
        sqlx::query(
                "INSERT INTO agenda_tarefas \
                 (titulo, descricao, data_tarefa, hora_inicio, hora_fim, recorrencia, categoria_id) \
                 VALUES ($1, $2, $3, $4, $5, $6, $7)",
            )
            .bind(titulo.as_str())
            .bind(descricao.as_deref())
            .bind(data_nova)
            .bind(hora_inicio)
            .bind(hora_fim)
            .bind(recorrencia_atual)
            .bind(categoria_id)
            .execute(&mut *transacao)
            .await?;
        sqlx::query("UPDATE agenda_tarefas SET recorrencia_gerada = TRUE WHERE id = $1")
            .bind(tarefa_id)
            .execute(&mut *transacao)
            .await?;
        proxima = Some(data_nova);
    }

    transacao.commit().await?;
    Ok(Json(
        json!({"mensagem": "Compromisso atualizado!", "proxima": proxima}),
    ))
}

async fn deletar_tarefa(
    State(pool): State<PgPool>,
    Path(tarefa_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = sqlx::query("DELETE FROM agenda_tarefas WHERE id = $1")
        .bind(tarefa_id)
        .execute(&pool)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_TAREFA));
    }
    Ok(Json(json!({"mensagem": "Tarefa removida!"})))
}

async fn listar_categorias(State(pool): State<PgPool>) -> Result<Json<Vec<Categoria>>, ErroApi> {
    let categorias = sqlx::query_as::<_, Categoria>(
        "SELECT id, nome, cor FROM agenda_categorias ORDER BY nome COLLATE \"pt-BR-x-icu\" ASC, id ASC",
    )
    .fetch_all(&pool)
    .await?;
    Ok(Json(categorias))
}

async fn criar_categoria(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(categoria): Corpo<CategoriaCriar>,
) -> Result<Json<Value>, ErroApi> {
    let nome = nome_categoria(&categoria.nome)?;
    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let nova = sqlx::query_as::<_, Categoria>(
        "INSERT INTO agenda_categorias (nome, cor) VALUES ($1, $2) RETURNING id, nome, cor",
    )
    .bind(nome.as_str())
    .bind(categoria.cor.como_texto())
    .fetch_one(&mut *transacao)
    .await?;
    envio.concluir(transacao, nova).await
}

async fn atualizar_categoria(
    State(pool): State<PgPool>,
    Path(categoria_id): Path<i32>,
    Corpo(dados): Corpo<CategoriaAtualizar>,
) -> Result<Json<Categoria>, ErroApi> {
    let nome = match &dados.nome {
        Some(nome) => Some(nome_categoria(nome)?),
        None => None,
    };
    let categoria = sqlx::query_as::<_, Categoria>(
        "UPDATE agenda_categorias SET nome = COALESCE($1, nome), cor = COALESCE($2, cor) \
         WHERE id = $3 RETURNING id, nome, cor",
    )
    .bind(nome.as_deref())
    .bind(dados.cor.map(|c| c.como_texto()))
    .bind(categoria_id)
    .fetch_optional(&pool)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_CATEGORIA))?;
    Ok(Json(categoria))
}

async fn deletar_categoria(
    State(pool): State<PgPool>,
    Path(categoria_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = sqlx::query("DELETE FROM agenda_categorias WHERE id = $1")
        .bind(categoria_id)
        .execute(&pool)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_CATEGORIA));
    }
    Ok(Json(json!({"mensagem": "Categoria removida!"})))
}
