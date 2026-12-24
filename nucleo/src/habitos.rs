use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, put},
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool};

use super::{
    agenda::Cor,
    comum::{Consulta, Corpo, ErroApi},
    envio::Envio,
    hoje::hoje,
};

const NAO_EXISTE: &str = "Esse hábito não existe mais.";
const MAX_LETRAS: usize = 80;
const MAX_DIAS: i64 = 400;

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route("/api/habitos", get(listar).post(criar))
        .route("/api/habitos/{habito_id}", put(atualizar).delete(apagar))
        .route("/api/habitos/{habito_id}/dias/{data}", put(marcar))
}

#[derive(Serialize, FromRow)]
struct Habito {
    id: i32,
    nome: String,
    cor: String,
    dias_semana: Vec<i16>,
    inicio: NaiveDate,
    arquivado: bool,
    feitos: Vec<NaiveDate>,
}

#[derive(Deserialize)]
struct Periodo {
    de: NaiveDate,
    ate: NaiveDate,
}

#[derive(Deserialize)]
struct HabitoCriar {
    nome: String,
    #[serde(default)]
    cor: Cor,
    dias_semana: Vec<i16>,
    inicio: Option<NaiveDate>,
}

#[derive(Deserialize)]
struct HabitoAtualizar {
    nome: Option<String>,
    cor: Option<Cor>,
    dias_semana: Option<Vec<i16>>,
    arquivado: Option<bool>,
}

#[derive(Deserialize)]
struct Marcacao {
    feito: bool,
}

fn nome_valido(nome: &str) -> Result<String, ErroApi> {
    let nome = nome.trim();
    if nome.is_empty() {
        return Err(ErroApi::ruim("Dê um nome para o hábito."));
    }
    if nome.chars().count() > MAX_LETRAS {
        return Err(ErroApi::ruim(
            "O nome do hábito pode ter no máximo 80 letras.",
        ));
    }
    Ok(nome.to_string())
}

fn dias_validos(mut dias: Vec<i16>) -> Result<Vec<i16>, ErroApi> {
    if dias.is_empty() {
        return Err(ErroApi::ruim("Escolha ao menos um dia da semana."));
    }
    if dias.iter().any(|dia| !(0..=6).contains(dia)) {
        return Err(ErroApi::ruim("Dia da semana inválido."));
    }
    dias.sort_unstable();
    dias.dedup();
    Ok(dias)
}

/// O dia de quem pediu, que perto da meia-noite pode ser outro em outro fuso do Brasil.
fn perto_de_hoje(data: NaiveDate) -> bool {
    (data - hoje()).num_days().abs() <= 1
}

async fn listar(
    State(pool): State<PgPool>,
    Consulta(periodo): Consulta<Periodo>,
) -> Result<Json<Vec<Habito>>, ErroApi> {
    if (periodo.ate - periodo.de).num_days() > MAX_DIAS {
        return Err(ErroApi::ruim("O período pedido é grande demais."));
    }
    let habitos = sqlx::query_as(
        "SELECT h.id, h.nome, h.cor, h.dias_semana, h.inicio, \
         h.arquivado_em IS NOT NULL AS arquivado, \
         ARRAY(SELECT f.data FROM habitos_feitos f \
               WHERE f.habito_id = h.id AND f.data BETWEEN $1 AND $2 ORDER BY f.data) AS feitos \
         FROM habitos h ORDER BY h.id",
    )
    .bind(periodo.de)
    .bind(periodo.ate)
    .fetch_all(&pool)
    .await?;
    Ok(Json(habitos))
}

async fn criar(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<HabitoCriar>,
) -> Result<Json<Value>, ErroApi> {
    let nome = nome_valido(&dados.nome)?;
    let dias = dias_validos(dados.dias_semana)?;
    let inicio = dados
        .inicio
        .filter(|data| perto_de_hoje(*data))
        .unwrap_or_else(hoje);

    let mut transacao = pool.begin().await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let novo: Habito = sqlx::query_as(
        "INSERT INTO habitos (nome, cor, dias_semana, inicio) VALUES ($1, $2, $3, $4) \
         RETURNING id, nome, cor, dias_semana, inicio, FALSE AS arquivado, \
         ARRAY[]::DATE[] AS feitos",
    )
    .bind(nome)
    .bind(dados.cor.como_texto())
    .bind(dias)
    .bind(inicio)
    .fetch_one(&mut *transacao)
    .await?;
    envio.concluir(transacao, novo).await
}

async fn atualizar(
    State(pool): State<PgPool>,
    Path(habito_id): Path<i32>,
    Corpo(dados): Corpo<HabitoAtualizar>,
) -> Result<Json<Value>, ErroApi> {
    let nome = dados.nome.as_deref().map(nome_valido).transpose()?;
    let dias = dados.dias_semana.map(dias_validos).transpose()?;
    let mudou = sqlx::query(
        "UPDATE habitos SET nome = COALESCE($1, nome), cor = COALESCE($2, cor), \
         dias_semana = COALESCE($3, dias_semana), \
         arquivado_em = CASE WHEN $4 THEN COALESCE(arquivado_em, now()) \
                             WHEN NOT $4 THEN NULL ELSE arquivado_em END \
         WHERE id = $5",
    )
    .bind(nome)
    .bind(dados.cor.map(Cor::como_texto))
    .bind(dias)
    .bind(dados.arquivado)
    .bind(habito_id)
    .execute(&pool)
    .await?
    .rows_affected();
    if mudou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE));
    }
    Ok(Json(json!({ "ok": true })))
}

async fn apagar(
    State(pool): State<PgPool>,
    Path(habito_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = sqlx::query("DELETE FROM habitos WHERE id = $1")
        .bind(habito_id)
        .execute(&pool)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE));
    }
    Ok(Json(json!({ "ok": true })))
}

/// Diz como o dia deve ficar, em vez de trocar: o mesmo pedido pode chegar duas vezes.
async fn marcar(
    State(pool): State<PgPool>,
    Path((habito_id, data)): Path<(i32, NaiveDate)>,
    Corpo(Marcacao { feito }): Corpo<Marcacao>,
) -> Result<Json<Value>, ErroApi> {
    if data > hoje() && !perto_de_hoje(data) {
        return Err(ErroApi::ruim("Esse dia ainda não chegou."));
    }
    let gravar = if feito {
        "INSERT INTO habitos_feitos (habito_id, data) SELECT id, $2 FROM alvo ON CONFLICT DO NOTHING"
    } else {
        "DELETE FROM habitos_feitos WHERE habito_id = $1 AND data = $2"
    };
    let existe: bool = sqlx::query_scalar(&format!(
        "WITH alvo AS (SELECT id FROM habitos WHERE id = $1), gravado AS ({gravar}) \
         SELECT EXISTS (SELECT 1 FROM alvo)"
    ))
    .bind(habito_id)
    .bind(data)
    .fetch_one(&pool)
    .await?;
    if !existe {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE));
    }
    Ok(Json(json!({ "ok": true })))
}

#[cfg(test)]
mod testes {
    use chrono::Duration;

    use super::*;

    #[test]
    fn os_dias_ficam_em_ordem_e_sem_repetir() {
        assert_eq!(dias_validos(vec![5, 1, 5, 0]).ok(), Some(vec![0, 1, 5]));
        for dias in [vec![], vec![7], vec![-1, 2]] {
            assert!(dias_validos(dias).is_err());
        }
    }

    #[test]
    fn o_nome_nao_pode_ser_vazio_nem_passar_do_limite() {
        assert_eq!(nome_valido("  Ler  ").ok().as_deref(), Some("Ler"));
        assert!(nome_valido("   ").is_err());
        assert!(nome_valido(&"á".repeat(MAX_LETRAS)).is_ok());
        assert!(nome_valido(&"á".repeat(MAX_LETRAS + 1)).is_err());
    }

    #[test]
    fn aceita_o_dia_vizinho_por_causa_do_fuso() {
        assert!(perto_de_hoje(hoje()));
        assert!(perto_de_hoje(hoje() + Duration::days(1)));
        assert!(perto_de_hoje(hoje() - Duration::days(1)));
        assert!(!perto_de_hoje(hoje() + Duration::days(2)));
    }
}
