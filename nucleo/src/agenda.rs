mod regra;
mod series;

use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, post, put},
};
use chrono::{NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection, PgPool};

use super::{
    comum::{Consulta, Corpo, ErroApi, duplo},
    envio::Envio,
    hoje::hoje,
};
use regra::{Frequencia, Regra};
use series::{ALTERADA, Avanco, Modelo, Previstas, Repeticao, Serie};

const NAO_EXISTE_TAREFA: &str = "Esse compromisso não existe mais.";
const NAO_EXISTE_CATEGORIA: &str = "Essa categoria não existe mais.";
const MUDOU_AGORA: &str = "Outra mudança foi gravada no mesmo instante. Tente de novo.";
const SO_ESTE_CONCLUIDO: &str = "Um compromisso concluído só pode ser mudado sozinho.";
const MAX_DIAS_PREVISTOS: i64 = 400;

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route("/api/agenda", get(listar_tarefas).post(criar_tarefa))
        .route(
            "/api/agenda/{tarefa_id}",
            put(atualizar_tarefa).delete(deletar_tarefa),
        )
        .route("/api/agenda/previstas", get(listar_previstas))
        .route(
            "/api/agenda/series/{serie_id}/ocorrencias",
            post(criar_ocorrencia),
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

#[derive(Deserialize, Clone, Copy, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Alcance {
    #[default]
    Este,
    /// Este e os próximos.
    Proximos,
}

#[derive(Deserialize, Clone, Copy, Default)]
#[serde(rename_all = "lowercase")]
pub enum Cor {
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
    pub fn como_texto(self) -> &'static str {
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

#[derive(FromRow)]
struct Linha {
    id: i32,
    #[sqlx(flatten)]
    modelo: Modelo,
    data_tarefa: NaiveDate,
    concluida: Option<bool>,
    criado_em: Option<NaiveDateTime>,
    serie_id: Option<i32>,
    serie_data: Option<NaiveDate>,
    alterada: bool,
    frequencia: Option<String>,
    intervalo: Option<i16>,
    dias_semana: Option<Vec<i16>>,
    dia_mes: Option<i16>,
    inicio: Option<NaiveDate>,
    fim: Option<NaiveDate>,
}

#[derive(Serialize)]
struct Tarefa {
    id: i32,
    #[serde(flatten)]
    modelo: Modelo,
    data_tarefa: NaiveDate,
    concluida: bool,
    #[serde(serialize_with = "ser_datahora")]
    criado_em: Option<NaiveDateTime>,
    serie_id: Option<i32>,
    serie_data: Option<NaiveDate>,
    /// Mexido à parte: não é mais igual ao resto da série.
    alterada: bool,
    repeticao: Option<Regra>,
}

impl From<Linha> for Tarefa {
    fn from(l: Linha) -> Self {
        let repeticao = l
            .frequencia
            .zip(l.inicio)
            .map(|(frequencia, inicio)| Regra {
                frequencia: Frequencia::do_texto(&frequencia),
                intervalo: l.intervalo.unwrap_or(1),
                dias_semana: l.dias_semana.unwrap_or_default(),
                dia_mes: l.dia_mes.unwrap_or(1),
                inicio,
                fim: l.fim,
            });
        Self {
            id: l.id,
            modelo: l.modelo,
            data_tarefa: l.data_tarefa,
            concluida: l.concluida.unwrap_or(false),
            criado_em: l.criado_em,
            serie_id: l.serie_id,
            serie_data: l.serie_data,
            alterada: l.alterada,
            repeticao,
        }
    }
}

fn sql_das_tarefas(resto: &str) -> String {
    format!(
        "SELECT t.id, t.titulo, t.descricao, t.data_tarefa, t.concluida, t.criado_em, \
         t.hora_inicio, t.hora_fim, t.categoria_id, t.serie_id, t.serie_data, \
         s.id IS NOT NULL AND NOT COALESCE(t.concluida, FALSE) AND ({ALTERADA}) AS alterada, \
         s.frequencia, s.intervalo, s.dias_semana, s.dia_mes, s.inicio, s.fim \
         FROM agenda_tarefas t LEFT JOIN agenda_series s ON s.id = t.serie_id {resto}"
    )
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
    repeticao: Option<Repeticao>,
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
    repeticao: Option<Option<Repeticao>>,
    #[serde(default, deserialize_with = "duplo")]
    categoria_id: Option<Option<i32>>,
    #[serde(default)]
    alcance: Alcance,
}

#[derive(Deserialize)]
struct Apagar {
    #[serde(default)]
    alcance: Alcance,
}

#[derive(Deserialize)]
struct Periodo {
    de: NaiveDate,
    ate: NaiveDate,
}

#[derive(Deserialize)]
struct OcorrenciaCriar {
    data: NaiveDate,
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

fn titulo_valido(titulo: &str) -> Result<String, ErroApi> {
    let titulo = titulo.trim();
    if titulo.is_empty() {
        return Err(ErroApi::ruim("Dê um título para o compromisso."));
    }
    if titulo.chars().count() > 255 {
        return Err(ErroApi::ruim("O título pode ter no máximo 255 letras."));
    }
    Ok(titulo.to_string())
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
    const ORDEM: &str = "ORDER BY t.data_tarefa ASC, t.hora_inicio ASC NULLS FIRST, t.id ASC";
    let linhas: Vec<Linha> = match (filtro.ano, filtro.mes) {
        (Some(ano), Some(mes)) if ano != 0 && mes != 0 => {
            let sql = sql_das_tarefas(&format!(
                "WHERE TO_CHAR(t.data_tarefa, 'YYYY-MM') = $1 {ORDEM}"
            ));
            sqlx::query_as(&sql)
                .bind(format!("{ano}-{mes:02}"))
                .fetch_all(&pool)
                .await?
        }
        _ => {
            sqlx::query_as(&sql_das_tarefas(ORDEM))
                .fetch_all(&pool)
                .await?
        }
    };
    Ok(Json(linhas.into_iter().map(Tarefa::from).collect()))
}

async fn listar_previstas(
    State(pool): State<PgPool>,
    Consulta(periodo): Consulta<Periodo>,
) -> Result<Json<Vec<Previstas>>, ErroApi> {
    if (periodo.ate - periodo.de).num_days() > MAX_DIAS_PREVISTOS {
        return Err(ErroApi::ruim("O período pedido é grande demais."));
    }
    let mut conexao = pool.acquire().await?;
    series::previstas(&mut conexao, periodo.de, periodo.ate, hoje())
        .await
        .map(Json)
}

async fn criar_ocorrencia(
    State(pool): State<PgPool>,
    Path(serie_id): Path<i32>,
    envio: Envio,
    Corpo(dados): Corpo<OcorrenciaCriar>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let id = series::por_na_agenda(&mut transacao, serie_id, dados.data).await?;
    let linha: Linha = sqlx::query_as(&sql_das_tarefas("WHERE t.id = $1"))
        .bind(id)
        .fetch_one(&mut *transacao)
        .await?;
    envio.concluir(transacao, Tarefa::from(linha)).await
}

async fn criar_tarefa(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(tarefa): Corpo<TarefaCriar>,
) -> Result<Json<Value>, ErroApi> {
    let modelo = Modelo {
        titulo: titulo_valido(&tarefa.titulo)?,
        descricao: Some(tarefa.descricao),
        hora_inicio: tarefa.hora_inicio.map(|h| h.0),
        hora_fim: tarefa.hora_fim.map(|h| h.0),
        categoria_id: tarefa.categoria_id,
    };
    validar_horario(modelo.hora_inicio, modelo.hora_fim)?;

    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    if let Some(id_categoria) = modelo.categoria_id {
        validar_categoria(&mut transacao, id_categoria).await?;
    }
    let mut data = tarefa.data_tarefa;
    let id: i32 = if let Some(repeticao) = &tarefa.repeticao {
        let regra = repeticao.regra(data)?;
        data = series::primeira_data(&regra)?;
        let serie = series::criar(&mut transacao, &modelo, &regra, data).await?;
        series::inserir(&mut transacao, serie, &modelo, data).await?
    } else {
        sqlx::query_scalar(
            "INSERT INTO agenda_tarefas \
             (titulo, descricao, data_tarefa, hora_inicio, hora_fim, categoria_id) \
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        )
        .bind(&modelo.titulo)
        .bind(&modelo.descricao)
        .bind(data)
        .bind(modelo.hora_inicio)
        .bind(modelo.hora_fim)
        .bind(modelo.categoria_id)
        .fetch_one(&mut *transacao)
        .await?
    };
    let resposta = json!({"mensagem": "Compromisso adicionado!", "id": id, "data_tarefa": data});
    envio.concluir(transacao, resposta).await
}

/// O compromisso e a série dele, travados até o fim da transação.
async fn travar_tarefa(
    conexao: &mut PgConnection,
    tarefa_id: i32,
) -> Result<(Travada, Option<Serie>), ErroApi> {
    let serie = series::travar_da_tarefa(conexao, tarefa_id).await?;
    let tarefa: Travada = sqlx::query_as(
        "SELECT titulo, descricao, hora_inicio, hora_fim, categoria_id, data_tarefa, \
         COALESCE(concluida, FALSE) AS concluida, serie_id, serie_data \
         FROM agenda_tarefas WHERE id = $1 FOR UPDATE",
    )
    .bind(tarefa_id)
    .fetch_optional(conexao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_TAREFA))?;
    if tarefa.serie_id != serie.as_ref().map(|s| s.id) {
        return Err(ErroApi::conflito(MUDOU_AGORA));
    }
    Ok((tarefa, serie))
}

#[derive(FromRow)]
struct Travada {
    #[sqlx(flatten)]
    modelo: Modelo,
    data_tarefa: NaiveDate,
    concluida: bool,
    serie_id: Option<i32>,
    serie_data: Option<NaiveDate>,
}

impl TarefaAtualizar {
    /// O que foi enviado por cima do que já existe.
    fn sobre(&self, atual: &Modelo) -> Result<Modelo, ErroApi> {
        let titulo = match &self.titulo {
            None => atual.titulo.clone(),
            Some(enviado) => titulo_valido(enviado.as_deref().unwrap_or_default())?,
        };
        let modelo = Modelo {
            titulo,
            descricao: match &self.descricao {
                None => atual.descricao.clone(),
                Some(enviada) => Some(enviada.clone().unwrap_or_default()),
            },
            hora_inicio: self
                .hora_inicio
                .map_or(atual.hora_inicio, |h| h.map(|h| h.0)),
            hora_fim: self.hora_fim.map_or(atual.hora_fim, |h| h.map(|h| h.0)),
            categoria_id: self.categoria_id.unwrap_or(atual.categoria_id),
        };
        validar_horario(modelo.hora_inicio, modelo.hora_fim)?;
        Ok(modelo)
    }
}

async fn atualizar_tarefa(
    State(pool): State<PgPool>,
    Path(tarefa_id): Path<i32>,
    Corpo(dados): Corpo<TarefaAtualizar>,
) -> Result<Json<Value>, ErroApi> {
    if matches!(dados.data_tarefa, Some(None)) {
        return Err(ErroApi::ruim("O compromisso precisa de uma data."));
    }

    let mut transacao = pool.begin().await?;
    let (atual, serie) = travar_tarefa(&mut transacao, tarefa_id).await?;
    if let Some(Some(id_categoria)) = dados.categoria_id {
        validar_categoria(&mut transacao, id_categoria).await?;
    }
    let modelo = dados.sobre(&atual.modelo)?;
    let data = dados.data_tarefa.flatten();
    let avanco = match (&serie, atual.serie_data) {
        (Some(serie), Some(serie_data)) if dados.alcance == Alcance::Proximos => {
            if atual.concluida || dados.concluida.is_some() {
                return Err(ErroApi::ruim(SO_ESTE_CONCLUIDO));
            }
            gravar(&mut transacao, tarefa_id, &modelo, atual.data_tarefa, false).await?;
            mudar_proximos(&mut transacao, tarefa_id, &dados, serie, serie_data).await?;
            Avanco::default()
        }
        (Some(_), _) if dados.repeticao.is_some() => {
            return Err(ErroApi::ruim(
                "A repetição só pode ser mudada neste e nos próximos.",
            ));
        }
        _ => {
            let concluida = dados.concluida.flatten().unwrap_or(atual.concluida);
            let data = data.unwrap_or(atual.data_tarefa);
            gravar(&mut transacao, tarefa_id, &modelo, data, concluida).await?;
            match (&serie, atual.serie_data) {
                (Some(serie), Some(serie_data)) => {
                    if concluida && !atual.concluida && serie.atual == Some(serie_data) {
                        series::avancar(&mut transacao, serie, hoje()).await?
                    } else {
                        if atual.concluida && !concluida {
                            series::voltar(&mut transacao, serie, serie_data).await?;
                        }
                        Avanco::default()
                    }
                }
                _ => {
                    if let Some(Some(repeticao)) = &dados.repeticao {
                        if concluida {
                            return Err(ErroApi::ruim(SO_ESTE_CONCLUIDO));
                        }
                        comecar_serie(&mut transacao, tarefa_id, &modelo, repeticao, data).await?;
                    }
                    Avanco::default()
                }
            }
        }
    };
    transacao.commit().await?;
    Ok(Json(json!({
        "mensagem": "Compromisso atualizado!",
        "proxima": avanco.proxima,
        "perdidas": avanco.perdidas,
        "terminou": avanco.terminou,
    })))
}

async fn gravar(
    conexao: &mut PgConnection,
    tarefa_id: i32,
    modelo: &Modelo,
    data: NaiveDate,
    concluida: bool,
) -> Result<(), ErroApi> {
    sqlx::query(
        "UPDATE agenda_tarefas SET titulo = $1, descricao = $2, data_tarefa = $3, \
         concluida = $4, hora_inicio = $5, hora_fim = $6, categoria_id = $7 WHERE id = $8",
    )
    .bind(&modelo.titulo)
    .bind(&modelo.descricao)
    .bind(data)
    .bind(concluida)
    .bind(modelo.hora_inicio)
    .bind(modelo.hora_fim)
    .bind(modelo.categoria_id)
    .bind(tarefa_id)
    .execute(conexao)
    .await?;
    Ok(())
}

async fn comecar_serie(
    conexao: &mut PgConnection,
    tarefa_id: i32,
    modelo: &Modelo,
    repeticao: &Repeticao,
    data: NaiveDate,
) -> Result<(), ErroApi> {
    let regra = repeticao.regra(data)?;
    let primeira = series::primeira_data(&regra)?;
    let serie = series::criar(conexao, modelo, &regra, primeira).await?;
    sqlx::query(
        "UPDATE agenda_tarefas SET serie_id = $1, serie_data = $2, data_tarefa = $2 WHERE id = $3",
    )
    .bind(serie)
    .bind(primeira)
    .bind(tarefa_id)
    .execute(conexao)
    .await?;
    Ok(())
}

async fn mudar_proximos(
    conexao: &mut PgConnection,
    tarefa_id: i32,
    dados: &TarefaAtualizar,
    serie: &Serie,
    serie_data: NaiveDate,
) -> Result<(), ErroApi> {
    let modelo = dados.sobre(&serie.modelo)?;
    let data = dados.data_tarefa.flatten();
    let mut regra = serie.regra();
    let mut outro_padrao = false;
    match &dados.repeticao {
        None => {}
        Some(None) => {
            series::parar_de_repetir(conexao, serie, serie_data).await?;
            if let Some(data) = data {
                sqlx::query("UPDATE agenda_tarefas SET data_tarefa = $1 WHERE id = $2")
                    .bind(data)
                    .bind(tarefa_id)
                    .execute(conexao)
                    .await?;
            }
            return Ok(());
        }
        Some(Some(repeticao)) => {
            let mut pedida = repeticao.regra(data.unwrap_or(serie_data))?;
            outro_padrao = !pedida.mesmo_padrao(&regra);
            if outro_padrao {
                // O 31 continua 31 quando a mudança é feita num mês curto.
                if data.is_none_or(|data| data == serie_data) && regra.frequencia.pelo_dia_do_mes()
                {
                    pedida.dia_mes = regra.dia_mes;
                }
                regra = pedida;
            } else {
                regra.fim = pedida.fim;
            }
        }
    }
    if !outro_padrao {
        match data.filter(|data| *data != serie_data) {
            Some(data) => regra = regra.deslocada(serie_data, data),
            None => {
                series::mudar_modelo(conexao, serie, serie_data, &modelo, regra.fim).await?;
                return Ok(());
            }
        }
    }
    series::mudar_regra(conexao, serie, tarefa_id, serie_data, &modelo, &regra).await?;
    Ok(())
}

async fn deletar_tarefa(
    State(pool): State<PgPool>,
    Path(tarefa_id): Path<i32>,
    Consulta(pedido): Consulta<Apagar>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = pool.begin().await?;
    let (atual, serie) = travar_tarefa(&mut transacao, tarefa_id).await?;
    sqlx::query("DELETE FROM agenda_tarefas WHERE id = $1")
        .bind(tarefa_id)
        .execute(&mut *transacao)
        .await?;
    let mut avanco = Avanco::default();
    if let (Some(serie), Some(data)) = (&serie, atual.serie_data) {
        if pedido.alcance == Alcance::Proximos {
            sqlx::query(
                "DELETE FROM agenda_tarefas \
                 WHERE serie_id = $1 AND serie_data > $2 AND NOT COALESCE(concluida, FALSE)",
            )
            .bind(serie.id)
            .bind(data)
            .execute(&mut *transacao)
            .await?;
            series::encerrar_antes(&mut transacao, serie, data).await?;
        } else {
            series::pular(&mut transacao, serie.id, data).await?;
            if serie.atual == Some(data) {
                avanco = series::avancar(&mut transacao, serie, hoje()).await?;
            }
        }
        series::apagar_se_vazia(&mut transacao, serie.id).await?;
    }
    transacao.commit().await?;
    Ok(Json(json!({
        "mensagem": "Compromisso apagado!",
        "proxima": avanco.proxima,
        "perdidas": avanco.perdidas,
        "terminou": avanco.terminou,
    })))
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
