use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, put},
};
use chrono::{Datelike, Local, Months, NaiveDate};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{Connection, FromRow, PgConnection, PgPool};

use super::{
    Corpo, Envio, ErroApi, Lancamento, LancamentoDados, LancamentoValidado, TRAVA_DAS_FINANCAS,
    cartao_para_compra, escrever, esperar_a_vez, inserir_lancamento, no_dia, ser_reais,
    validar_lancamento, verdadeiro,
};

const NAO_EXISTE: &str = "Esse recorrente não existe mais.";
const MESES_A_FRENTE: u32 = 24;
const COLUNAS: &str = "r.id, r.tipo, r.descricao, r.valor, r.categoria_id, r.conta_id, \
     r.cartao_id, r.dia, r.inicio, r.fim, r.ativo";

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .route("/api/financas/recorrentes", get(listar).post(criar))
        .route(
            "/api/financas/recorrentes/{recorrente_id}",
            put(atualizar).delete(deletar),
        )
}

#[derive(Serialize, FromRow)]
struct Recorrente {
    id: i32,
    tipo: String,
    descricao: String,
    #[serde(serialize_with = "ser_reais")]
    valor: i64,
    categoria_id: Option<i32>,
    conta_id: Option<i32>,
    cartao_id: Option<i32>,
    dia: i16,
    inicio: NaiveDate,
    fim: Option<NaiveDate>,
    ativo: bool,
}

#[derive(FromRow)]
struct Ativo {
    #[sqlx(flatten)]
    recorrente: Recorrente,
    meses_feitos: Vec<String>,
}

#[derive(Serialize)]
struct RecorrenteNaLista {
    #[serde(flatten)]
    recorrente: Recorrente,
    proxima: Option<NaiveDate>,
    atrasados: i64,
}

#[derive(Deserialize)]
struct RecorrenteDados {
    tipo: String,
    descricao: String,
    valor: f64,
    categoria_id: Option<i32>,
    conta_id: Option<i32>,
    cartao_id: Option<i32>,
    dia: i16,
    inicio: NaiveDate,
    fim: Option<NaiveDate>,
    #[serde(default = "verdadeiro")]
    ativo: bool,
}

struct RecorrenteValidado {
    base: LancamentoValidado,
    dia: i16,
    inicio: NaiveDate,
    fim: Option<NaiveDate>,
    ativo: bool,
}

fn primeiro_dia(data: NaiveDate) -> NaiveDate {
    data.with_day(1).unwrap_or(data)
}

fn ultimo_dia(data: NaiveDate) -> NaiveDate {
    no_dia(primeiro_dia(data), 31)
}

fn chave(data: NaiveDate) -> String {
    data.format("%Y-%m").to_string()
}

fn mes_seguinte(data: NaiveDate) -> NaiveDate {
    primeiro_dia(data)
        .checked_add_months(Months::new(1))
        .unwrap_or(data)
}

fn proximo_inicio(dia: i16, hoje: NaiveDate) -> NaiveDate {
    if no_dia(primeiro_dia(hoje), dia as u32) >= hoje {
        primeiro_dia(hoje)
    } else {
        mes_seguinte(hoje)
    }
}

async fn validar(
    conexao: &mut PgConnection,
    dados: RecorrenteDados,
    hoje: NaiveDate,
) -> Result<RecorrenteValidado, ErroApi> {
    if dados.tipo != "entrada" && dados.tipo != "saida" {
        return Err(ErroApi::ruim("O recorrente é de entrada ou de saída."));
    }
    if !(1..=31).contains(&dados.dia) {
        return Err(ErroApi::ruim("Escolha um dia de 1 a 31."));
    }
    let inicio = primeiro_dia(dados.inicio);
    let fim = dados.fim.map(ultimo_dia);
    if fim.is_some_and(|fim| fim < inicio) {
        return Err(ErroApi::ruim(
            "O último mês não pode vir antes do primeiro.",
        ));
    }
    let base = validar_lancamento(
        conexao,
        LancamentoDados {
            tipo: dados.tipo,
            descricao: dados.descricao,
            valor: dados.valor,
            data: hoje,
            categoria_id: dados.categoria_id,
            conta_id: dados.conta_id,
            conta_destino_id: None,
            cartao_id: dados.cartao_id,
            parcelas: None,
            pago: false,
            observacao: None,
            repetir: false,
        },
    )
    .await?;
    Ok(RecorrenteValidado {
        base,
        dia: dados.dia,
        inicio,
        fim,
        ativo: dados.ativo,
    })
}

async fn a_gerar(
    conexao: &mut PgConnection,
    ate: NaiveDate,
    travar: bool,
) -> Result<(Vec<Ativo>, Vec<(usize, NaiveDate)>), ErroApi> {
    if travar {
        sqlx::query("SELECT id FROM fin_recorrentes WHERE ativo ORDER BY id FOR UPDATE")
            .execute(&mut *conexao)
            .await?;
    }
    let ativos = sqlx::query_as::<_, Ativo>(&format!(
        "SELECT {COLUNAS}, ARRAY(SELECT m.mes::TEXT FROM fin_recorrentes_meses m \
             WHERE m.recorrente_id = r.id) AS meses_feitos \
         FROM fin_recorrentes r \
         LEFT JOIN fin_contas c ON c.id = r.conta_id \
         LEFT JOIN fin_cartoes k ON k.id = r.cartao_id \
         WHERE r.ativo AND r.inicio <= $1 AND ( \
             (r.cartao_id IS NOT NULL AND NOT k.arquivado) \
             OR (r.cartao_id IS NULL AND r.conta_id IS NOT NULL AND NOT c.arquivada)) \
         ORDER BY r.id"
    ))
    .bind(ate)
    .fetch_all(&mut *conexao)
    .await?;
    let mut faltam = Vec::new();
    for (i, ativo) in ativos.iter().enumerate() {
        let r = &ativo.recorrente;
        let ultimo = r.fim.map_or(ate, |fim| fim.min(ate));
        let mut mes = primeiro_dia(r.inicio);
        while mes <= ultimo {
            if !ativo.meses_feitos.contains(&chave(mes)) {
                faltam.push((i, mes));
            }
            let seguinte = mes_seguinte(mes);
            if seguinte <= mes {
                break;
            }
            mes = seguinte;
        }
    }
    Ok((ativos, faltam))
}

pub async fn gerar_previstos(conexao: &mut PgConnection, ate: NaiveDate) -> Result<(), ErroApi> {
    match gerar_e_pagar(conexao, ate).await {
        Err(erro) if erro.banco_parado() => Ok(()),
        resultado => resultado,
    }
}

async fn gerar_e_pagar(conexao: &mut PgConnection, ate: NaiveDate) -> Result<(), ErroApi> {
    let hoje = Local::now().date_naive();
    let limite = hoje
        .checked_add_months(Months::new(MESES_A_FRENTE))
        .unwrap_or(hoje);
    let ate = ultimo_dia(ate.min(limite));

    let (_, faltam) = a_gerar(conexao, ate, false).await?;
    if !faltam.is_empty() {
        let mut transacao = conexao.begin().await?;
        esperar_a_vez(&mut transacao, TRAVA_DAS_FINANCAS).await?;
        let (ativos, faltam) = a_gerar(&mut transacao, ate, true).await?;
        for (i, mes) in faltam {
            gerar_um(&mut transacao, &ativos[i].recorrente, mes, hoje).await?;
        }
        transacao.commit().await?;
    }

    sqlx::query(
        "UPDATE fin_lancamentos SET pago = TRUE WHERE id IN ( \
             SELECT id FROM fin_lancamentos \
             WHERE NOT pago AND cartao_id IS NOT NULL AND data <= $1 FOR UPDATE SKIP LOCKED)",
    )
    .bind(hoje)
    .execute(conexao)
    .await?;
    Ok(())
}

async fn gerar_um(
    conexao: &mut PgConnection,
    r: &Recorrente,
    mes: NaiveDate,
    hoje: NaiveDate,
) -> Result<(), ErroApi> {
    let cartao = match r.cartao_id {
        Some(id) => Some(cartao_para_compra(conexao, id).await?),
        None => None,
    };
    let data = no_dia(mes, r.dia as u32);
    let novo = inserir_lancamento(
        conexao,
        LancamentoValidado {
            tipo: r.tipo.clone(),
            descricao: r.descricao.clone(),
            valor: r.valor,
            data,
            categoria_id: r.categoria_id,
            conta_id: if cartao.is_some() { None } else { r.conta_id },
            conta_destino_id: None,
            cartao,
            parcelas: 1,
            pago: cartao.is_some() && data <= hoje,
            observacao: None,
        },
        &[],
    )
    .await?;
    ligar(conexao, r.id, &chave(mes), novo.id).await
}

async fn ligar(
    conexao: &mut PgConnection,
    recorrente_id: i32,
    mes: &str,
    lancamento_id: i32,
) -> Result<(), ErroApi> {
    sqlx::query("UPDATE fin_lancamentos SET recorrente_id = $1 WHERE id = $2")
        .bind(recorrente_id)
        .bind(lancamento_id)
        .execute(&mut *conexao)
        .await?;
    sqlx::query(
        "INSERT INTO fin_recorrentes_meses (recorrente_id, mes, lancamento_id) \
         VALUES ($1, $2, $3) \
         ON CONFLICT (recorrente_id, mes) DO UPDATE SET lancamento_id = EXCLUDED.lancamento_id",
    )
    .bind(recorrente_id)
    .bind(mes)
    .bind(lancamento_id)
    .execute(&mut *conexao)
    .await?;
    Ok(())
}

pub async fn mes_do_lancamento(
    conexao: &mut PgConnection,
    lancamento_id: i32,
) -> Result<Option<(i32, String)>, ErroApi> {
    let vinculo = sqlx::query_as(
        "SELECT recorrente_id, mes FROM fin_recorrentes_meses WHERE lancamento_id = $1",
    )
    .bind(lancamento_id)
    .fetch_optional(conexao)
    .await?;
    Ok(vinculo)
}

pub async fn religar(
    conexao: &mut PgConnection,
    (recorrente_id, mes): (i32, String),
    lancamento: &mut Lancamento,
) -> Result<(), ErroApi> {
    ligar(conexao, recorrente_id, &mes, lancamento.id).await?;
    lancamento.recorrente_id = Some(recorrente_id);
    acertar_cartao(conexao, lancamento).await
}

async fn acertar_cartao(
    conexao: &mut PgConnection,
    lancamento: &mut Lancamento,
) -> Result<(), ErroApi> {
    if lancamento.cartao_id.is_none() {
        return Ok(());
    }
    lancamento.pago = lancamento.data <= Local::now().date_naive();
    sqlx::query("UPDATE fin_lancamentos SET pago = $1 WHERE id = $2")
        .bind(lancamento.pago)
        .bind(lancamento.id)
        .execute(conexao)
        .await?;
    Ok(())
}

pub async fn repetir_lancamento(
    conexao: &mut PgConnection,
    lancamento: &mut Lancamento,
) -> Result<(), ErroApi> {
    if lancamento.tipo != "entrada" && lancamento.tipo != "saida" {
        return Err(ErroApi::ruim("Só dá para repetir entradas e saídas."));
    }
    if lancamento.parcela_total.is_some() {
        return Err(ErroApi::ruim(
            "Uma compra parcelada não pode se repetir todo mês.",
        ));
    }
    let hoje = Local::now().date_naive();
    let dia = lancamento.data.day() as i16;
    let mes = primeiro_dia(lancamento.data);
    let inicio = if mes >= primeiro_dia(hoje) {
        mes
    } else {
        proximo_inicio(dia, hoje)
    };
    let id: i32 = sqlx::query_scalar(
        "INSERT INTO fin_recorrentes \
         (tipo, descricao, valor, categoria_id, conta_id, cartao_id, dia, inicio) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
    )
    .bind(&lancamento.tipo)
    .bind(&lancamento.descricao)
    .bind(lancamento.valor)
    .bind(lancamento.categoria_id)
    .bind(lancamento.conta_id)
    .bind(lancamento.cartao_id)
    .bind(dia)
    .bind(inicio)
    .fetch_one(&mut *conexao)
    .await?;
    religar(conexao, (id, chave(mes)), lancamento).await
}

async fn apagar_previstos(conexao: &mut PgConnection, ids: &[i32]) -> Result<(), ErroApi> {
    sqlx::query("DELETE FROM fin_recorrentes_meses WHERE lancamento_id = ANY($1)")
        .bind(ids)
        .execute(&mut *conexao)
        .await?;
    sqlx::query("DELETE FROM fin_lancamentos WHERE id = ANY($1) AND NOT pago")
        .bind(ids)
        .execute(&mut *conexao)
        .await?;
    Ok(())
}

async fn apagar_futuros(
    conexao: &mut PgConnection,
    recorrentes: &[i32],
    hoje: NaiveDate,
) -> Result<(), ErroApi> {
    let ids: Vec<i32> = sqlx::query_scalar(
        "SELECT l.id FROM fin_recorrentes_meses m \
         JOIN fin_lancamentos l ON l.id = m.lancamento_id \
         WHERE m.recorrente_id = ANY($1) AND NOT l.pago AND l.data >= $2 AND m.mes >= $3",
    )
    .bind(recorrentes)
    .bind(hoje)
    .bind(chave(hoje))
    .fetch_all(&mut *conexao)
    .await?;
    apagar_previstos(conexao, &ids).await
}

async fn pular_ate(
    conexao: &mut PgConnection,
    recorrente_id: i32,
    inicio: NaiveDate,
    ate: NaiveDate,
) -> Result<(), ErroApi> {
    let mut meses = Vec::new();
    let mut mes = primeiro_dia(inicio);
    while mes < ate {
        meses.push(chave(mes));
        let seguinte = mes_seguinte(mes);
        if seguinte <= mes {
            break;
        }
        mes = seguinte;
    }
    sqlx::query(
        "INSERT INTO fin_recorrentes_meses (recorrente_id, mes) \
         SELECT $1, mes FROM UNNEST($2::VARCHAR[]) AS mes ON CONFLICT DO NOTHING",
    )
    .bind(recorrente_id)
    .bind(&meses)
    .execute(conexao)
    .await?;
    Ok(())
}

#[derive(Clone, Copy)]
pub enum Lugar {
    Conta(i32),
    Cartao(i32),
}

impl Lugar {
    fn coluna(self) -> (&'static str, i32) {
        match self {
            Lugar::Conta(id) => ("conta_id", id),
            Lugar::Cartao(id) => ("cartao_id", id),
        }
    }
}

pub async fn travar_do_lugar(conexao: &mut PgConnection, lugar: Lugar) -> Result<(), ErroApi> {
    let (coluna, id) = lugar.coluna();
    sqlx::query(&format!(
        "SELECT id FROM fin_recorrentes WHERE {coluna} = $1 ORDER BY id FOR UPDATE"
    ))
    .bind(id)
    .execute(conexao)
    .await?;
    Ok(())
}

pub async fn mudou_arquivo(
    conexao: &mut PgConnection,
    lugar: Lugar,
    arquivado: bool,
) -> Result<(), ErroApi> {
    let (coluna, id) = lugar.coluna();
    let hoje = Local::now().date_naive();
    let recorrentes: Vec<(i32, i16, NaiveDate)> = sqlx::query_as(&format!(
        "SELECT id, dia, inicio FROM fin_recorrentes WHERE {coluna} = $1 ORDER BY id"
    ))
    .bind(id)
    .fetch_all(&mut *conexao)
    .await?;
    if arquivado {
        let ids: Vec<i32> = recorrentes.iter().map(|r| r.0).collect();
        return apagar_futuros(conexao, &ids, hoje).await;
    }
    for (id, dia, inicio) in recorrentes {
        pular_ate(conexao, id, inicio, proximo_inicio(dia, hoje)).await?;
    }
    Ok(())
}

pub async fn usa_lugar(conexao: &mut PgConnection, lugar: Lugar) -> Result<bool, ErroApi> {
    let (coluna, id) = lugar.coluna();
    let usado = sqlx::query(&format!(
        "SELECT 1 FROM fin_recorrentes WHERE {coluna} = $1 LIMIT 1"
    ))
    .bind(id)
    .fetch_optional(conexao)
    .await?;
    Ok(usado.is_some())
}

async fn listar(State(pool): State<PgPool>) -> Result<Json<Vec<RecorrenteNaLista>>, ErroApi> {
    let hoje = Local::now().date_naive();
    let mut conexao = pool.acquire().await?;
    gerar_previstos(&mut conexao, mes_seguinte(hoje)).await?;
    let recorrentes = sqlx::query_as::<_, Recorrente>(&format!(
        "SELECT {COLUNAS} FROM fin_recorrentes r ORDER BY r.ativo DESC, r.dia, r.id"
    ))
    .fetch_all(&mut *conexao)
    .await?;
    let abertos: Vec<(i32, Option<NaiveDate>, i64)> = sqlx::query_as(
        "SELECT recorrente_id, MIN(data) FILTER (WHERE data >= $1), \
         COUNT(*) FILTER (WHERE data < $1) \
         FROM fin_lancamentos WHERE recorrente_id IS NOT NULL AND NOT pago GROUP BY recorrente_id",
    )
    .bind(hoje)
    .fetch_all(&mut *conexao)
    .await?;
    let lista = recorrentes
        .into_iter()
        .map(|recorrente| {
            let aberto = abertos.iter().find(|a| a.0 == recorrente.id);
            let comeca_depois = recorrente.ativo && recorrente.inicio > hoje;
            RecorrenteNaLista {
                proxima: aberto.and_then(|a| a.1).or_else(|| {
                    comeca_depois.then(|| no_dia(recorrente.inicio, recorrente.dia as u32))
                }),
                atrasados: aberto.map_or(0, |a| a.2),
                recorrente,
            }
        })
        .collect();
    Ok(Json(lista))
}

async fn criar(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<RecorrenteDados>,
) -> Result<Json<Value>, ErroApi> {
    let hoje = Local::now().date_naive();
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let r = validar(&mut transacao, dados, hoje).await?;
    if r.inicio < primeiro_dia(hoje) {
        return Err(ErroApi::ruim("Comece neste mês ou depois."));
    }
    let novo = sqlx::query_as::<_, Recorrente>(&format!(
        "INSERT INTO fin_recorrentes AS r \
         (tipo, descricao, valor, categoria_id, conta_id, cartao_id, dia, inicio, fim, ativo) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING {COLUNAS}"
    ))
    .bind(r.base.tipo)
    .bind(r.base.descricao)
    .bind(r.base.valor)
    .bind(r.base.categoria_id)
    .bind(r.base.conta_id)
    .bind(r.base.cartao.map(|c| c.id))
    .bind(r.dia)
    .bind(r.inicio)
    .bind(r.fim)
    .bind(r.ativo)
    .fetch_one(&mut *transacao)
    .await?;
    envio.concluir(transacao, novo).await
}

async fn travar(conexao: &mut PgConnection, id: i32) -> Result<Recorrente, ErroApi> {
    sqlx::query_as::<_, Recorrente>(&format!(
        "SELECT {COLUNAS} FROM fin_recorrentes r WHERE r.id = $1 FOR UPDATE"
    ))
    .bind(id)
    .fetch_optional(conexao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE))
}

async fn atualizar(
    State(pool): State<PgPool>,
    Path(recorrente_id): Path<i32>,
    Corpo(dados): Corpo<RecorrenteDados>,
) -> Result<Json<Recorrente>, ErroApi> {
    let hoje = Local::now().date_naive();
    gerar_previstos(&mut *pool.acquire().await?, hoje).await?;
    let mut transacao = escrever(&pool).await?;
    let antes = travar(&mut transacao, recorrente_id).await?;
    let r = validar(&mut transacao, dados, hoje).await?;
    if r.inicio < primeiro_dia(hoje) && r.inicio != primeiro_dia(antes.inicio) {
        return Err(ErroApi::ruim("Comece neste mês ou depois."));
    }
    let lugar_parado: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM fin_contas WHERE id = $1 AND arquivada) \
         OR EXISTS (SELECT 1 FROM fin_cartoes WHERE id = $2 AND arquivado)",
    )
    .bind(antes.conta_id)
    .bind(antes.cartao_id)
    .fetch_one(&mut *transacao)
    .await?;
    let estava_parado =
        !antes.ativo || lugar_parado || antes.fim.is_some_and(|fim| fim < primeiro_dia(hoje));
    let novo = sqlx::query_as::<_, Recorrente>(&format!(
        "UPDATE fin_recorrentes AS r SET tipo = $1, descricao = $2, valor = $3, categoria_id = $4, \
         conta_id = $5, cartao_id = $6, dia = $7, inicio = $8, fim = $9, ativo = $10 \
         WHERE r.id = $11 RETURNING {COLUNAS}"
    ))
    .bind(r.base.tipo)
    .bind(r.base.descricao)
    .bind(r.base.valor)
    .bind(r.base.categoria_id)
    .bind(r.base.conta_id)
    .bind(r.base.cartao.map(|c| c.id))
    .bind(r.dia)
    .bind(r.inicio)
    .bind(r.fim)
    .bind(r.ativo)
    .bind(recorrente_id)
    .fetch_one(&mut *transacao)
    .await?;
    if !r.ativo || estava_parado {
        apagar_futuros(&mut transacao, &[recorrente_id], hoje).await?;
        if r.ativo {
            let volta = proximo_inicio(r.dia, hoje);
            pular_ate(&mut transacao, recorrente_id, r.inicio, volta).await?;
        }
    } else {
        let ids: Vec<i32> = sqlx::query_scalar(
            "SELECT l.id FROM fin_recorrentes_meses m \
             JOIN fin_lancamentos l ON l.id = m.lancamento_id \
             WHERE m.recorrente_id = $1 AND NOT l.pago AND m.mes >= $2",
        )
        .bind(recorrente_id)
        .bind(chave(hoje))
        .fetch_all(&mut *transacao)
        .await?;
        apagar_previstos(&mut transacao, &ids).await?;
        let mes_atual = primeiro_dia(hoje);
        pular_ate(&mut transacao, recorrente_id, r.inicio, mes_atual).await?;
    }
    transacao.commit().await?;
    Ok(Json(novo))
}

async fn deletar(
    State(pool): State<PgPool>,
    Path(recorrente_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let hoje = Local::now().date_naive();
    let mut transacao = escrever(&pool).await?;
    travar(&mut transacao, recorrente_id).await?;
    apagar_futuros(&mut transacao, &[recorrente_id], hoje).await?;
    sqlx::query("DELETE FROM fin_recorrentes WHERE id = $1")
        .bind(recorrente_id)
        .execute(&mut *transacao)
        .await?;
    transacao.commit().await?;
    Ok(Json(json!({"mensagem": "Recorrente apagado."})))
}
