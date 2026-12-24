use chrono::{Datelike, Duration, NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgConnection};

use super::{
    ErroApi, NAO_EXISTE_TAREFA,
    regra::{Frequencia, Regra, dia_da_semana},
};

const TERMINA_ANTES: &str = "A repetição termina antes da primeira data.";
const COLUNAS: &str = "id, titulo, descricao, hora_inicio, hora_fim, categoria_id, frequencia, \
     intervalo, dias_semana, dia_mes, inicio, fim, atual";

/// Compromisso `t` diferente do que a série `s` daria: foi mexido à parte.
pub const ALTERADA: &str = "(t.titulo, COALESCE(t.descricao, ''), t.hora_inicio, t.hora_fim, \
     t.categoria_id, t.data_tarefa) IS DISTINCT FROM (s.titulo, COALESCE(s.descricao, ''), \
     s.hora_inicio, s.hora_fim, s.categoria_id, t.serie_data)";

/// O que se repete, fora a data.
#[derive(Clone, FromRow, Serialize)]
pub struct Modelo {
    pub titulo: String,
    pub descricao: Option<String>,
    #[serde(serialize_with = "super::ser_hora")]
    pub hora_inicio: Option<NaiveTime>,
    #[serde(serialize_with = "super::ser_hora")]
    pub hora_fim: Option<NaiveTime>,
    pub categoria_id: Option<i32>,
}

#[derive(FromRow)]
pub struct Serie {
    pub id: i32,
    #[sqlx(flatten)]
    pub modelo: Modelo,
    frequencia: String,
    intervalo: i16,
    dias_semana: Vec<i16>,
    dia_mes: i16,
    inicio: NaiveDate,
    fim: Option<NaiveDate>,
    /// Data da série em que ela está. Vazio quando terminou.
    pub atual: Option<NaiveDate>,
}

impl Serie {
    pub fn regra(&self) -> Regra {
        Regra {
            frequencia: Frequencia::do_texto(&self.frequencia),
            intervalo: self.intervalo,
            dias_semana: self.dias_semana.clone(),
            dia_mes: self.dia_mes,
            inicio: self.inicio,
            fim: self.fim,
        }
    }

    /// Primeiro dia que ainda pode aparecer como previsão.
    fn previstas_desde(&self, hoje: NaiveDate) -> Option<NaiveDate> {
        let depois = self.atual?.succ_opt()?;
        Some(if self.regra().frequencia.pula_perdidas() {
            depois.max(hoje)
        } else {
            depois
        })
    }
}

/// A repetição pedida na tela. O dia do mês, e o da semana quando não vem nenhum, saem da data.
#[derive(Deserialize, Clone)]
pub struct Repeticao {
    frequencia: Frequencia,
    intervalo: Option<i16>,
    #[serde(default)]
    dias_semana: Vec<i16>,
    fim: Option<NaiveDate>,
}

impl Repeticao {
    /// Numa semanal, a série começa no primeiro dia marcado a partir de `inicio`.
    pub fn regra(&self, mut inicio: NaiveDate) -> Result<Regra, ErroApi> {
        let intervalo = self.intervalo.unwrap_or(1);
        if !(1..=99).contains(&intervalo) {
            return Err(ErroApi::ruim("A repetição pode ser a cada 1 até 99."));
        }
        if self.dias_semana.iter().any(|dia| !(0..=6).contains(dia)) {
            return Err(ErroApi::ruim("Dia da semana inválido."));
        }
        let mut dias_semana = Vec::new();
        if self.frequencia == Frequencia::Semanal {
            dias_semana = self.dias_semana.clone();
            if dias_semana.is_empty() {
                dias_semana.push(dia_da_semana(inicio));
            }
            dias_semana.sort_unstable();
            dias_semana.dedup();
            inicio = (0..7)
                .filter_map(|dias| inicio.checked_add_signed(Duration::days(dias)))
                .find(|data| dias_semana.contains(&dia_da_semana(*data)))
                .unwrap_or(inicio);
        }
        Ok(Regra {
            frequencia: self.frequencia,
            intervalo,
            dias_semana,
            dia_mes: inicio.day() as i16,
            inicio,
            fim: self.fim,
        })
    }
}

pub fn primeira_data(regra: &Regra) -> Result<NaiveDate, ErroApi> {
    regra
        .a_partir_de(regra.inicio)
        .ok_or_else(|| ErroApi::ruim(TERMINA_ANTES))
}

pub async fn criar(
    conexao: &mut PgConnection,
    modelo: &Modelo,
    regra: &Regra,
    atual: NaiveDate,
) -> Result<i32, ErroApi> {
    let id = sqlx::query_scalar(
        "INSERT INTO agenda_series (titulo, descricao, hora_inicio, hora_fim, categoria_id, \
         frequencia, intervalo, dias_semana, dia_mes, inicio, fim, atual) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id",
    )
    .bind(&modelo.titulo)
    .bind(&modelo.descricao)
    .bind(modelo.hora_inicio)
    .bind(modelo.hora_fim)
    .bind(modelo.categoria_id)
    .bind(regra.frequencia.como_texto())
    .bind(regra.intervalo)
    .bind(&regra.dias_semana)
    .bind(regra.dia_mes)
    .bind(regra.inicio)
    .bind(regra.fim)
    .bind(atual)
    .fetch_one(conexao)
    .await?;
    Ok(id)
}

/// Põe na agenda a repetição daquela data.
pub async fn inserir(
    conexao: &mut PgConnection,
    serie_id: i32,
    modelo: &Modelo,
    data: NaiveDate,
) -> Result<i32, ErroApi> {
    let id = sqlx::query_scalar(
        "INSERT INTO agenda_tarefas (titulo, descricao, hora_inicio, hora_fim, categoria_id, \
         data_tarefa, serie_id, serie_data) VALUES ($1, $2, $3, $4, $5, $6, $7, $6) RETURNING id",
    )
    .bind(&modelo.titulo)
    .bind(&modelo.descricao)
    .bind(modelo.hora_inicio)
    .bind(modelo.hora_fim)
    .bind(modelo.categoria_id)
    .bind(data)
    .bind(serie_id)
    .fetch_one(conexao)
    .await?;
    Ok(id)
}

/// Quem mexe numa série trava primeiro ela e só depois os compromissos, em qualquer PC.
pub async fn travar_da_tarefa(
    conexao: &mut PgConnection,
    tarefa_id: i32,
) -> Result<Option<Serie>, ErroApi> {
    let sql = format!(
        "SELECT {COLUNAS} FROM agenda_series \
         WHERE id = (SELECT serie_id FROM agenda_tarefas WHERE id = $1) FOR UPDATE"
    );
    Ok(sqlx::query_as(&sql)
        .bind(tarefa_id)
        .fetch_optional(conexao)
        .await?)
}

async fn travar(conexao: &mut PgConnection, serie_id: i32) -> Result<Serie, ErroApi> {
    let sql = format!("SELECT {COLUNAS} FROM agenda_series WHERE id = $1 FOR UPDATE");
    sqlx::query_as(&sql)
        .bind(serie_id)
        .fetch_optional(conexao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_TAREFA))
}

async fn puladas(
    conexao: &mut PgConnection,
    serie_id: i32,
    desde: NaiveDate,
) -> Result<Vec<NaiveDate>, ErroApi> {
    Ok(sqlx::query_scalar(
        "SELECT data FROM agenda_series_puladas WHERE serie_id = $1 AND data >= $2",
    )
    .bind(serie_id)
    .bind(desde)
    .fetch_all(conexao)
    .await?)
}

async fn mudar_atual(
    conexao: &mut PgConnection,
    serie_id: i32,
    atual: Option<NaiveDate>,
) -> Result<(), ErroApi> {
    sqlx::query("UPDATE agenda_series SET atual = $1 WHERE id = $2")
        .bind(atual)
        .bind(serie_id)
        .execute(conexao)
        .await?;
    Ok(())
}

#[derive(Default, PartialEq, Debug)]
pub struct Avanco {
    pub proxima: Option<NaiveDate>,
    /// Quantas datas ficaram para trás sem nunca terem entrado na agenda.
    pub perdidas: usize,
    /// Não há mais nenhuma data depois.
    pub terminou: bool,
}

/// Leva a série para a próxima data livre, criando o compromisso se ele ainda não existir.
pub async fn avancar(
    conexao: &mut PgConnection,
    serie: &Serie,
    hoje: NaiveDate,
) -> Result<Avanco, ErroApi> {
    let Some(depois) = serie.atual.and_then(|atual| atual.succ_opt()) else {
        return Ok(Avanco::default());
    };
    let regra = serie.regra();
    let puladas = puladas(conexao, serie.id, depois).await?;
    let na_agenda: Vec<(NaiveDate, bool)> = sqlx::query_as(
        "SELECT serie_data, COALESCE(concluida, FALSE) FROM agenda_tarefas \
         WHERE serie_id = $1 AND serie_data >= $2",
    )
    .bind(serie.id)
    .bind(depois)
    .fetch_all(&mut *conexao)
    .await?;
    let existe = |data: NaiveDate| na_agenda.iter().find(|(outra, _)| *outra == data);

    let mut perdidas = 0;
    let mut proxima = None;
    for data in regra.entre(depois, NaiveDate::MAX) {
        if puladas.contains(&data) {
            continue;
        }
        match existe(data) {
            Some((_, true)) => continue,
            Some((_, false)) => {}
            None if regra.frequencia.pula_perdidas() && data < hoje => {
                perdidas += 1;
                continue;
            }
            None => {
                inserir(conexao, serie.id, &serie.modelo, data).await?;
            }
        }
        proxima = Some(data);
        break;
    }
    mudar_atual(conexao, serie.id, proxima).await?;
    Ok(Avanco {
        proxima,
        perdidas,
        terminou: proxima.is_none(),
    })
}

/// Desmarcar o último concluído tira o próximo que tinha nascido dele, se ninguém mexeu nele.
pub async fn voltar(
    conexao: &mut PgConnection,
    serie: &Serie,
    data: NaiveDate,
) -> Result<(), ErroApi> {
    if serie.atual.is_some_and(|atual| atual <= data) {
        return Ok(());
    }
    let depois: Vec<(i32, NaiveDate, bool)> = sqlx::query_as(&format!(
        "SELECT t.id, t.serie_data, NOT COALESCE(t.concluida, FALSE) AND NOT ({ALTERADA}) \
         FROM agenda_tarefas t JOIN agenda_series s ON s.id = t.serie_id \
         WHERE t.serie_id = $1 AND t.serie_data > $2 ORDER BY t.serie_data"
    ))
    .bind(serie.id)
    .bind(data)
    .fetch_all(&mut *conexao)
    .await?;
    match (serie.atual, depois.first()) {
        (None, None) => {}
        (Some(atual), Some((id, proxima, true))) if atual == *proxima => {
            sqlx::query("DELETE FROM agenda_tarefas WHERE id = $1")
                .bind(id)
                .execute(&mut *conexao)
                .await?;
        }
        _ => return Ok(()),
    }
    mudar_atual(conexao, serie.id, Some(data)).await
}

pub async fn pular(
    conexao: &mut PgConnection,
    serie_id: i32,
    data: NaiveDate,
) -> Result<(), ErroApi> {
    sqlx::query(
        "INSERT INTO agenda_series_puladas (serie_id, data) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    )
    .bind(serie_id)
    .bind(data)
    .execute(conexao)
    .await?;
    Ok(())
}

/// A série para no dia anterior. Os compromissos de depois são assunto de quem chama.
pub async fn encerrar_antes(
    conexao: &mut PgConnection,
    serie: &Serie,
    data: NaiveDate,
) -> Result<(), ErroApi> {
    let atual = serie.atual.filter(|atual| *atual < data);
    sqlx::query("UPDATE agenda_series SET fim = $1, atual = $2 WHERE id = $3")
        .bind(data.pred_opt())
        .bind(atual)
        .bind(serie.id)
        .execute(conexao)
        .await?;
    Ok(())
}

/// Série terminada que não tem mais nenhum compromisso não serve para nada.
pub async fn apagar_se_vazia(conexao: &mut PgConnection, serie_id: i32) -> Result<(), ErroApi> {
    sqlx::query(
        "DELETE FROM agenda_series WHERE id = $1 AND atual IS NULL \
         AND NOT EXISTS (SELECT 1 FROM agenda_tarefas WHERE serie_id = $1)",
    )
    .bind(serie_id)
    .execute(conexao)
    .await?;
    Ok(())
}

async fn apagar_intocadas(
    conexao: &mut PgConnection,
    serie_id: i32,
    depois_de: NaiveDate,
) -> Result<(), ErroApi> {
    sqlx::query(&format!(
        "DELETE FROM agenda_tarefas t USING agenda_series s \
         WHERE s.id = $1 AND t.serie_id = s.id AND t.serie_data > $2 \
         AND NOT COALESCE(t.concluida, FALSE) AND NOT ({ALTERADA})"
    ))
    .bind(serie_id)
    .bind(depois_de)
    .execute(conexao)
    .await?;
    Ok(())
}

/// Este deixa de se repetir. Os futuros mexidos à parte viram compromissos avulsos.
pub async fn parar_de_repetir(
    conexao: &mut PgConnection,
    serie: &Serie,
    data: NaiveDate,
) -> Result<(), ErroApi> {
    apagar_intocadas(conexao, serie.id, data).await?;
    sqlx::query(
        "UPDATE agenda_tarefas SET serie_id = NULL, serie_data = NULL \
         WHERE serie_id = $1 AND serie_data >= $2 AND NOT COALESCE(concluida, FALSE)",
    )
    .bind(serie.id)
    .bind(data)
    .execute(&mut *conexao)
    .await?;
    encerrar_antes(conexao, serie, data).await?;
    apagar_se_vazia(conexao, serie.id).await
}

/// Muda título, horário, categoria e fim deste em diante, sem mexer nas datas.
pub async fn mudar_modelo(
    conexao: &mut PgConnection,
    serie: &Serie,
    data: NaiveDate,
    novo: &Modelo,
    fim: Option<NaiveDate>,
) -> Result<i32, ErroApi> {
    if let Some(fim) = fim {
        if fim < data {
            return Err(ErroApi::ruim(TERMINA_ANTES));
        }
        apagar_intocadas(conexao, serie.id, fim).await?;
    }
    sqlx::query(&format!(
        "UPDATE agenda_tarefas t SET titulo = $3, descricao = $4, hora_inicio = $5, \
         hora_fim = $6, categoria_id = $7 FROM agenda_series s \
         WHERE s.id = $1 AND t.serie_id = s.id AND t.serie_data > $2 \
         AND NOT COALESCE(t.concluida, FALSE) AND NOT ({ALTERADA})"
    ))
    .bind(serie.id)
    .bind(data)
    .bind(&novo.titulo)
    .bind(&novo.descricao)
    .bind(novo.hora_inicio)
    .bind(novo.hora_fim)
    .bind(novo.categoria_id)
    .execute(&mut *conexao)
    .await?;

    if serie.atual.is_none_or(|atual| data <= atual) {
        // Mudar o fim pode reabrir uma série terminada, ou tirar dela a data em que estava.
        let atual = if serie.fim == fim {
            serie.atual
        } else {
            serie
                .atual
                .filter(|atual| fim.is_none_or(|fim| *atual <= fim))
                .or(Some(data))
        };
        sqlx::query(
            "UPDATE agenda_series SET titulo = $2, descricao = $3, hora_inicio = $4, \
             hora_fim = $5, categoria_id = $6, fim = $7, atual = $8 WHERE id = $1",
        )
        .bind(serie.id)
        .bind(&novo.titulo)
        .bind(&novo.descricao)
        .bind(novo.hora_inicio)
        .bind(novo.hora_fim)
        .bind(novo.categoria_id)
        .bind(fim)
        .bind(atual)
        .execute(conexao)
        .await?;
        return Ok(serie.id);
    }

    // Há repetições antes desta: elas ficam na série antiga, e daqui em diante é outra.
    let regra = Regra {
        inicio: data,
        fim,
        ..serie.regra()
    };
    let nova = criar(conexao, novo, &regra, data).await?;
    for sql in [
        "UPDATE agenda_tarefas SET serie_id = $2 WHERE serie_id = $1 AND serie_data >= $3",
        "UPDATE agenda_series_puladas SET serie_id = $2 WHERE serie_id = $1 AND data >= $3",
    ] {
        sqlx::query(sql)
            .bind(serie.id)
            .bind(nova)
            .bind(data)
            .execute(&mut *conexao)
            .await?;
    }
    encerrar_antes(conexao, serie, data).await?;
    Ok(nova)
}

/// Troca as datas da repetição deste em diante. O que já passou continua na série antiga.
pub async fn mudar_regra(
    conexao: &mut PgConnection,
    serie: &Serie,
    tarefa_id: i32,
    data: NaiveDate,
    novo: &Modelo,
    regra: &Regra,
) -> Result<NaiveDate, ErroApi> {
    let primeira = primeira_data(regra)?;
    apagar_intocadas(conexao, serie.id, data).await?;
    let nova = criar(conexao, novo, regra, primeira).await?;
    // Outro que já ocupa a primeira data nova fica avulso, para não haver dois no mesmo lugar.
    sqlx::query(
        "UPDATE agenda_tarefas SET serie_id = NULL, serie_data = NULL \
         WHERE serie_id = $1 AND serie_data = $2 AND id <> $3 AND serie_data > $4",
    )
    .bind(serie.id)
    .bind(primeira)
    .bind(tarefa_id)
    .bind(data)
    .execute(&mut *conexao)
    .await?;
    sqlx::query(
        "UPDATE agenda_tarefas SET serie_id = $2, \
         serie_data = CASE WHEN id = $4 THEN $5 ELSE serie_data END, \
         data_tarefa = CASE WHEN id = $4 THEN $5 ELSE data_tarefa END \
         WHERE serie_id = $1 AND (id = $4 OR serie_data > $3)",
    )
    .bind(serie.id)
    .bind(nova)
    .bind(data)
    .bind(tarefa_id)
    .bind(primeira)
    .execute(&mut *conexao)
    .await?;
    encerrar_antes(conexao, serie, data).await?;
    apagar_se_vazia(conexao, serie.id).await?;
    Ok(primeira)
}

/// Transforma uma previsão em compromisso, para poder mexer nela.
pub async fn por_na_agenda(
    conexao: &mut PgConnection,
    serie_id: i32,
    data: NaiveDate,
) -> Result<i32, ErroApi> {
    let serie = travar(conexao, serie_id).await?;
    let existente: Option<i32> =
        sqlx::query_scalar("SELECT id FROM agenda_tarefas WHERE serie_id = $1 AND serie_data = $2")
            .bind(serie_id)
            .bind(data)
            .fetch_optional(&mut *conexao)
            .await?;
    if let Some(id) = existente {
        return Ok(id);
    }
    let vale = serie.atual.is_some_and(|atual| data > atual)
        && serie.regra().contem(data)
        && !puladas(conexao, serie_id, data).await?.contains(&data);
    if !vale {
        return Err(ErroApi::nao_encontrado(
            "Essa repetição mudou. Atualize a página e tente de novo.",
        ));
    }
    inserir(conexao, serie_id, &serie.modelo, data).await
}

#[derive(Serialize)]
pub struct Previstas {
    serie_id: i32,
    #[serde(flatten)]
    modelo: Modelo,
    repeticao: Regra,
    datas: Vec<NaiveDate>,
}

pub async fn previstas(
    conexao: &mut PgConnection,
    de: NaiveDate,
    ate: NaiveDate,
    hoje: NaiveDate,
) -> Result<Vec<Previstas>, ErroApi> {
    let sql = format!(
        "SELECT {COLUNAS} FROM agenda_series \
         WHERE atual < $2 AND (fim IS NULL OR fim >= $1) ORDER BY hora_inicio NULLS FIRST, id"
    );
    let series: Vec<Serie> = sqlx::query_as(&sql)
        .bind(de)
        .bind(ate)
        .fetch_all(&mut *conexao)
        .await?;
    if series.is_empty() {
        return Ok(Vec::new());
    }
    let ids: Vec<i32> = series.iter().map(|serie| serie.id).collect();
    let ocupadas: Vec<(i32, NaiveDate)> = sqlx::query_as(
        "SELECT serie_id, serie_data FROM agenda_tarefas \
         WHERE serie_id = ANY($1) AND serie_data BETWEEN $2 AND $3 \
         UNION ALL SELECT serie_id, data FROM agenda_series_puladas \
         WHERE serie_id = ANY($1) AND data BETWEEN $2 AND $3",
    )
    .bind(&ids)
    .bind(de)
    .bind(ate)
    .fetch_all(conexao)
    .await?;
    Ok(series
        .into_iter()
        .filter_map(|serie| {
            let desde = serie.previstas_desde(hoje)?.max(de);
            let regra = serie.regra();
            let datas: Vec<NaiveDate> = regra
                .entre(desde, ate)
                .filter(|data| !ocupadas.contains(&(serie.id, *data)))
                .collect();
            (!datas.is_empty()).then_some(Previstas {
                serie_id: serie.id,
                modelo: serie.modelo,
                repeticao: regra,
                datas,
            })
        })
        .collect())
}
