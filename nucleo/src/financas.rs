use std::collections::HashSet;

use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{delete, get, post, put},
};
use chrono::{Datelike, Months, NaiveDate};
use serde::{Deserialize, Serialize, Serializer};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection, PgPool, Postgres, Transaction};

use super::{
    comum::{Consulta, Corpo, ErroApi, esperar_a_vez},
    envio::Envio,
    hoje::hoje,
};

mod recorrentes;
#[cfg(test)]
mod testes;

use recorrentes::{Lugar, gerar_previstos, mes_seguinte};

const NAO_EXISTE_CONTA: &str = "Essa conta não existe mais.";
const NAO_EXISTE_CATEGORIA: &str = "Essa categoria não existe mais.";
const NAO_EXISTE_LANCAMENTO: &str = "Esse lançamento não existe mais.";
const NAO_EXISTE_CARTAO: &str = "Esse cartão não existe mais.";
const MAXIMO_PARCELAS: i16 = 48;
const TRAVA_DAS_FINANCAS: i64 = 7_403_301;

const CORES: &[&str] = &[
    "azul", "verde", "roxo", "rosa", "laranja", "amarelo", "vermelho", "cinza",
];
const TIPOS_CONTA: &[&str] = &["corrente", "poupanca", "carteira", "investimento"];
const TIPOS_DIA_A_DIA: &[&str] = &["corrente", "carteira"];
const ICONES: &[&str] = &[
    "talheres", "carrinho", "onibus", "carro", "casa", "recibo", "lazer", "saude", "estudo",
    "igreja", "pessoa", "maleta", "notebook", "presente", "viagem", "pet", "roupa", "celular",
    "porquinho", "circulo",
];
// Um bilhão de reais, em centavos.
const VALOR_MAXIMO: i64 = 100_000_000_000;

const COLUNAS_LANCAMENTO: &str = "id, tipo, descricao, valor, data, categoria_id, conta_id, \
     conta_destino_id, cartao_id, fatura_mes, parcela_num, parcela_total, grupo_parcela, \
     recorrente_id, meta_id, pago, observacao";

pub fn rotas() -> Router<PgPool> {
    Router::new()
        .merge(recorrentes::rotas())
        .route(
            "/api/financas/contas",
            get(listar_contas).post(criar_conta),
        )
        .route(
            "/api/financas/contas/{conta_id}",
            put(atualizar_conta).delete(deletar_conta),
        )
        .route(
            "/api/financas/categorias",
            get(listar_categorias).post(criar_categoria),
        )
        .route(
            "/api/financas/categorias/{categoria_id}",
            put(atualizar_categoria).delete(deletar_categoria),
        )
        .route(
            "/api/financas/lancamentos",
            get(listar_lancamentos).post(criar_lancamento),
        )
        .route(
            "/api/financas/lancamentos/{lancamento_id}",
            put(atualizar_lancamento).delete(deletar_lancamento),
        )
        .route(
            "/api/financas/lancamentos/{lancamento_id}/pagar",
            put(pagar_lancamento),
        )
        .route(
            "/api/financas/lancamentos/{lancamento_id}/compra",
            get(ver_compra),
        )
        .route(
            "/api/financas/cartoes",
            get(listar_cartoes).post(criar_cartao),
        )
        .route(
            "/api/financas/cartoes/{cartao_id}",
            put(atualizar_cartao).delete(deletar_cartao),
        )
        .route("/api/financas/cartoes/{cartao_id}/fatura", get(ver_fatura))
        .route(
            "/api/financas/cartoes/{cartao_id}/fatura/pagar",
            post(pagar_fatura),
        )
        .route("/api/financas/lancamentos/lote", post(lancamentos_em_lote))
        .route(
            "/api/financas/orcamentos",
            get(listar_orcamentos).put(definir_orcamento),
        )
        .route(
            "/api/financas/orcamentos/{categoria_id}",
            delete(remover_orcamento),
        )
        .route("/api/financas/relatorio", get(relatorio))
        .route("/api/financas/resumo", get(resumo))
        .route("/api/financas/metas", get(listar_metas).post(criar_meta))
        .route(
            "/api/financas/metas/{meta_id}",
            put(atualizar_meta).delete(deletar_meta),
        )
        .route(
            "/api/financas/metas/{meta_id}/movimentos",
            get(listar_movimentos).post(criar_movimento),
        )
        .route(
            "/api/financas/movimentos-meta/{movimento_id}",
            delete(deletar_movimento),
        )
}

/// Quem grava nas Finanças espera a vez. Assim, dois PCs mudando a mesma compra ou o mesmo
/// recorrente não duplicam nada nem travam um ao outro.
async fn escrever(pool: &PgPool) -> Result<Transaction<'static, Postgres>, ErroApi> {
    let mut transacao = pool.begin().await?;
    esperar_a_vez(&mut transacao, TRAVA_DAS_FINANCAS).await?;
    Ok(transacao)
}

fn reais(centavos: i64) -> f64 {
    centavos as f64 / 100.0
}

fn ser_reais<S: Serializer>(centavos: &i64, s: S) -> Result<S::Ok, S::Error> {
    s.serialize_f64(reais(*centavos))
}

fn ser_reais_opcional<S: Serializer>(centavos: &Option<i64>, s: S) -> Result<S::Ok, S::Error> {
    match centavos {
        Some(c) => s.serialize_f64(reais(*c)),
        None => s.serialize_none(),
    }
}

fn em_centavos(valor: f64) -> Result<i64, ErroApi> {
    if !valor.is_finite() {
        return Err(ErroApi::ruim("Valor inválido."));
    }
    let centavos = (valor * 100.0).round();
    if centavos.abs() > VALOR_MAXIMO as f64 {
        return Err(ErroApi::ruim("Valor alto demais."));
    }
    Ok(centavos as i64)
}

fn valor_positivo(valor: f64) -> Result<i64, ErroApi> {
    let centavos = em_centavos(valor)?;
    if centavos <= 0 {
        return Err(ErroApi::ruim("Informe um valor maior que zero."));
    }
    Ok(centavos)
}

fn texto(valor: &str, maximo: usize, vazio: &str, longo: &str) -> Result<String, ErroApi> {
    let valor = valor.trim();
    if valor.is_empty() {
        return Err(ErroApi::ruim(vazio));
    }
    if valor.chars().count() > maximo {
        return Err(ErroApi::ruim(longo));
    }
    Ok(valor.to_string())
}

fn uma_das(valor: &str, opcoes: &[&str], erro: &str) -> Result<(), ErroApi> {
    if opcoes.contains(&valor) {
        Ok(())
    } else {
        Err(ErroApi::ruim(erro))
    }
}

fn intervalo_do_mes(mes: Option<&str>) -> Result<(String, NaiveDate, NaiveDate), ErroApi> {
    let hoje = hoje();
    let inicio = match mes {
        Some(texto) => NaiveDate::parse_from_str(&format!("{}-01", texto.trim()), "%Y-%m-%d")
            .map_err(|_| ErroApi::ruim("Mês inválido. Use o formato 2026-12."))?,
        None => hoje.with_day(1).unwrap_or(hoje),
    };
    let fim = inicio
        .checked_add_months(chrono::Months::new(1))
        .and_then(|seguinte| seguinte.pred_opt())
        .ok_or_else(|| ErroApi::ruim("Mês inválido."))?;
    Ok((inicio.format("%Y-%m").to_string(), inicio, fim))
}

fn padrao_tipo_conta() -> String {
    "corrente".to_string()
}

fn padrao_cor() -> String {
    "cinza".to_string()
}

fn padrao_icone() -> String {
    "circulo".to_string()
}

fn verdadeiro() -> bool {
    true
}

#[derive(Serialize, FromRow)]
struct Conta {
    id: i32,
    nome: String,
    tipo: String,
    cor: String,
    #[serde(serialize_with = "ser_reais")]
    saldo_inicial: i64,
    arquivada: bool,
}

#[derive(Deserialize)]
struct ContaDados {
    nome: String,
    #[serde(default = "padrao_tipo_conta")]
    tipo: String,
    #[serde(default = "padrao_cor")]
    cor: String,
    #[serde(default)]
    saldo_inicial: f64,
    #[serde(default)]
    arquivada: bool,
}

struct ContaValidada {
    nome: String,
    tipo: String,
    cor: String,
    saldo_inicial: i64,
    arquivada: bool,
}

fn validar_conta(dados: ContaDados) -> Result<ContaValidada, ErroApi> {
    let nome = texto(
        &dados.nome,
        60,
        "Dê um nome para a conta.",
        "O nome da conta pode ter no máximo 60 letras.",
    )?;
    uma_das(&dados.tipo, TIPOS_CONTA, "Tipo de conta inválido.")?;
    uma_das(&dados.cor, CORES, "Cor inválida.")?;
    Ok(ContaValidada {
        nome,
        tipo: dados.tipo,
        cor: dados.cor,
        saldo_inicial: em_centavos(dados.saldo_inicial)?,
        arquivada: dados.arquivada,
    })
}

#[derive(Serialize, FromRow)]
struct Categoria {
    id: i32,
    nome: String,
    tipo: String,
    cor: String,
    icone: String,
    arquivada: bool,
}

#[derive(Deserialize)]
struct CategoriaDados {
    nome: String,
    tipo: String,
    #[serde(default = "padrao_cor")]
    cor: String,
    #[serde(default = "padrao_icone")]
    icone: String,
    #[serde(default)]
    arquivada: bool,
}

fn validar_categoria(dados: &CategoriaDados) -> Result<String, ErroApi> {
    let nome = texto(
        &dados.nome,
        40,
        "Dê um nome para a categoria.",
        "O nome da categoria pode ter no máximo 40 letras.",
    )?;
    uma_das(&dados.tipo, &["entrada", "saida"], "A categoria é de entrada ou de saída.")?;
    uma_das(&dados.cor, CORES, "Cor inválida.")?;
    uma_das(&dados.icone, ICONES, "Ícone inválido.")?;
    Ok(nome)
}

#[derive(Serialize, FromRow)]
struct Lancamento {
    id: i32,
    tipo: String,
    descricao: String,
    #[serde(serialize_with = "ser_reais")]
    valor: i64,
    data: NaiveDate,
    categoria_id: Option<i32>,
    conta_id: Option<i32>,
    conta_destino_id: Option<i32>,
    cartao_id: Option<i32>,
    fatura_mes: Option<String>,
    parcela_num: Option<i16>,
    parcela_total: Option<i16>,
    grupo_parcela: Option<i32>,
    recorrente_id: Option<i32>,
    meta_id: Option<i32>,
    pago: bool,
    observacao: Option<String>,
}

#[derive(Deserialize)]
struct LancamentoDados {
    tipo: String,
    #[serde(default)]
    descricao: String,
    valor: f64,
    data: NaiveDate,
    categoria_id: Option<i32>,
    conta_id: Option<i32>,
    conta_destino_id: Option<i32>,
    cartao_id: Option<i32>,
    parcelas: Option<i16>,
    #[serde(default = "verdadeiro")]
    pago: bool,
    observacao: Option<String>,
    #[serde(default)]
    repetir: bool,
}

#[derive(Clone, Copy)]
struct CartaoUsado {
    id: i32,
    fechamento: u32,
    vencimento: u32,
}

struct LancamentoValidado {
    tipo: String,
    descricao: String,
    valor: i64,
    data: NaiveDate,
    categoria_id: Option<i32>,
    conta_id: Option<i32>,
    conta_destino_id: Option<i32>,
    cartao: Option<CartaoUsado>,
    parcelas: i16,
    pago: bool,
    observacao: Option<String>,
}

async fn conta_existe(conexao: &mut PgConnection, id: i32) -> Result<(), ErroApi> {
    let existe = sqlx::query("SELECT 1 FROM fin_contas WHERE id = $1")
        .bind(id)
        .fetch_optional(conexao)
        .await?;
    if existe.is_none() {
        return Err(ErroApi::ruim(NAO_EXISTE_CONTA));
    }
    Ok(())
}

/// `cartao_atual` é o cartão que a compra já usa: ele continua valendo mesmo arquivado.
async fn validar_lancamento(
    conexao: &mut PgConnection,
    dados: LancamentoDados,
    cartao_atual: Option<i32>,
) -> Result<LancamentoValidado, ErroApi> {
    let valor = valor_positivo(dados.valor)?;
    let parcelas = dados.parcelas.unwrap_or(1);
    if !(1..=MAXIMO_PARCELAS).contains(&parcelas) {
        return Err(ErroApi::ruim("Escolha de 1 a 48 parcelas."));
    }
    let cartao = match dados.cartao_id {
        Some(id) => {
            if dados.tipo != "saida" {
                return Err(ErroApi::ruim("No cartão só dá para lançar gastos."));
            }
            Some(cartao_para_compra(conexao, id, cartao_atual).await?)
        }
        None => None,
    };
    if parcelas > 1 && cartao.is_none() {
        return Err(ErroApi::ruim("Só dá para parcelar no cartão."));
    }
    if valor < i64::from(parcelas) {
        return Err(ErroApi::ruim("O valor é pequeno demais para tantas parcelas."));
    }
    let conta_id = if cartao.is_some() {
        None
    } else {
        let id = dados
            .conta_id
            .ok_or_else(|| ErroApi::ruim("Escolha a conta."))?;
        conta_existe(conexao, id).await?;
        Some(id)
    };

    let (descricao, categoria_id, conta_destino_id) = match dados.tipo.as_str() {
        "entrada" | "saida" => {
            let descricao = texto(
                &dados.descricao,
                120,
                "Descreva o lançamento.",
                "A descrição pode ter no máximo 120 letras.",
            )?;
            if let Some(id) = dados.categoria_id {
                let tipo: Option<String> =
                    sqlx::query_scalar("SELECT tipo FROM fin_categorias WHERE id = $1")
                        .bind(id)
                        .fetch_optional(&mut *conexao)
                        .await?;
                match tipo {
                    None => return Err(ErroApi::ruim(NAO_EXISTE_CATEGORIA)),
                    Some(tipo) if tipo != dados.tipo => {
                        return Err(ErroApi::ruim(if tipo == "entrada" {
                            "Essa categoria é de entrada."
                        } else {
                            "Essa categoria é de saída."
                        }));
                    }
                    Some(_) => {}
                }
            }
            (descricao, dados.categoria_id, None)
        }
        "transferencia" => {
            let destino = dados
                .conta_destino_id
                .ok_or_else(|| ErroApi::ruim("Escolha a conta de destino."))?;
            if Some(destino) == conta_id {
                return Err(ErroApi::ruim("Escolha contas diferentes."));
            }
            conta_existe(conexao, destino).await?;
            let descricao = if dados.descricao.trim().is_empty() {
                "Transferência".to_string()
            } else {
                texto(
                    &dados.descricao,
                    120,
                    "",
                    "A descrição pode ter no máximo 120 letras.",
                )?
            };
            (descricao, None, Some(destino))
        }
        _ => return Err(ErroApi::ruim("Tipo de lançamento inválido.")),
    };

    let observacao = dados
        .observacao
        .map(|texto| texto.trim().to_string())
        .filter(|texto| !texto.is_empty());

    Ok(LancamentoValidado {
        tipo: dados.tipo,
        descricao,
        valor,
        data: dados.data,
        categoria_id,
        conta_id,
        conta_destino_id,
        cartao,
        parcelas,
        pago: cartao.is_some() || dados.pago,
        observacao,
    })
}

async fn cartao_para_compra(
    conexao: &mut PgConnection,
    id: i32,
    cartao_atual: Option<i32>,
) -> Result<CartaoUsado, ErroApi> {
    let linha: Option<(i16, i16, bool)> = sqlx::query_as(
        "SELECT dia_fechamento, dia_vencimento, arquivado FROM fin_cartoes WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(conexao)
    .await?;
    let (fechamento, vencimento, arquivado) =
        linha.ok_or_else(|| ErroApi::ruim(NAO_EXISTE_CARTAO))?;
    if arquivado && cartao_atual != Some(id) {
        return Err(ErroApi::ruim("Esse cartão está arquivado."));
    }
    Ok(CartaoUsado {
        id,
        fechamento: fechamento as u32,
        vencimento: vencimento as u32,
    })
}

#[derive(FromRow)]
struct ParcelaAntiga {
    id: i32,
    data: NaiveDate,
    cartao_id: Option<i32>,
    fatura_mes: Option<String>,
    parcela_num: Option<i16>,
}

/// `antigas` são as parcelas que o lançamento tinha. Manter os números delas evita que outro PC,
/// com a tela antiga, receba "não existe mais". As faturas também ficam, se a compra continua no
/// mesmo cartão e na mesma data: os dias do cartão podem ter mudado depois dela.
async fn inserir_lancamento(
    conexao: &mut PgConnection,
    l: LancamentoValidado,
    antigas: &[ParcelaAntiga],
) -> Result<Lancamento, ErroApi> {
    let sql = format!(
        "INSERT INTO fin_lancamentos \
         (tipo, descricao, valor, data, categoria_id, conta_id, conta_destino_id, cartao_id, \
          fatura_mes, parcela_num, parcela_total, grupo_parcela, pago, observacao, id) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, \
          COALESCE($15, nextval(pg_get_serial_sequence('fin_lancamentos', 'id')))) \
         RETURNING {COLUNAS_LANCAMENTO}"
    );
    let Some(cartao) = l.cartao else {
        let novo = sqlx::query_as::<_, Lancamento>(&sql)
            .bind(&l.tipo)
            .bind(&l.descricao)
            .bind(l.valor)
            .bind(l.data)
            .bind(l.categoria_id)
            .bind(l.conta_id)
            .bind(l.conta_destino_id)
            .bind(None::<i32>)
            .bind(None::<String>)
            .bind(None::<i16>)
            .bind(None::<i16>)
            .bind(None::<i32>)
            .bind(l.pago)
            .bind(&l.observacao)
            .bind(antigas.first().map(|p| p.id))
            .fetch_one(conexao)
            .await?;
        return Ok(novo);
    };

    let total = l.parcelas;
    let base = l.valor / i64::from(total);
    let resto = l.valor - base * i64::from(total);
    let mesma_compra = antigas
        .first()
        .is_some_and(|p| p.cartao_id == Some(cartao.id) && p.data == l.data);
    let mut anterior: Option<NaiveDate> = None;
    let mut primeira: Option<Lancamento> = None;
    for i in 0..total {
        let deslocamento = Months::new(i as u32);
        let data = l.data.checked_add_months(deslocamento).unwrap_or(l.data);
        let antiga = antigas.get(i as usize);
        let fatura = antiga
            .filter(|_| mesma_compra)
            .and_then(|p| inicio_do_mes(p.fatura_mes.as_deref()?))
            .filter(|mes| anterior.is_none_or(|a| *mes > a))
            .unwrap_or_else(|| match anterior {
                Some(mes) => mes_seguinte(mes),
                None => mes_da_fatura(l.data, cartao.fechamento, cartao.vencimento),
            });
        anterior = Some(fatura);
        let (numero, de) = if total > 1 {
            (Some(i + 1), Some(total))
        } else {
            (None, None)
        };
        let nova = sqlx::query_as::<_, Lancamento>(&sql)
            .bind(&l.tipo)
            .bind(&l.descricao)
            .bind(base + if i == 0 { resto } else { 0 })
            .bind(data)
            .bind(l.categoria_id)
            .bind(None::<i32>)
            .bind(None::<i32>)
            .bind(cartao.id)
            .bind(fatura.format("%Y-%m").to_string())
            .bind(numero)
            .bind(de)
            .bind(primeira.as_ref().map(|p| p.id))
            .bind(l.pago)
            .bind(&l.observacao)
            .bind(antiga.map(|p| p.id))
            .fetch_one(&mut *conexao)
            .await?;
        if primeira.is_none() {
            primeira = Some(nova);
        }
    }
    let mut primeira = primeira.ok_or_else(|| ErroApi::ruim("Nenhuma parcela criada."))?;
    if total > 1 {
        sqlx::query("UPDATE fin_lancamentos SET grupo_parcela = $1 WHERE id = $1")
            .bind(primeira.id)
            .execute(&mut *conexao)
            .await?;
        primeira.grupo_parcela = Some(primeira.id);
    }
    Ok(primeira)
}

async fn apagar_compra(
    conexao: &mut PgConnection,
    atual: &Lancamento,
) -> Result<Vec<ParcelaAntiga>, ErroApi> {
    let mut parcelas = sqlx::query_as::<_, ParcelaAntiga>(
        "DELETE FROM fin_lancamentos WHERE id = $1 OR grupo_parcela = $2 \
         RETURNING id, data, cartao_id, fatura_mes, parcela_num",
    )
    .bind(atual.id)
    .bind(atual.grupo_parcela)
    .fetch_all(conexao)
    .await?;
    parcelas.sort_unstable_by_key(|p| (p.parcela_num, p.id));
    Ok(parcelas)
}

#[derive(Deserialize)]
struct FiltroMes {
    mes: Option<String>,
}

#[derive(Deserialize)]
struct PagarDados {
    pago: bool,
    valor: Option<f64>,
    data: Option<NaiveDate>,
    conta_id: Option<i32>,
}

async fn listar_contas(State(pool): State<PgPool>) -> Result<Json<Vec<Conta>>, ErroApi> {
    let contas = sqlx::query_as::<_, Conta>(
        "SELECT id, nome, tipo, cor, saldo_inicial, arquivada FROM fin_contas \
         ORDER BY arquivada ASC, id ASC",
    )
    .fetch_all(&pool)
    .await?;
    Ok(Json(contas))
}

async fn criar_conta(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<ContaDados>,
) -> Result<Json<Value>, ErroApi> {
    let c = validar_conta(dados)?;
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let conta = sqlx::query_as::<_, Conta>(
        "INSERT INTO fin_contas (nome, tipo, cor, saldo_inicial, arquivada) \
         VALUES ($1, $2, $3, $4, $5) \
         RETURNING id, nome, tipo, cor, saldo_inicial, arquivada",
    )
    .bind(c.nome)
    .bind(c.tipo)
    .bind(c.cor)
    .bind(c.saldo_inicial)
    .bind(c.arquivada)
    .fetch_one(&mut *transacao)
    .await?;
    envio.concluir(transacao, conta).await
}

async fn atualizar_conta(
    State(pool): State<PgPool>,
    Path(conta_id): Path<i32>,
    Corpo(dados): Corpo<ContaDados>,
) -> Result<Json<Conta>, ErroApi> {
    let c = validar_conta(dados)?;
    let mut transacao = escrever(&pool).await?;
    recorrentes::travar_do_lugar(&mut transacao, Lugar::Conta(conta_id)).await?;
    let arquivada: bool =
        sqlx::query_scalar("SELECT arquivada FROM fin_contas WHERE id = $1 FOR UPDATE")
            .bind(conta_id)
            .fetch_optional(&mut *transacao)
            .await?
            .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_CONTA))?;
    let conta = sqlx::query_as::<_, Conta>(
        "UPDATE fin_contas SET nome = $1, tipo = $2, cor = $3, saldo_inicial = $4, arquivada = $5 \
         WHERE id = $6 RETURNING id, nome, tipo, cor, saldo_inicial, arquivada",
    )
    .bind(c.nome)
    .bind(c.tipo)
    .bind(c.cor)
    .bind(c.saldo_inicial)
    .bind(c.arquivada)
    .bind(conta_id)
    .fetch_one(&mut *transacao)
    .await?;
    if conta.arquivada != arquivada {
        recorrentes::mudou_arquivo(&mut transacao, Lugar::Conta(conta_id), conta.arquivada).await?;
    }
    transacao.commit().await?;
    Ok(Json(conta))
}

async fn deletar_conta(
    State(pool): State<PgPool>,
    Path(conta_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    let usada = sqlx::query(
        "SELECT 1 FROM fin_lancamentos WHERE conta_id = $1 OR conta_destino_id = $1 LIMIT 1",
    )
    .bind(conta_id)
    .fetch_optional(&mut *transacao)
    .await?;
    if usada.is_some() {
        return Err(ErroApi::ruim(
            "Essa conta tem lançamentos. Arquive a conta para escondê-la sem perder o histórico.",
        ));
    }
    if recorrentes::usa_lugar(&mut transacao, Lugar::Conta(conta_id)).await? {
        return Err(ErroApi::ruim(
            "Essa conta é usada em um recorrente. Troque a conta dele antes de apagar.",
        ));
    }
    let apagou = sqlx::query("DELETE FROM fin_contas WHERE id = $1")
        .bind(conta_id)
        .execute(&mut *transacao)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_CONTA));
    }
    transacao.commit().await?;
    Ok(Json(json!({"mensagem": "Conta apagada."})))
}

async fn listar_categorias(State(pool): State<PgPool>) -> Result<Json<Vec<Categoria>>, ErroApi> {
    let categorias = sqlx::query_as::<_, Categoria>(
        "SELECT id, nome, tipo, cor, icone, arquivada FROM fin_categorias \
         ORDER BY tipo DESC, nome COLLATE \"pt-BR-x-icu\" ASC, id ASC",
    )
    .fetch_all(&pool)
    .await?;
    Ok(Json(categorias))
}

async fn criar_categoria(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<CategoriaDados>,
) -> Result<Json<Value>, ErroApi> {
    let nome = validar_categoria(&dados)?;
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let categoria = sqlx::query_as::<_, Categoria>(
        "INSERT INTO fin_categorias (nome, tipo, cor, icone, arquivada) \
         VALUES ($1, $2, $3, $4, $5) RETURNING id, nome, tipo, cor, icone, arquivada",
    )
    .bind(nome)
    .bind(dados.tipo)
    .bind(dados.cor)
    .bind(dados.icone)
    .bind(dados.arquivada)
    .fetch_one(&mut *transacao)
    .await?;
    envio.concluir(transacao, categoria).await
}

async fn atualizar_categoria(
    State(pool): State<PgPool>,
    Path(categoria_id): Path<i32>,
    Corpo(dados): Corpo<CategoriaDados>,
) -> Result<Json<Categoria>, ErroApi> {
    let nome = validar_categoria(&dados)?;
    let mut transacao = escrever(&pool).await?;
    let tipo_atual: String = sqlx::query_scalar("SELECT tipo FROM fin_categorias WHERE id = $1")
        .bind(categoria_id)
        .fetch_optional(&mut *transacao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_CATEGORIA))?;
    if tipo_atual != dados.tipo {
        let usada = sqlx::query(
            "SELECT 1 FROM fin_lancamentos WHERE categoria_id = $1 \
             UNION ALL SELECT 1 FROM fin_recorrentes WHERE categoria_id = $1 LIMIT 1",
        )
            .bind(categoria_id)
            .fetch_optional(&mut *transacao)
            .await?;
        if usada.is_some() {
            return Err(ErroApi::ruim(
                "Essa categoria já tem lançamentos, então não dá para trocar entre entrada e saída.",
            ));
        }
    }
    let categoria = sqlx::query_as::<_, Categoria>(
        "UPDATE fin_categorias SET nome = $1, tipo = $2, cor = $3, icone = $4, arquivada = $5 \
         WHERE id = $6 RETURNING id, nome, tipo, cor, icone, arquivada",
    )
    .bind(nome)
    .bind(dados.tipo)
    .bind(dados.cor)
    .bind(dados.icone)
    .bind(dados.arquivada)
    .bind(categoria_id)
    .fetch_one(&mut *transacao)
    .await?;
    transacao.commit().await?;
    Ok(Json(categoria))
}

async fn deletar_categoria(
    State(pool): State<PgPool>,
    Path(categoria_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = sqlx::query("DELETE FROM fin_categorias WHERE id = $1")
        .bind(categoria_id)
        .execute(&pool)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_CATEGORIA));
    }
    Ok(Json(json!({"mensagem": "Categoria apagada."})))
}

async fn listar_lancamentos(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<Vec<Lancamento>>, ErroApi> {
    let (_, inicio, fim) = intervalo_do_mes(filtro.mes.as_deref())?;
    let mut conexao = pool.acquire().await?;
    gerar_previstos(&mut conexao, fim).await?;
    let sql = format!(
        "SELECT {COLUNAS_LANCAMENTO} FROM fin_lancamentos \
         WHERE data BETWEEN $1 AND $2 ORDER BY data DESC, id DESC"
    );
    let lancamentos = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(inicio)
        .bind(fim)
        .fetch_all(&mut *conexao)
        .await?;
    Ok(Json(lancamentos))
}

async fn buscar_lancamento(conexao: &mut PgConnection, id: i32) -> Result<Lancamento, ErroApi> {
    let sql = format!("SELECT {COLUNAS_LANCAMENTO} FROM fin_lancamentos WHERE id = $1");
    sqlx::query_as::<_, Lancamento>(&sql)
        .bind(id)
        .fetch_optional(conexao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_LANCAMENTO))
}

async fn criar_lancamento(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<LancamentoDados>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let repetir = dados.repetir;
    let l = validar_lancamento(&mut transacao, dados, None).await?;
    let mut novo = inserir_lancamento(&mut transacao, l, &[]).await?;
    if repetir {
        recorrentes::repetir_lancamento(&mut transacao, &mut novo).await?;
    }
    envio.concluir(transacao, novo).await
}

async fn atualizar_lancamento(
    State(pool): State<PgPool>,
    Path(lancamento_id): Path<i32>,
    Corpo(dados): Corpo<LancamentoDados>,
) -> Result<Json<Lancamento>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    let atual = buscar_lancamento(&mut transacao, lancamento_id).await?;
    if atual.meta_id.is_some() {
        return Err(ErroApi::ruim(
            "Esse lançamento veio de uma meta. Para mudar, apague o movimento na meta e registre de novo.",
        ));
    }
    if atual.tipo == "pagamento_fatura" {
        return Err(ErroApi::ruim(
            "Pagamento de fatura não se edita. Apague e pague de novo pela fatura.",
        ));
    }
    let repetir = dados.repetir && atual.recorrente_id.is_none();
    let cartao_atual = if repetir { None } else { atual.cartao_id };
    let l = validar_lancamento(&mut transacao, dados, cartao_atual).await?;
    if atual.recorrente_id.is_some() && l.parcelas > 1 {
        return Err(ErroApi::ruim(
            "Esse gasto se repete todo mês, então não dá para parcelar.",
        ));
    }
    if atual.cartao_id.is_some() || l.cartao.is_some() {
        let vinculo = recorrentes::mes_do_lancamento(&mut transacao, atual.id).await?;
        let antigas = apagar_compra(&mut transacao, &atual).await?;
        let mut novo = inserir_lancamento(&mut transacao, l, &antigas).await?;
        if let Some(vinculo) = vinculo {
            recorrentes::religar(&mut transacao, vinculo, &mut novo).await?;
        } else if repetir {
            recorrentes::repetir_lancamento(&mut transacao, &mut novo).await?;
        }
        transacao.commit().await?;
        return Ok(Json(novo));
    }
    let sql = format!(
        "UPDATE fin_lancamentos SET tipo = $1, descricao = $2, valor = $3, data = $4, \
         categoria_id = $5, conta_id = $6, conta_destino_id = $7, pago = $8, observacao = $9 \
         WHERE id = $10 RETURNING {COLUNAS_LANCAMENTO}"
    );
    let mut editado = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(l.tipo)
        .bind(l.descricao)
        .bind(l.valor)
        .bind(l.data)
        .bind(l.categoria_id)
        .bind(l.conta_id)
        .bind(l.conta_destino_id)
        .bind(l.pago)
        .bind(l.observacao)
        .bind(lancamento_id)
        .fetch_one(&mut *transacao)
        .await?;
    if repetir {
        recorrentes::repetir_lancamento(&mut transacao, &mut editado).await?;
    }
    transacao.commit().await?;
    Ok(Json(editado))
}

async fn pagar_lancamento(
    State(pool): State<PgPool>,
    Path(lancamento_id): Path<i32>,
    Corpo(dados): Corpo<PagarDados>,
) -> Result<Json<Lancamento>, ErroApi> {
    let valor = dados.valor.map(valor_positivo).transpose()?;
    let mut transacao = escrever(&pool).await?;
    let atual = buscar_lancamento(&mut transacao, lancamento_id).await?;
    if atual.cartao_id.is_some() {
        return Err(ErroApi::ruim(
            "Compras no cartão se confirmam sozinhas na data. Pague pela fatura.",
        ));
    }
    if atual.meta_id.is_some() && !dados.pago {
        return Err(ErroApi::ruim(
            "Esse lançamento veio de uma meta. Para desfazer, apague o movimento.",
        ));
    }
    if let Some(conta_id) = dados.conta_id {
        if atual.tipo == "transferencia" && Some(conta_id) != atual.conta_id {
            return Err(ErroApi::ruim(
                "Para trocar as contas de uma transferência, edite o lançamento.",
            ));
        }
        conta_existe(&mut transacao, conta_id).await?;
    }
    let sql = format!(
        "UPDATE fin_lancamentos SET pago = $1, valor = COALESCE($2, valor), \
         data = COALESCE($3, CASE WHEN $1 AND meta_id IS NULL THEN LEAST(data, $5) ELSE data END), \
         conta_id = COALESCE($6, conta_id) \
         WHERE id = $4 RETURNING {COLUNAS_LANCAMENTO}"
    );
    let lancamento = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(dados.pago)
        .bind(valor)
        .bind(dados.data)
        .bind(lancamento_id)
        .bind(hoje())
        .bind(dados.conta_id)
        .fetch_one(&mut *transacao)
        .await?;
    transacao.commit().await?;
    Ok(Json(lancamento))
}

async fn deletar_lancamento(
    State(pool): State<PgPool>,
    Path(lancamento_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    conferir_metas(&mut transacao, &[lancamento_id]).await?;
    let metas: Vec<Option<i32>> = sqlx::query_scalar(
        "DELETE FROM fin_lancamentos WHERE id = $1 OR (grupo_parcela IS NOT NULL AND \
         grupo_parcela = (SELECT grupo_parcela FROM fin_lancamentos WHERE id = $1)) \
         RETURNING meta_id",
    )
    .bind(lancamento_id)
    .fetch_all(&mut *transacao)
    .await?;
    if metas.is_empty() {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_LANCAMENTO));
    }
    if let Some(meta_id) = metas.into_iter().flatten().next() {
        atualizar_conclusao(&mut transacao, meta_id).await?;
    }
    transacao.commit().await?;
    Ok(Json(json!({"mensagem": "Lançamento apagado."})))
}

#[derive(FromRow)]
struct SaldoLinha {
    id: i32,
    nome: String,
    tipo: String,
    cor: String,
    saldo: i64,
    saldo_previsto: i64,
}

#[derive(Serialize)]
struct SaldoConta {
    id: i32,
    nome: String,
    tipo: String,
    cor: String,
    saldo: f64,
    saldo_previsto: f64,
    dia_a_dia: bool,
}

#[derive(FromRow, Default)]
struct Totais {
    entrou: i64,
    saiu: i64,
    a_receber: i64,
    a_pagar: i64,
    a_pagar_no_cartao: i64,
}

#[derive(Serialize, FromRow)]
struct GastoCategoria {
    categoria_id: Option<i32>,
    nome: Option<String>,
    cor: Option<String>,
    icone: Option<String>,
    #[serde(serialize_with = "ser_reais")]
    total: i64,
    #[serde(serialize_with = "ser_reais_opcional")]
    limite: Option<i64>,
}

#[derive(Serialize)]
struct FaturaDoLivre {
    cartao_id: i32,
    nome: String,
    #[serde(serialize_with = "ser_reais")]
    valor: i64,
}

#[derive(Serialize)]
struct Livre {
    #[serde(serialize_with = "ser_reais")]
    disponivel: i64,
    #[serde(serialize_with = "ser_reais")]
    por_dia: i64,
    dias: i64,
    ate: NaiveDate,
    #[serde(serialize_with = "ser_reais")]
    em_contas: i64,
    #[serde(serialize_with = "ser_reais")]
    previstos: i64,
    faturas: Vec<FaturaDoLivre>,
    #[serde(serialize_with = "ser_reais")]
    metas: i64,
    #[serde(serialize_with = "ser_reais")]
    a_receber: i64,
}

#[derive(Serialize)]
struct Ritmo {
    atual: Vec<f64>,
    anterior: Vec<f64>,
}

#[derive(Serialize)]
struct Comparacao {
    ate: NaiveDate,
    parcial: bool,
    entrou: f64,
    saiu: f64,
    entrou_antes: f64,
    saiu_antes: f64,
}

#[derive(Serialize)]
struct Resumo {
    mes: String,
    contas: Vec<SaldoConta>,
    saldo_total: f64,
    saldo_previsto: f64,
    entrou: f64,
    saiu: f64,
    resultado: f64,
    a_receber: f64,
    a_pagar: f64,
    comparacao: Option<Comparacao>,
    livre: Option<Livre>,
    ritmo: Ritmo,
    por_categoria: Vec<GastoCategoria>,
    pendentes: Vec<Lancamento>,
    cartoes: Vec<ResumoCartao>,
}

/// Totais de cada período, na mesma ordem, com uma consulta só.
async fn totais_dos_periodos(
    conexao: &mut PgConnection,
    periodos: &[(NaiveDate, NaiveDate)],
) -> Result<Vec<Totais>, ErroApi> {
    let (inicios, fins): (Vec<NaiveDate>, Vec<NaiveDate>) = periodos.iter().copied().unzip();
    let totais = sqlx::query_as::<_, Totais>(
        "SELECT \
         COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'entrada' AND l.pago), 0)::BIGINT AS entrou, \
         COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'saida' AND l.pago), 0)::BIGINT AS saiu, \
         COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'entrada' AND NOT l.pago), 0)::BIGINT AS a_receber, \
         COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'saida' AND NOT l.pago), 0)::BIGINT AS a_pagar, \
         COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'saida' AND NOT l.pago AND l.cartao_id IS NOT NULL), 0)::BIGINT \
             AS a_pagar_no_cartao \
         FROM UNNEST($1::DATE[], $2::DATE[]) WITH ORDINALITY AS p(inicio, fim, posicao) \
         LEFT JOIN fin_lancamentos l ON l.data BETWEEN p.inicio AND p.fim \
         GROUP BY p.posicao ORDER BY p.posicao",
    )
    .bind(inicios)
    .bind(fins)
    .fetch_all(conexao)
    .await?;
    Ok(totais)
}

fn e_dia_a_dia(tipo: &str) -> bool {
    TIPOS_DIA_A_DIA.contains(&tipo)
}

async fn gastos_por_dia(
    conexao: &mut PgConnection,
    inicio: NaiveDate,
    fim: NaiveDate,
) -> Result<Vec<(NaiveDate, i64)>, ErroApi> {
    let gastos = sqlx::query_as(
        "SELECT data, SUM(valor)::BIGINT FROM fin_lancamentos \
         WHERE tipo = 'saida' AND pago AND data BETWEEN $1 AND $2 GROUP BY data ORDER BY data",
    )
    .bind(inicio)
    .bind(fim)
    .fetch_all(conexao)
    .await?;
    Ok(gastos)
}

fn acumular(gastos: &[(NaiveDate, i64)], inicio: NaiveDate, fim: NaiveDate) -> Vec<f64> {
    let mut gastos = gastos.iter().skip_while(|(data, _)| *data < inicio).peekable();
    let mut soma = 0;
    inicio
        .iter_days()
        .take_while(|dia| *dia <= fim)
        .map(|dia| {
            while let Some((_, valor)) = gastos.next_if(|(data, _)| *data == dia) {
                soma += valor;
            }
            reais(soma)
        })
        .collect()
}

async fn calcular_livre(
    conexao: &mut PgConnection,
    linhas: &[SaldoLinha],
    cartoes: &[ResumoCartao],
    hoje: NaiveDate,
    fim: NaiveDate,
) -> Result<Option<Livre>, ErroApi> {
    let ids: Vec<i32> = linhas
        .iter()
        .filter(|l| e_dia_a_dia(&l.tipo))
        .map(|l| l.id)
        .collect();
    if ids.is_empty() {
        return Ok(None);
    }
    let em_contas: i64 = linhas
        .iter()
        .filter(|l| e_dia_a_dia(&l.tipo))
        .map(|l| l.saldo)
        .sum();
    let guardado: i64 = linhas
        .iter()
        .filter(|l| !e_dia_a_dia(&l.tipo))
        .map(|l| l.saldo.max(0))
        .sum();

    let ids_cartoes: Vec<i32> = cartoes.iter().map(|c| c.id).collect();
    let ultimas_faturas: Vec<&str> = cartoes.iter().map(|c| c.ultima_fatura.as_str()).collect();
    let (previstos, a_receber): (i64, i64) = sqlx::query_as(
        "SELECT \
         COALESCE(SUM(valor) FILTER (WHERE tipo <> 'entrada' AND conta_id = ANY($1) \
             AND (conta_destino_id IS NULL OR conta_destino_id <> ALL($1))), 0)::BIGINT, \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'entrada' AND conta_id = ANY($1)), 0)::BIGINT \
         FROM fin_lancamentos WHERE NOT (pago AND data <= $2) \
         AND (data <= $3 OR (tipo = 'pagamento_fatura' AND EXISTS ( \
             SELECT 1 FROM UNNEST($4::INT[], $5::TEXT[]) AS u(cartao, ultima) \
             WHERE u.cartao = cartao_id AND fatura_mes <= u.ultima)))",
    )
    .bind(&ids)
    .bind(hoje)
    .bind(fim)
    .bind(&ids_cartoes)
    .bind(&ultimas_faturas)
    .fetch_one(&mut *conexao)
    .await?;

    let faturas: Vec<FaturaDoLivre> = cartoes
        .iter()
        .filter(|c| {
            c.conta_pagamento_id
                .is_none_or(|id| ids.contains(&id) || !linhas.iter().any(|l| l.id == id))
        })
        .map(|c| FaturaDoLivre {
            cartao_id: c.id,
            nome: c.nome.clone(),
            valor: c.em_aberto.iter().map(|f| f.restante.max(0) + f.previsto).sum(),
        })
        .filter(|f| f.valor > 0)
        .collect();

    let reservas: Vec<(Option<i32>, i64)> = sqlx::query_as(
        "SELECT m.conta_id, SUM(mv.valor)::BIGINT FROM fin_metas m \
         JOIN fin_metas_movimentos mv ON mv.meta_id = m.id AND mv.data <= $1 \
         WHERE m.concluida_em IS NULL GROUP BY m.id, m.conta_id HAVING SUM(mv.valor) > 0",
    )
    .bind(hoje)
    .fetch_all(conexao)
    .await?;
    let no_dia_a_dia: i64 = reservas
        .iter()
        .filter(|(conta, _)| conta.is_some_and(|id| ids.contains(&id)))
        .map(|(_, valor)| valor)
        .sum();
    let nas_guardadas: i64 = reservas
        .iter()
        .filter(|(conta, _)| conta.is_some_and(|id| !ids.contains(&id)))
        .map(|(_, valor)| valor)
        .sum();
    let sem_conta: i64 = reservas
        .iter()
        .filter(|(conta, _)| conta.is_none())
        .map(|(_, valor)| valor)
        .sum();
    let folga = (guardado - nas_guardadas).max(0);
    let metas = no_dia_a_dia + (sem_conta - folga).max(0);

    let disponivel = em_contas - previstos - faturas.iter().map(|f| f.valor).sum::<i64>();
    let dias = (fim - hoje).num_days() + 1;
    Ok(Some(Livre {
        disponivel,
        por_dia: disponivel.max(0) / dias.max(1),
        dias,
        ate: fim,
        em_contas,
        previstos,
        faturas,
        metas,
        a_receber,
    }))
}

async fn resumo(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<Resumo>, ErroApi> {
    let (mes, inicio, fim) = intervalo_do_mes(filtro.mes.as_deref())?;
    let hoje = hoje();
    let corte = fim.min(hoje);
    let mut conexao = pool.acquire().await?;
    gerar_previstos(&mut conexao, fim).await?;

    let mut linhas = sqlx::query_as::<_, SaldoLinha>(
        "SELECT c.id, c.nome, c.tipo, c.cor, \
         (c.saldo_inicial + COALESCE(SUM(m.efeito) FILTER (WHERE m.pago AND m.data <= $1), 0))::BIGINT AS saldo, \
         (c.saldo_inicial + COALESCE(SUM(m.efeito) FILTER (WHERE m.data <= $2), 0))::BIGINT AS saldo_previsto \
         FROM fin_contas c \
         LEFT JOIN ( \
             SELECT conta_id AS conta, CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END AS efeito, pago, data \
             FROM fin_lancamentos WHERE conta_id IS NOT NULL \
             UNION ALL \
             SELECT conta_destino_id, valor, pago, data \
             FROM fin_lancamentos WHERE conta_destino_id IS NOT NULL \
         ) m ON m.conta = c.id \
         WHERE NOT c.arquivada \
         GROUP BY c.id ORDER BY c.id",
    )
    .bind(corte)
    .bind(fim)
    .fetch_all(&mut *conexao)
    .await?;

    let cartoes = resumo_cartoes(&mut conexao, inicio, fim, hoje).await?;
    let mut faturas_sem_conta = 0;
    for cartao in &cartoes {
        match cartao
            .conta_pagamento_id
            .and_then(|id| linhas.iter_mut().find(|l| l.id == id))
        {
            Some(linha) => linha.saldo_previsto -= cartao.a_pagar,
            None => faturas_sem_conta += cartao.a_pagar,
        }
    }
    let faturas_a_pagar: i64 = cartoes.iter().map(|c| c.a_pagar).sum();

    let saldo_total: i64 = linhas.iter().map(|l| l.saldo).sum();
    let saldo_previsto: i64 =
        linhas.iter().map(|l| l.saldo_previsto).sum::<i64>() - faturas_sem_conta;
    let mes_corrente = inicio <= hoje && hoje <= fim;
    let livre = if mes_corrente {
        calcular_livre(&mut conexao, &linhas, &cartoes, hoje, fim).await?
    } else {
        None
    };
    let contas = linhas
        .into_iter()
        .map(|l| SaldoConta {
            dia_a_dia: e_dia_a_dia(&l.tipo),
            id: l.id,
            nome: l.nome,
            tipo: l.tipo,
            cor: l.cor,
            saldo: reais(l.saldo),
            saldo_previsto: reais(l.saldo_previsto),
        })
        .collect();

    let fim_anterior = inicio.pred_opt().unwrap_or(inicio);
    let inicio_anterior = fim_anterior.with_day(1).unwrap_or(fim_anterior);
    let parcial = hoje <= fim;
    let ate = if parcial {
        no_dia(inicio_anterior, corte.day())
    } else {
        fim_anterior
    };
    let mut periodos = totais_dos_periodos(
        &mut conexao,
        &[(inicio, fim), (inicio, corte), (inicio_anterior, ate)],
    )
    .await?
    .into_iter();
    let mut proximo = || periodos.next().unwrap_or_default();
    let (do_mes, agora, antes) = (proximo(), proximo(), proximo());
    let comparacao = (inicio <= hoje).then(|| Comparacao {
        ate,
        parcial,
        entrou: reais(agora.entrou),
        saiu: reais(agora.saiu),
        entrou_antes: reais(antes.entrou),
        saiu_antes: reais(antes.saiu),
    });
    let gastos = gastos_por_dia(&mut conexao, inicio_anterior, corte.max(fim_anterior)).await?;
    let ritmo = Ritmo {
        atual: acumular(&gastos, inicio, corte),
        anterior: acumular(&gastos, inicio_anterior, fim_anterior),
    };

    let por_categoria = sqlx::query_as::<_, GastoCategoria>(
        "SELECT l.categoria_id, c.nome, c.cor, c.icone, SUM(l.valor)::BIGINT AS total, \
         COALESCE( \
             (SELECT o.limite FROM fin_orcamentos o WHERE o.categoria_id = l.categoria_id AND o.mes = $3), \
             (SELECT o.limite FROM fin_orcamentos o WHERE o.categoria_id = l.categoria_id AND o.mes IS NULL) \
         ) AS limite \
         FROM fin_lancamentos l LEFT JOIN fin_categorias c ON c.id = l.categoria_id \
         WHERE l.tipo = 'saida' AND l.pago AND l.data BETWEEN $1 AND $2 \
         GROUP BY l.categoria_id, c.nome, c.cor, c.icone ORDER BY total DESC",
    )
    .bind(inicio)
    .bind(fim)
    .bind(&mes)
    .fetch_all(&mut *conexao)
    .await?;

    let sql = format!(
        "SELECT {COLUNAS_LANCAMENTO} FROM fin_lancamentos \
         WHERE NOT (pago AND data <= $2) AND data <= $1 \
         AND (cartao_id IS NULL OR tipo = 'pagamento_fatura') \
         ORDER BY data ASC, id ASC LIMIT 200"
    );
    let pendentes = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(fim)
        .bind(hoje)
        .fetch_all(&mut *conexao)
        .await?;

    Ok(Json(Resumo {
        mes,
        contas,
        saldo_total: reais(saldo_total),
        saldo_previsto: reais(saldo_previsto),
        entrou: reais(do_mes.entrou),
        saiu: reais(do_mes.saiu),
        resultado: reais(do_mes.entrou - do_mes.saiu),
        a_receber: reais(do_mes.a_receber),
        a_pagar: reais(do_mes.a_pagar - do_mes.a_pagar_no_cartao + faturas_a_pagar),
        comparacao,
        livre,
        ritmo,
        por_categoria,
        pendentes,
        cartoes,
    }))
}

const NAO_EXISTE_META: &str = "Essa meta não existe mais.";
const NAO_EXISTE_MOVIMENTO: &str = "Esse movimento não existe mais.";
const META_NEGATIVA: &str = "Sem esse valor a meta ficaria negativa. Apague antes as retiradas.";

fn brl(centavos: i64) -> String {
    let inteiro = (centavos.abs() / 100).to_string();
    let mut agrupado = String::new();
    for (i, c) in inteiro.chars().enumerate() {
        if i > 0 && (inteiro.len() - i).is_multiple_of(3) {
            agrupado.push('.');
        }
        agrupado.push(c);
    }
    let sinal = if centavos < 0 { "-" } else { "" };
    format!("{sinal}R$ {agrupado},{:02}", centavos.abs() % 100)
}

fn padrao_cor_meta() -> String {
    "verde".to_string()
}

fn padrao_icone_meta() -> String {
    "porquinho".to_string()
}

#[derive(Serialize, FromRow)]
struct Meta {
    id: i32,
    titulo: String,
    #[serde(serialize_with = "ser_reais")]
    valor_alvo: i64,
    prazo: Option<NaiveDate>,
    conta_id: Option<i32>,
    cor: String,
    icone: String,
    concluida_em: Option<NaiveDate>,
    #[serde(serialize_with = "ser_reais")]
    guardado: i64,
    #[serde(serialize_with = "ser_reais")]
    guardado_mes: i64,
}

const SQL_METAS: &str = "SELECT m.id, m.titulo, m.valor_alvo, m.prazo, m.conta_id, m.cor, m.icone, \
     m.concluida_em, COALESCE(SUM(mv.valor), 0)::BIGINT AS guardado, \
     COALESCE(SUM(mv.valor) FILTER (WHERE mv.data BETWEEN $1 AND $2), 0)::BIGINT AS guardado_mes \
     FROM fin_metas m LEFT JOIN fin_metas_movimentos mv ON mv.meta_id = m.id";

#[derive(Deserialize)]
struct MetaDados {
    titulo: String,
    valor_alvo: f64,
    prazo: Option<NaiveDate>,
    conta_id: Option<i32>,
    #[serde(default = "padrao_cor_meta")]
    cor: String,
    #[serde(default = "padrao_icone_meta")]
    icone: String,
    #[serde(default)]
    ja_guardado: f64,
}

struct MetaValidada {
    titulo: String,
    valor_alvo: i64,
    prazo: Option<NaiveDate>,
    conta_id: Option<i32>,
    cor: String,
    icone: String,
    ja_guardado: i64,
}

async fn validar_meta(
    conexao: &mut PgConnection,
    dados: MetaDados,
) -> Result<MetaValidada, ErroApi> {
    let titulo = texto(
        &dados.titulo,
        80,
        "Dê um nome para a meta.",
        "O nome da meta pode ter no máximo 80 letras.",
    )?;
    let valor_alvo = valor_positivo(dados.valor_alvo)?;
    uma_das(&dados.cor, CORES, "Cor inválida.")?;
    uma_das(&dados.icone, ICONES, "Ícone inválido.")?;
    if let Some(id) = dados.conta_id {
        conta_existe(conexao, id).await?;
    }
    let ja_guardado = em_centavos(dados.ja_guardado)?;
    if ja_guardado < 0 {
        return Err(ErroApi::ruim("O valor já guardado não pode ser negativo."));
    }
    Ok(MetaValidada {
        titulo,
        valor_alvo,
        prazo: dados.prazo,
        conta_id: dados.conta_id,
        cor: dados.cor,
        icone: dados.icone,
        ja_guardado,
    })
}

async fn buscar_meta(conexao: &mut PgConnection, id: i32) -> Result<Meta, ErroApi> {
    let (_, inicio, fim) = intervalo_do_mes(None)?;
    let sql = format!("{SQL_METAS} WHERE m.id = $3 GROUP BY m.id");
    sqlx::query_as::<_, Meta>(&sql)
        .bind(inicio)
        .bind(fim)
        .bind(id)
        .fetch_optional(conexao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_META))
}

/// Apagar um lançamento que veio de uma meta apaga também o movimento dela. Recusa se o que
/// restar não cobrir as retiradas.
async fn conferir_metas(conexao: &mut PgConnection, apagados: &[i32]) -> Result<(), ErroApi> {
    let ficaria_negativa: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM fin_metas_movimentos GROUP BY meta_id \
         HAVING SUM(valor) FILTER (WHERE lancamento_id = ANY($1)) > 0 \
         AND SUM(valor) FILTER (WHERE lancamento_id IS NULL OR lancamento_id <> ALL($1)) < 0)",
    )
    .bind(apagados)
    .fetch_one(conexao)
    .await?;
    if ficaria_negativa {
        return Err(ErroApi::ruim(META_NEGATIVA));
    }
    Ok(())
}

// A meta fica cumprida quando o guardado alcança o alvo, e volta a aberta se cair abaixo.
async fn atualizar_conclusao(conexao: &mut PgConnection, meta_id: i32) -> Result<(), ErroApi> {
    sqlx::query(
        "UPDATE fin_metas SET concluida_em = CASE \
         WHEN (SELECT COALESCE(SUM(valor), 0) FROM fin_metas_movimentos WHERE meta_id = $1) >= valor_alvo \
         THEN COALESCE(concluida_em, $2) ELSE NULL END \
         WHERE id = $1",
    )
    .bind(meta_id)
    .bind(hoje())
    .execute(conexao)
    .await?;
    Ok(())
}

async fn listar_metas(State(pool): State<PgPool>) -> Result<Json<Vec<Meta>>, ErroApi> {
    let (_, inicio, fim) = intervalo_do_mes(None)?;
    let sql = format!(
        "{SQL_METAS} GROUP BY m.id \
         ORDER BY m.concluida_em IS NOT NULL, m.concluida_em DESC, m.prazo ASC NULLS LAST, m.id ASC"
    );
    let metas = sqlx::query_as::<_, Meta>(&sql)
        .bind(inicio)
        .bind(fim)
        .fetch_all(&pool)
        .await?;
    Ok(Json(metas))
}

async fn criar_meta(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<MetaDados>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let m = validar_meta(&mut transacao, dados).await?;
    let id: i32 = sqlx::query_scalar(
        "INSERT INTO fin_metas (titulo, valor_alvo, prazo, conta_id, cor, icone) \
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    )
    .bind(m.titulo)
    .bind(m.valor_alvo)
    .bind(m.prazo)
    .bind(m.conta_id)
    .bind(m.cor)
    .bind(m.icone)
    .fetch_one(&mut *transacao)
    .await?;
    if m.ja_guardado > 0 {
        let (_, inicio_do_mes, _) = intervalo_do_mes(None)?;
        sqlx::query("INSERT INTO fin_metas_movimentos (meta_id, valor, data) VALUES ($1, $2, $3)")
            .bind(id)
            .bind(m.ja_guardado)
            .bind(inicio_do_mes.pred_opt().unwrap_or(inicio_do_mes))
            .execute(&mut *transacao)
            .await?;
    }
    atualizar_conclusao(&mut transacao, id).await?;
    let meta = buscar_meta(&mut transacao, id).await?;
    envio.concluir(transacao, meta).await
}

async fn atualizar_meta(
    State(pool): State<PgPool>,
    Path(meta_id): Path<i32>,
    Corpo(dados): Corpo<MetaDados>,
) -> Result<Json<Meta>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    let m = validar_meta(&mut transacao, dados).await?;
    let mudou = sqlx::query(
        "UPDATE fin_metas SET titulo = $1, valor_alvo = $2, prazo = $3, conta_id = $4, \
         cor = $5, icone = $6 WHERE id = $7",
    )
    .bind(m.titulo)
    .bind(m.valor_alvo)
    .bind(m.prazo)
    .bind(m.conta_id)
    .bind(m.cor)
    .bind(m.icone)
    .bind(meta_id)
    .execute(&mut *transacao)
    .await?
    .rows_affected();
    if mudou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_META));
    }
    atualizar_conclusao(&mut transacao, meta_id).await?;
    let meta = buscar_meta(&mut transacao, meta_id).await?;
    transacao.commit().await?;
    Ok(Json(meta))
}

async fn deletar_meta(
    State(pool): State<PgPool>,
    Path(meta_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = sqlx::query("DELETE FROM fin_metas WHERE id = $1")
        .bind(meta_id)
        .execute(&pool)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_META));
    }
    Ok(Json(json!({"mensagem": "Meta apagada."})))
}

#[derive(Serialize, FromRow)]
struct MovimentoMeta {
    id: i32,
    meta_id: i32,
    #[serde(serialize_with = "ser_reais")]
    valor: i64,
    data: NaiveDate,
    lancamento_id: Option<i32>,
    conta_id: Option<i32>,
}

#[derive(Deserialize)]
struct MovimentoDados {
    tipo: String,
    valor: f64,
    data: Option<NaiveDate>,
    conta_id: Option<i32>,
}

async fn listar_movimentos(
    State(pool): State<PgPool>,
    Path(meta_id): Path<i32>,
) -> Result<Json<Vec<MovimentoMeta>>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    buscar_meta(&mut conexao, meta_id).await?;
    let movimentos = sqlx::query_as::<_, MovimentoMeta>(
        "SELECT mv.id, mv.meta_id, mv.valor, mv.data, mv.lancamento_id, \
         CASE WHEN mv.valor > 0 THEN l.conta_id ELSE l.conta_destino_id END AS conta_id \
         FROM fin_metas_movimentos mv LEFT JOIN fin_lancamentos l ON l.id = mv.lancamento_id \
         WHERE mv.meta_id = $1 ORDER BY mv.data DESC, mv.id DESC",
    )
    .bind(meta_id)
    .fetch_all(&mut *conexao)
    .await?;
    Ok(Json(movimentos))
}

async fn criar_movimento(
    State(pool): State<PgPool>,
    Path(meta_id): Path<i32>,
    envio: Envio,
    Corpo(dados): Corpo<MovimentoDados>,
) -> Result<Json<Value>, ErroApi> {
    let guardar = match dados.tipo.as_str() {
        "guardar" => true,
        "retirar" => false,
        _ => return Err(ErroApi::ruim("Escolha entre guardar e retirar.")),
    };
    let valor = valor_positivo(dados.valor)?;
    let data = dados.data.unwrap_or_else(hoje);

    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    sqlx::query("SELECT 1 FROM fin_metas WHERE id = $1 FOR UPDATE")
        .bind(meta_id)
        .execute(&mut *transacao)
        .await?;
    let meta = buscar_meta(&mut transacao, meta_id).await?;
    if !guardar && valor > meta.guardado {
        return Err(ErroApi::ruim(&format!(
            "Essa meta tem só {} guardado.",
            brl(meta.guardado)
        )));
    }

    let lancamento_id = match (meta.conta_id, dados.conta_id) {
        (_, None) => None,
        (None, Some(_)) => {
            return Err(ErroApi::ruim(
                "Essa meta não tem conta própria, então o dinheiro não sai de nenhuma conta.",
            ));
        }
        (Some(da_meta), Some(outra)) => {
            if outra == da_meta {
                return Err(ErroApi::ruim("Escolha uma conta diferente da conta da meta."));
            }
            conta_existe(&mut transacao, outra).await?;
            let (origem, destino, verbo) = if guardar {
                (outra, da_meta, "Guardar")
            } else {
                (da_meta, outra, "Retirar")
            };
            let id: i32 = sqlx::query_scalar(
                "INSERT INTO fin_lancamentos \
                 (tipo, descricao, valor, data, conta_id, conta_destino_id, meta_id, pago) \
                 VALUES ('transferencia', $1, $2, $3, $4, $5, $6, TRUE) RETURNING id",
            )
            .bind(format!("{verbo}: {}", meta.titulo))
            .bind(valor)
            .bind(data)
            .bind(origem)
            .bind(destino)
            .bind(meta_id)
            .fetch_one(&mut *transacao)
            .await?;
            Some(id)
        }
    };

    sqlx::query(
        "INSERT INTO fin_metas_movimentos (meta_id, valor, data, lancamento_id) \
         VALUES ($1, $2, $3, $4)",
    )
    .bind(meta_id)
    .bind(if guardar { valor } else { -valor })
    .bind(data)
    .bind(lancamento_id)
    .execute(&mut *transacao)
    .await?;
    atualizar_conclusao(&mut transacao, meta_id).await?;
    let meta = buscar_meta(&mut transacao, meta_id).await?;
    envio.concluir(transacao, meta).await
}

#[derive(FromRow)]
struct MovimentoAtual {
    meta_id: i32,
    valor: i64,
    lancamento_id: Option<i32>,
}

async fn deletar_movimento(
    State(pool): State<PgPool>,
    Path(movimento_id): Path<i32>,
) -> Result<Json<Meta>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    let mov = sqlx::query_as::<_, MovimentoAtual>(
        "SELECT meta_id, valor, lancamento_id FROM fin_metas_movimentos WHERE id = $1",
    )
    .bind(movimento_id)
    .fetch_optional(&mut *transacao)
    .await?
    .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_MOVIMENTO))?;
    let meta = buscar_meta(&mut transacao, mov.meta_id).await?;
    if mov.valor > 0 && meta.guardado < mov.valor {
        return Err(ErroApi::ruim(META_NEGATIVA));
    }
    match mov.lancamento_id {
        Some(id) => {
            sqlx::query("DELETE FROM fin_lancamentos WHERE id = $1")
                .bind(id)
                .execute(&mut *transacao)
                .await?;
        }
        None => {
            sqlx::query("DELETE FROM fin_metas_movimentos WHERE id = $1")
                .bind(movimento_id)
                .execute(&mut *transacao)
                .await?;
        }
    }
    atualizar_conclusao(&mut transacao, mov.meta_id).await?;
    let meta = buscar_meta(&mut transacao, mov.meta_id).await?;
    transacao.commit().await?;
    Ok(Json(meta))
}

fn padrao_cor_cartao() -> String {
    "roxo".to_string()
}

fn no_dia(inicio: NaiveDate, dia: u32) -> NaiveDate {
    let ultimo = inicio
        .checked_add_months(Months::new(1))
        .and_then(|seguinte| seguinte.pred_opt())
        .unwrap_or(inicio);
    inicio.with_day(dia.min(ultimo.day())).unwrap_or(ultimo)
}

fn mes_da_fatura(data: NaiveDate, fechamento: u32, vencimento: u32) -> NaiveDate {
    let inicio = data.with_day(1).unwrap_or(data);
    let fecha_em = if data >= no_dia(inicio, fechamento) {
        inicio.checked_add_months(Months::new(1)).unwrap_or(inicio)
    } else {
        inicio
    };
    if vencimento > fechamento {
        fecha_em
    } else {
        fecha_em.checked_add_months(Months::new(1)).unwrap_or(fecha_em)
    }
}

fn datas_da_fatura(mes: NaiveDate, fechamento: u32, vencimento: u32) -> (NaiveDate, NaiveDate) {
    let mes_fechamento = if vencimento > fechamento {
        mes
    } else {
        mes.checked_sub_months(Months::new(1)).unwrap_or(mes)
    };
    (no_dia(mes_fechamento, fechamento), no_dia(mes, vencimento))
}

const COLUNAS_CARTAO: &str = "id, nome, cor, limite, dia_fechamento, dia_vencimento, \
     conta_pagamento_id, arquivado";

#[derive(Serialize, FromRow)]
struct Cartao {
    id: i32,
    nome: String,
    cor: String,
    #[serde(serialize_with = "ser_reais")]
    limite: i64,
    dia_fechamento: i16,
    dia_vencimento: i16,
    conta_pagamento_id: Option<i32>,
    arquivado: bool,
}

#[derive(Deserialize)]
struct CartaoDados {
    nome: String,
    #[serde(default = "padrao_cor_cartao")]
    cor: String,
    #[serde(default)]
    limite: f64,
    dia_fechamento: i16,
    dia_vencimento: i16,
    conta_pagamento_id: Option<i32>,
    #[serde(default)]
    arquivado: bool,
}

struct CartaoValidado {
    nome: String,
    cor: String,
    limite: i64,
    dia_fechamento: i16,
    dia_vencimento: i16,
    conta_pagamento_id: Option<i32>,
    arquivado: bool,
}

async fn validar_cartao(
    conexao: &mut PgConnection,
    dados: CartaoDados,
) -> Result<CartaoValidado, ErroApi> {
    let nome = texto(
        &dados.nome,
        60,
        "Dê um nome para o cartão.",
        "O nome do cartão pode ter no máximo 60 letras.",
    )?;
    uma_das(&dados.cor, CORES, "Cor inválida.")?;
    let limite = em_centavos(dados.limite)?;
    if limite < 0 {
        return Err(ErroApi::ruim("O limite não pode ser negativo."));
    }
    if !(1..=31).contains(&dados.dia_fechamento) {
        return Err(ErroApi::ruim("O dia de fechamento vai de 1 a 31."));
    }
    if !(1..=31).contains(&dados.dia_vencimento) {
        return Err(ErroApi::ruim("O dia de vencimento vai de 1 a 31."));
    }
    if let Some(id) = dados.conta_pagamento_id {
        conta_existe(conexao, id).await?;
    }
    Ok(CartaoValidado {
        nome,
        cor: dados.cor,
        limite,
        dia_fechamento: dados.dia_fechamento,
        dia_vencimento: dados.dia_vencimento,
        conta_pagamento_id: dados.conta_pagamento_id,
        arquivado: dados.arquivado,
    })
}

async fn buscar_cartao(conexao: &mut PgConnection, id: i32) -> Result<Cartao, ErroApi> {
    let sql = format!("SELECT {COLUNAS_CARTAO} FROM fin_cartoes WHERE id = $1");
    sqlx::query_as::<_, Cartao>(&sql)
        .bind(id)
        .fetch_optional(conexao)
        .await?
        .ok_or_else(|| ErroApi::nao_encontrado(NAO_EXISTE_CARTAO))
}

async fn listar_cartoes(State(pool): State<PgPool>) -> Result<Json<Vec<Cartao>>, ErroApi> {
    let sql = format!("SELECT {COLUNAS_CARTAO} FROM fin_cartoes ORDER BY arquivado ASC, id ASC");
    let cartoes = sqlx::query_as::<_, Cartao>(&sql).fetch_all(&pool).await?;
    Ok(Json(cartoes))
}

async fn criar_cartao(
    State(pool): State<PgPool>,
    envio: Envio,
    Corpo(dados): Corpo<CartaoDados>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    let c = validar_cartao(&mut transacao, dados).await?;
    let sql = format!(
        "INSERT INTO fin_cartoes \
         (nome, cor, limite, dia_fechamento, dia_vencimento, conta_pagamento_id, arquivado) \
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING {COLUNAS_CARTAO}"
    );
    let cartao = sqlx::query_as::<_, Cartao>(&sql)
        .bind(c.nome)
        .bind(c.cor)
        .bind(c.limite)
        .bind(c.dia_fechamento)
        .bind(c.dia_vencimento)
        .bind(c.conta_pagamento_id)
        .bind(c.arquivado)
        .fetch_one(&mut *transacao)
        .await?;
    envio.concluir(transacao, cartao).await
}

async fn atualizar_cartao(
    State(pool): State<PgPool>,
    Path(cartao_id): Path<i32>,
    Corpo(dados): Corpo<CartaoDados>,
) -> Result<Json<Cartao>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    recorrentes::travar_do_lugar(&mut transacao, Lugar::Cartao(cartao_id)).await?;
    let atual = buscar_cartao(&mut transacao, cartao_id).await?;
    let c = validar_cartao(&mut transacao, dados).await?;
    let sql = format!(
        "UPDATE fin_cartoes SET nome = $1, cor = $2, limite = $3, dia_fechamento = $4, \
         dia_vencimento = $5, conta_pagamento_id = $6, arquivado = $7 \
         WHERE id = $8 RETURNING {COLUNAS_CARTAO}"
    );
    let cartao = sqlx::query_as::<_, Cartao>(&sql)
        .bind(c.nome)
        .bind(c.cor)
        .bind(c.limite)
        .bind(c.dia_fechamento)
        .bind(c.dia_vencimento)
        .bind(c.conta_pagamento_id)
        .bind(c.arquivado)
        .bind(cartao_id)
        .fetch_one(&mut *transacao)
        .await?;

    if atual.dia_fechamento != cartao.dia_fechamento || atual.dia_vencimento != cartao.dia_vencimento {
        recalcular_faturas(&mut transacao, &atual, &cartao).await?;
    }
    if atual.arquivado != cartao.arquivado {
        recorrentes::mudou_arquivo(&mut transacao, Lugar::Cartao(cartao_id), cartao.arquivado)
            .await?;
    }
    transacao.commit().await?;
    Ok(Json(cartao))
}

#[derive(FromRow)]
struct ItemDeCompra {
    id: i32,
    compra: i32,
    data: NaiveDate,
    fatura_mes: Option<String>,
    pago: bool,
}

struct DiasNovos {
    fechamento: u32,
    vencimento: u32,
    /// Fatura aberta com os dias novos.
    aberta: NaiveDate,
    /// A partir desta, as faturas ainda estavam abertas com os dias antigos ou com os novos.
    corte: NaiveDate,
}

/// O que muda de fatura com os dias novos. Compra em fatura encerrada ou que já tem pagamento fica
/// onde está, nenhuma entra em fatura encerrada e paga, e as parcelas seguem uma por mês.
/// `itens` vem em ordem de compra e de parcela, com as compras inteiras.
fn novas_faturas(
    itens: &[ItemDeCompra],
    pagas: &HashSet<NaiveDate>,
    dias: &DiasNovos,
) -> Vec<(i32, NaiveDate)> {
    let mut mudam = Vec::new();
    let mut anterior: Option<(i32, NaiveDate)> = None;
    for item in itens {
        let atual = item.fatura_mes.as_deref().and_then(inicio_do_mes);
        let fica = atual.filter(|mes| pagas.contains(mes) || (item.pago && *mes < dias.corte));
        let fatura = fica.unwrap_or_else(|| {
            let mut mes = match anterior {
                Some((compra, mes)) if compra == item.compra => mes_seguinte(mes),
                _ => mes_da_fatura(item.data, dias.fechamento, dias.vencimento),
            };
            while mes < dias.aberta && pagas.contains(&mes) {
                mes = mes_seguinte(mes);
            }
            mes
        });
        if atual != Some(fatura) {
            mudam.push((item.id, fatura));
        }
        anterior = Some((item.compra, fatura));
    }
    mudam
}

async fn recalcular_faturas(
    conexao: &mut PgConnection,
    antes: &Cartao,
    cartao: &Cartao,
) -> Result<(), ErroApi> {
    let hoje = hoje();
    let aberta_de = |c: &Cartao| {
        mes_da_fatura(hoje, c.dia_fechamento as u32, c.dia_vencimento as u32)
    };
    let aberta = aberta_de(cartao);
    let dias = DiasNovos {
        fechamento: cartao.dia_fechamento as u32,
        vencimento: cartao.dia_vencimento as u32,
        aberta,
        corte: aberta.min(aberta_de(antes)),
    };
    let pagas: Vec<String> = sqlx::query_scalar(
        "SELECT DISTINCT fatura_mes FROM fin_lancamentos \
         WHERE cartao_id = $1 AND tipo = 'pagamento_fatura' AND fatura_mes IS NOT NULL",
    )
    .bind(cartao.id)
    .fetch_all(&mut *conexao)
    .await?;
    let pagas = pagas.iter().filter_map(|mes| inicio_do_mes(mes)).collect();
    let itens = sqlx::query_as::<_, ItemDeCompra>(
        "SELECT id, COALESCE(grupo_parcela, id) AS compra, data, fatura_mes, pago \
         FROM fin_lancamentos WHERE cartao_id = $1 AND tipo = 'saida' \
         AND COALESCE(grupo_parcela, id) IN ( \
             SELECT COALESCE(grupo_parcela, id) FROM fin_lancamentos \
             WHERE cartao_id = $1 AND tipo = 'saida' AND (fatura_mes >= $2 OR NOT pago)) \
         ORDER BY compra, parcela_num, id",
    )
    .bind(cartao.id)
    .bind(dias.corte.format("%Y-%m").to_string())
    .fetch_all(&mut *conexao)
    .await?;
    for (id, mes) in novas_faturas(&itens, &pagas, &dias) {
        sqlx::query("UPDATE fin_lancamentos SET fatura_mes = $1 WHERE id = $2")
            .bind(mes.format("%Y-%m").to_string())
            .bind(id)
            .execute(&mut *conexao)
            .await?;
    }
    Ok(())
}

async fn deletar_cartao(
    State(pool): State<PgPool>,
    Path(cartao_id): Path<i32>,
) -> Result<Json<Value>, ErroApi> {
    let mut transacao = escrever(&pool).await?;
    let usado = sqlx::query("SELECT 1 FROM fin_lancamentos WHERE cartao_id = $1 LIMIT 1")
        .bind(cartao_id)
        .fetch_optional(&mut *transacao)
        .await?;
    if usado.is_some() {
        return Err(ErroApi::ruim(
            "Esse cartão tem compras. Arquive o cartão para escondê-lo sem perder o histórico.",
        ));
    }
    if recorrentes::usa_lugar(&mut transacao, Lugar::Cartao(cartao_id)).await? {
        return Err(ErroApi::ruim(
            "Esse cartão é usado em um recorrente. Troque o cartão dele antes de apagar.",
        ));
    }
    let apagou = sqlx::query("DELETE FROM fin_cartoes WHERE id = $1")
        .bind(cartao_id)
        .execute(&mut *transacao)
        .await?
        .rows_affected();
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado(NAO_EXISTE_CARTAO));
    }
    transacao.commit().await?;
    Ok(Json(json!({"mensagem": "Cartão apagado."})))
}

#[derive(FromRow)]
struct TotalFatura {
    cartao_id: i32,
    fatura_mes: String,
    total: i64,
    pago: i64,
    previsto: i64,
}

impl TotalFatura {
    fn falta(&self) -> i64 {
        (self.total - self.pago).max(0) + self.previsto
    }
}

async fn totais_das_faturas(
    conexao: &mut PgConnection,
    cartoes: &[i32],
    previstos_ate: Option<NaiveDate>,
) -> Result<Vec<TotalFatura>, ErroApi> {
    let totais = sqlx::query_as::<_, TotalFatura>(
        "SELECT cartao_id, fatura_mes, \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'saida' AND pago), 0)::BIGINT AS total, \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'pagamento_fatura'), 0)::BIGINT AS pago, \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'saida' AND NOT pago \
             AND ($2::DATE IS NULL OR data <= $2)), 0)::BIGINT AS previsto \
         FROM fin_lancamentos WHERE cartao_id = ANY($1) AND fatura_mes IS NOT NULL \
         GROUP BY cartao_id, fatura_mes ORDER BY cartao_id, fatura_mes",
    )
    .bind(cartoes)
    .bind(previstos_ate)
    .fetch_all(conexao)
    .await?;
    Ok(totais)
}

#[derive(Serialize, Clone)]
struct Fatura {
    mes: String,
    fechamento: NaiveDate,
    vencimento: NaiveDate,
    #[serde(serialize_with = "ser_reais")]
    total: i64,
    #[serde(serialize_with = "ser_reais")]
    pago: i64,
    #[serde(serialize_with = "ser_reais")]
    restante: i64,
    #[serde(serialize_with = "ser_reais")]
    previsto: i64,
    status: &'static str,
}

fn montar_fatura(
    cartao: &Cartao,
    mes: NaiveDate,
    valores: Option<&TotalFatura>,
    hoje: NaiveDate,
) -> Fatura {
    let (total, pago, previsto) = valores.map_or((0, 0, 0), |v| (v.total, v.pago, v.previsto));
    let (fechamento, vencimento) = datas_da_fatura(
        mes,
        cartao.dia_fechamento as u32,
        cartao.dia_vencimento as u32,
    );
    let restante = total - pago;
    let status = if total <= 0 && pago <= 0 && previsto <= 0 {
        "vazia"
    } else if restante <= 0 && previsto <= 0 {
        "paga"
    } else if hoje < fechamento {
        "aberta"
    } else if hoje > vencimento {
        "vencida"
    } else {
        "fechada"
    };
    Fatura {
        mes: mes.format("%Y-%m").to_string(),
        fechamento,
        vencimento,
        total,
        pago,
        restante,
        previsto,
        status,
    }
}

fn inicio_do_mes(chave: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(&format!("{chave}-01"), "%Y-%m-%d").ok()
}

fn usado_no_limite<'a>(totais: impl IntoIterator<Item = &'a TotalFatura>) -> i64 {
    totais
        .into_iter()
        .map(|t| t.total - t.pago)
        .sum::<i64>()
        .max(0)
}

#[derive(Serialize)]
struct ResumoCartao {
    id: i32,
    nome: String,
    cor: String,
    #[serde(serialize_with = "ser_reais")]
    limite: i64,
    #[serde(serialize_with = "ser_reais")]
    usado: i64,
    #[serde(serialize_with = "ser_reais")]
    disponivel: i64,
    conta_pagamento_id: Option<i32>,
    fatura: Fatura,
    #[serde(serialize_with = "ser_reais")]
    atrasado: i64,
    em_aberto: Vec<Fatura>,
    #[serde(skip)]
    ultima_fatura: String,
    #[serde(skip)]
    a_pagar: i64,
}

async fn resumo_cartoes(
    conexao: &mut PgConnection,
    mes: NaiveDate,
    fim: NaiveDate,
    hoje: NaiveDate,
) -> Result<Vec<ResumoCartao>, ErroApi> {
    let sql = format!("SELECT {COLUNAS_CARTAO} FROM fin_cartoes ORDER BY id");
    let cartoes = sqlx::query_as::<_, Cartao>(&sql)
        .fetch_all(&mut *conexao)
        .await?;
    let chave = mes.format("%Y-%m").to_string();
    let ids: Vec<i32> = cartoes.iter().map(|c| c.id).collect();
    let de_todos = totais_das_faturas(conexao, &ids, Some(fim)).await?;
    let mut resumo = Vec::with_capacity(cartoes.len());
    for cartao in cartoes {
        let totais: Vec<&TotalFatura> =
            de_todos.iter().filter(|t| t.cartao_id == cartao.id).collect();
        let usado = usado_no_limite(totais.iter().copied());
        let atrasado: i64 = totais
            .iter()
            .filter(|t| t.fatura_mes < chave)
            .map(|t| (t.total - t.pago).max(0))
            .sum();
        let previsto_antes: i64 = totais
            .iter()
            .filter(|t| t.fatura_mes < chave)
            .map(|t| t.previsto)
            .sum();
        let do_mes = totais.iter().copied().find(|t| t.fatura_mes == chave);
        let fatura = montar_fatura(&cartao, mes, do_mes, hoje);
        let mes_atual = hoje.format("%Y-%m").to_string() == chave;
        let ultima = if mes_atual {
            mes_da_fatura(
                hoje,
                cartao.dia_fechamento as u32,
                cartao.dia_vencimento as u32,
            )
            .format("%Y-%m")
            .to_string()
        } else {
            chave.clone()
        };
        let em_aberto: Vec<Fatura> = totais
            .iter()
            .filter_map(|t| {
                let m = inicio_do_mes(&t.fatura_mes)?;
                if t.fatura_mes <= ultima {
                    return (t.falta() > 0).then(|| montar_fatura(&cartao, m, Some(t), hoje));
                }
                let so_previsto = TotalFatura {
                    cartao_id: cartao.id,
                    fatura_mes: t.fatura_mes.clone(),
                    total: 0,
                    pago: 0,
                    previsto: t.previsto,
                };
                (mes_atual && t.previsto > 0)
                    .then(|| montar_fatura(&cartao, m, Some(&so_previsto), hoje))
            })
            .collect();
        if cartao.arquivado && em_aberto.is_empty() {
            continue;
        }
        resumo.push(ResumoCartao {
            id: cartao.id,
            nome: cartao.nome,
            cor: cartao.cor,
            limite: cartao.limite,
            usado,
            disponivel: cartao.limite - usado,
            conta_pagamento_id: cartao.conta_pagamento_id,
            a_pagar: do_mes.map_or(0, TotalFatura::falta) + atrasado + previsto_antes,
            fatura,
            atrasado,
            em_aberto,
            ultima_fatura: ultima,
        });
    }
    Ok(resumo)
}

#[derive(Serialize)]
struct FaturaDetalhe {
    cartao: Cartao,
    fatura: Fatura,
    itens: Vec<Lancamento>,
    pagamentos: Vec<Lancamento>,
    faturas: Vec<Fatura>,
    aberta: String,
    #[serde(serialize_with = "ser_reais")]
    usado: i64,
    #[serde(serialize_with = "ser_reais")]
    disponivel: i64,
}

async fn ver_fatura(
    State(pool): State<PgPool>,
    Path(cartao_id): Path<i32>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<FaturaDetalhe>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    let cartao = buscar_cartao(&mut conexao, cartao_id).await?;
    let hoje = hoje();
    let aberta = mes_da_fatura(
        hoje,
        cartao.dia_fechamento as u32,
        cartao.dia_vencimento as u32,
    );
    let mes = match filtro.mes.as_deref() {
        Some(texto) => intervalo_do_mes(Some(texto))?.1,
        None => aberta,
    };
    let chave = mes.format("%Y-%m").to_string();
    let chave_aberta = aberta.format("%Y-%m").to_string();
    gerar_previstos(&mut conexao, mes.max(aberta)).await?;

    let totais = totais_das_faturas(&mut conexao, &[cartao_id], None).await?;
    let mut chaves: Vec<String> = totais.iter().map(|t| t.fatura_mes.clone()).collect();
    chaves.push(chave.clone());
    chaves.push(chave_aberta.clone());
    chaves.sort();
    chaves.dedup();
    let faturas: Vec<Fatura> = chaves
        .iter()
        .filter_map(|k| {
            let inicio = inicio_do_mes(k)?;
            let valores = totais.iter().find(|t| &t.fatura_mes == k);
            Some(montar_fatura(&cartao, inicio, valores, hoje))
        })
        .collect();
    let fatura = faturas
        .iter()
        .find(|f| f.mes == chave)
        .cloned()
        .unwrap_or_else(|| montar_fatura(&cartao, mes, None, hoje));

    let sql = format!(
        "SELECT {COLUNAS_LANCAMENTO} FROM fin_lancamentos \
         WHERE cartao_id = $1 AND fatura_mes = $2 AND tipo = $3 ORDER BY data ASC, id ASC"
    );
    let itens = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(cartao_id)
        .bind(&chave)
        .bind("saida")
        .fetch_all(&mut *conexao)
        .await?;
    let pagamentos = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(cartao_id)
        .bind(&chave)
        .bind("pagamento_fatura")
        .fetch_all(&mut *conexao)
        .await?;

    let usado = usado_no_limite(&totais);
    Ok(Json(FaturaDetalhe {
        disponivel: cartao.limite - usado,
        cartao,
        fatura,
        itens,
        pagamentos,
        faturas,
        aberta: chave_aberta,
        usado,
    }))
}

#[derive(Deserialize)]
struct PagarFaturaDados {
    mes: String,
    valor: f64,
    conta_id: Option<i32>,
    data: Option<NaiveDate>,
}

async fn pagar_fatura(
    State(pool): State<PgPool>,
    Path(cartao_id): Path<i32>,
    envio: Envio,
    Corpo(dados): Corpo<PagarFaturaDados>,
) -> Result<Json<Value>, ErroApi> {
    let (chave, inicio, _) = intervalo_do_mes(Some(&dados.mes))?;
    let valor = valor_positivo(dados.valor)?;
    let data = dados.data.unwrap_or_else(hoje);

    let mut transacao = escrever(&pool).await?;
    if let Some(resposta) = envio.repetido(&mut transacao).await? {
        return Ok(resposta);
    }
    sqlx::query("SELECT 1 FROM fin_cartoes WHERE id = $1 FOR UPDATE")
        .bind(cartao_id)
        .execute(&mut *transacao)
        .await?;
    let cartao = buscar_cartao(&mut transacao, cartao_id).await?;
    let conta_id = dados
        .conta_id
        .or(cartao.conta_pagamento_id)
        .ok_or_else(|| ErroApi::ruim("Escolha de qual conta sai o pagamento."))?;
    conta_existe(&mut transacao, conta_id).await?;

    let (total, pago): (i64, i64) = sqlx::query_as(
        "SELECT \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'saida' AND pago), 0)::BIGINT, \
         COALESCE(SUM(valor) FILTER (WHERE tipo = 'pagamento_fatura'), 0)::BIGINT \
         FROM fin_lancamentos WHERE cartao_id = $1 AND fatura_mes = $2",
    )
    .bind(cartao_id)
    .bind(&chave)
    .fetch_one(&mut *transacao)
    .await?;
    let restante = total - pago;
    if restante <= 0 {
        return Err(ErroApi::ruim("Essa fatura não tem nada a pagar."));
    }
    if valor > restante {
        return Err(ErroApi::ruim(&format!(
            "Falta pagar só {} nessa fatura.",
            brl(restante)
        )));
    }

    let sql = format!(
        "INSERT INTO fin_lancamentos \
         (tipo, descricao, valor, data, conta_id, cartao_id, fatura_mes, pago) \
         VALUES ('pagamento_fatura', $1, $2, $3, $4, $5, $6, TRUE) RETURNING {COLUNAS_LANCAMENTO}"
    );
    let pagamento = sqlx::query_as::<_, Lancamento>(&sql)
        .bind(format!("Fatura {} {}", cartao.nome, inicio.format("%m/%Y")))
        .bind(valor)
        .bind(data)
        .bind(conta_id)
        .bind(cartao_id)
        .bind(&chave)
        .fetch_one(&mut *transacao)
        .await?;
    envio.concluir(transacao, pagamento).await
}

#[derive(Serialize, FromRow)]
struct Compra {
    #[serde(serialize_with = "ser_reais")]
    valor: i64,
    data: NaiveDate,
    fatura_mes: Option<String>,
    parcelas: i64,
    cartao_id: Option<i32>,
}

async fn ver_compra(
    State(pool): State<PgPool>,
    Path(lancamento_id): Path<i32>,
) -> Result<Json<Compra>, ErroApi> {
    let mut conexao = pool.acquire().await?;
    buscar_lancamento(&mut conexao, lancamento_id).await?;
    let compra = sqlx::query_as::<_, Compra>(
        "SELECT SUM(valor)::BIGINT AS valor, MIN(data) AS data, \
         MIN(fatura_mes) AS fatura_mes, COUNT(*) AS parcelas, \
         MIN(cartao_id) AS cartao_id FROM fin_lancamentos \
         WHERE id = $1 OR (grupo_parcela IS NOT NULL AND \
         grupo_parcela = (SELECT grupo_parcela FROM fin_lancamentos WHERE id = $1))",
    )
    .bind(lancamento_id)
    .fetch_one(&mut *conexao)
    .await?;
    Ok(Json(compra))
}

#[derive(Serialize, FromRow)]
struct LinhaOrcamento {
    categoria_id: i32,
    nome: String,
    cor: String,
    icone: String,
    #[serde(serialize_with = "ser_reais_opcional")]
    limite_padrao: Option<i64>,
    #[serde(serialize_with = "ser_reais_opcional")]
    limite_mes: Option<i64>,
    #[serde(serialize_with = "ser_reais")]
    gasto: i64,
    #[serde(serialize_with = "ser_reais")]
    previsto: i64,
}

#[derive(Serialize)]
struct Orcamentos {
    mes: String,
    categorias: Vec<LinhaOrcamento>,
    #[serde(serialize_with = "ser_reais")]
    sem_categoria: i64,
}

async fn listar_orcamentos(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<Orcamentos>, ErroApi> {
    let (mes, inicio, fim) = intervalo_do_mes(filtro.mes.as_deref())?;
    let mut conexao = pool.acquire().await?;
    gerar_previstos(&mut conexao, fim).await?;
    let categorias = sqlx::query_as::<_, LinhaOrcamento>(
        "SELECT c.id AS categoria_id, c.nome, c.cor, c.icone, \
         (SELECT o.limite FROM fin_orcamentos o WHERE o.categoria_id = c.id AND o.mes IS NULL) AS limite_padrao, \
         (SELECT o.limite FROM fin_orcamentos o WHERE o.categoria_id = c.id AND o.mes = $1) AS limite_mes, \
         COALESCE((SELECT SUM(l.valor) FROM fin_lancamentos l WHERE l.categoria_id = c.id \
             AND l.tipo = 'saida' AND l.pago AND l.data BETWEEN $2 AND $3), 0)::BIGINT AS gasto, \
         COALESCE((SELECT SUM(l.valor) FROM fin_lancamentos l WHERE l.categoria_id = c.id \
             AND l.tipo = 'saida' AND NOT l.pago AND l.data BETWEEN $2 AND $3), 0)::BIGINT AS previsto \
         FROM fin_categorias c WHERE c.tipo = 'saida' AND NOT c.arquivada ORDER BY c.nome COLLATE \"pt-BR-x-icu\", c.id",
    )
    .bind(&mes)
    .bind(inicio)
    .bind(fim)
    .fetch_all(&mut *conexao)
    .await?;
    let sem_categoria: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(valor), 0)::BIGINT FROM fin_lancamentos \
         WHERE tipo = 'saida' AND categoria_id IS NULL AND pago AND data BETWEEN $1 AND $2",
    )
    .bind(inicio)
    .bind(fim)
    .fetch_one(&mut *conexao)
    .await?;
    Ok(Json(Orcamentos {
        mes,
        categorias,
        sem_categoria,
    }))
}

#[derive(Deserialize)]
struct OrcamentoDados {
    categoria_id: i32,
    limite: f64,
    mes: Option<String>,
}

async fn definir_orcamento(
    State(pool): State<PgPool>,
    Corpo(dados): Corpo<OrcamentoDados>,
) -> Result<Json<Value>, ErroApi> {
    let limite = valor_positivo(dados.limite)?;
    let tipo: String = sqlx::query_scalar("SELECT tipo FROM fin_categorias WHERE id = $1")
        .bind(dados.categoria_id)
        .fetch_optional(&pool)
        .await?
        .ok_or_else(|| ErroApi::ruim(NAO_EXISTE_CATEGORIA))?;
    if tipo != "saida" {
        return Err(ErroApi::ruim("Orçamento só vale para categorias de saída."));
    }
    match dados.mes.as_deref() {
        None => {
            sqlx::query(
                "INSERT INTO fin_orcamentos (categoria_id, mes, limite) VALUES ($1, NULL, $2) \
                 ON CONFLICT (categoria_id) WHERE mes IS NULL DO UPDATE SET limite = EXCLUDED.limite",
            )
            .bind(dados.categoria_id)
            .bind(limite)
            .execute(&pool)
            .await?;
        }
        Some(texto) => {
            let (mes, _, _) = intervalo_do_mes(Some(texto))?;
            sqlx::query(
                "INSERT INTO fin_orcamentos (categoria_id, mes, limite) VALUES ($1, $2, $3) \
                 ON CONFLICT (categoria_id, mes) WHERE mes IS NOT NULL DO UPDATE SET limite = EXCLUDED.limite",
            )
            .bind(dados.categoria_id)
            .bind(mes)
            .bind(limite)
            .execute(&pool)
            .await?;
        }
    }
    Ok(Json(json!({"mensagem": "Orçamento salvo."})))
}

async fn remover_orcamento(
    State(pool): State<PgPool>,
    Path(categoria_id): Path<i32>,
    Consulta(filtro): Consulta<FiltroMes>,
) -> Result<Json<Value>, ErroApi> {
    let apagou = match filtro.mes.as_deref() {
        None => sqlx::query("DELETE FROM fin_orcamentos WHERE categoria_id = $1 AND mes IS NULL")
            .bind(categoria_id)
            .execute(&pool)
            .await?
            .rows_affected(),
        Some(texto) => {
            let (mes, _, _) = intervalo_do_mes(Some(texto))?;
            sqlx::query("DELETE FROM fin_orcamentos WHERE categoria_id = $1 AND mes = $2")
                .bind(categoria_id)
                .bind(mes)
                .execute(&pool)
                .await?
                .rows_affected()
        }
    };
    if apagou == 0 {
        return Err(ErroApi::nao_encontrado("Esse orçamento não existe mais."));
    }
    Ok(Json(json!({"mensagem": "Orçamento removido."})))
}

#[derive(Deserialize)]
struct FiltroRelatorio {
    ate: Option<String>,
    meses: Option<u32>,
}

#[derive(Serialize)]
struct MesRelatorio {
    mes: String,
    #[serde(serialize_with = "ser_reais")]
    entrou: i64,
    #[serde(serialize_with = "ser_reais")]
    saiu: i64,
    #[serde(serialize_with = "ser_reais")]
    a_receber: i64,
    #[serde(serialize_with = "ser_reais")]
    a_pagar: i64,
    #[serde(serialize_with = "ser_reais")]
    saldo: i64,
    previsto: bool,
}

#[derive(Serialize, FromRow)]
struct CategoriaNoMes {
    mes: String,
    categoria_id: Option<i32>,
    #[serde(serialize_with = "ser_reais")]
    total: i64,
}

#[derive(Serialize)]
struct Relatorio {
    meses: Vec<MesRelatorio>,
    categorias: Vec<CategoriaNoMes>,
}

async fn relatorio(
    State(pool): State<PgPool>,
    Consulta(filtro): Consulta<FiltroRelatorio>,
) -> Result<Json<Relatorio>, ErroApi> {
    let quantos = filtro.meses.unwrap_or(12).clamp(2, 36);
    let (_, inicio_ate, _) = intervalo_do_mes(filtro.ate.as_deref())?;
    let hoje = hoje();
    let mut conexao = pool.acquire().await?;
    gerar_previstos(&mut conexao, inicio_ate).await?;
    let ids_cartoes: Vec<i32> = sqlx::query_scalar("SELECT id FROM fin_cartoes")
        .fetch_all(&mut *conexao)
        .await?;
    let faturas = totais_das_faturas(&mut conexao, &ids_cartoes, None).await?;

    let periodos: Vec<(NaiveDate, NaiveDate)> = (0..quantos)
        .rev()
        .filter_map(|atras| inicio_ate.checked_sub_months(Months::new(atras)))
        .map(|inicio| (inicio, no_dia(inicio, 31)))
        .collect();
    let (primeiro, ultimo) = match (periodos.first(), periodos.last()) {
        (Some((inicio, _)), Some((_, fim))) => (*inicio, *fim),
        _ => return Err(ErroApi::ruim("Mês inválido.")),
    };
    let fins: Vec<NaiveDate> = periodos.iter().map(|(_, fim)| *fim).collect();

    let totais = totais_dos_periodos(&mut conexao, &periodos).await?;
    // Do mês atual em diante, o saldo conta também o que está previsto.
    let saldos: Vec<i64> = sqlx::query_scalar(
        "SELECT (COALESCE((SELECT SUM(saldo_inicial) FROM fin_contas WHERE NOT arquivada), 0) \
         + COALESCE(SUM(m.efeito), 0))::BIGINT \
         FROM UNNEST($1::DATE[]) WITH ORDINALITY AS p(fim, posicao) \
         LEFT JOIN ( \
             SELECT l.efeito, l.pago, l.data FROM ( \
                 SELECT conta_id AS conta, CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END AS efeito, pago, data \
                 FROM fin_lancamentos WHERE conta_id IS NOT NULL \
                 UNION ALL \
                 SELECT conta_destino_id, valor, pago, data FROM fin_lancamentos WHERE conta_destino_id IS NOT NULL \
             ) l JOIN fin_contas c ON c.id = l.conta AND NOT c.arquivada \
         ) m ON m.data <= p.fim AND (m.pago OR p.fim >= $2) \
         GROUP BY p.posicao ORDER BY p.posicao",
    )
    .bind(&fins)
    .bind(hoje)
    .fetch_all(&mut *conexao)
    .await?;
    let categorias = sqlx::query_as::<_, CategoriaNoMes>(
        "SELECT TO_CHAR(data, 'YYYY-MM') AS mes, categoria_id, SUM(valor)::BIGINT AS total \
         FROM fin_lancamentos WHERE tipo = 'saida' AND pago AND data BETWEEN $1 AND $2 \
         GROUP BY 1, 2 ORDER BY 1, 2",
    )
    .bind(primeiro)
    .bind(ultimo)
    .fetch_all(&mut *conexao)
    .await?;

    let meses = periodos
        .iter()
        .zip(totais)
        .zip(saldos)
        .map(|(((inicio, fim), t), saldo)| {
            let mes = inicio.format("%Y-%m").to_string();
            let previsto = *fim >= hoje;
            let a_descontar: i64 = if previsto {
                faturas
                    .iter()
                    .filter(|f| f.fatura_mes <= mes)
                    .map(TotalFatura::falta)
                    .sum()
            } else {
                0
            };
            MesRelatorio {
                mes,
                entrou: t.entrou,
                saiu: t.saiu,
                a_receber: t.a_receber,
                a_pagar: t.a_pagar,
                saldo: saldo - a_descontar,
                previsto,
            }
        })
        .collect();
    Ok(Json(Relatorio { meses, categorias }))
}

#[derive(Deserialize)]
struct LoteDados {
    acao: String,
    ids: Vec<i32>,
    categoria_id: Option<i32>,
}

const IDS_COM_PARCELAS: &str = "(id = ANY($1) OR grupo_parcela IN \
     (SELECT grupo_parcela FROM fin_lancamentos WHERE id = ANY($1) AND grupo_parcela IS NOT NULL))";

async fn lancamentos_em_lote(
    State(pool): State<PgPool>,
    Corpo(dados): Corpo<LoteDados>,
) -> Result<Json<Value>, ErroApi> {
    if dados.ids.is_empty() {
        return Err(ErroApi::ruim("Selecione ao menos um lançamento."));
    }
    if dados.ids.len() > 1000 {
        return Err(ErroApi::ruim("Selecione no máximo 1000 lançamentos de uma vez."));
    }
    let mut transacao = escrever(&pool).await?;
    let alterados = match dados.acao.as_str() {
        "apagar" => {
            conferir_metas(&mut transacao, &dados.ids).await?;
            let metas: Vec<Option<i32>> = sqlx::query_scalar(&format!(
                "DELETE FROM fin_lancamentos WHERE {IDS_COM_PARCELAS} RETURNING meta_id"
            ))
            .bind(&dados.ids)
            .fetch_all(&mut *transacao)
            .await?;
            let mut afetadas: Vec<i32> = metas.iter().flatten().copied().collect();
            afetadas.sort_unstable();
            afetadas.dedup();
            for meta_id in afetadas {
                atualizar_conclusao(&mut transacao, meta_id).await?;
            }
            metas.len() as u64
        }
        "categoria" => {
            let tipos: Vec<&str> = match dados.categoria_id {
                Some(id) => {
                    let tipo: String =
                        sqlx::query_scalar("SELECT tipo FROM fin_categorias WHERE id = $1")
                            .bind(id)
                            .fetch_optional(&mut *transacao)
                            .await?
                            .ok_or_else(|| ErroApi::ruim(NAO_EXISTE_CATEGORIA))?;
                    if tipo == "entrada" { vec!["entrada"] } else { vec!["saida"] }
                }
                None => vec!["entrada", "saida"],
            };
            sqlx::query(&format!(
                "UPDATE fin_lancamentos SET categoria_id = $2 \
                 WHERE {IDS_COM_PARCELAS} AND tipo = ANY($3)"
            ))
            .bind(&dados.ids)
            .bind(dados.categoria_id)
            .bind(&tipos)
            .execute(&mut *transacao)
            .await?
            .rows_affected()
        }
        "pagar" => sqlx::query(
            "UPDATE fin_lancamentos SET pago = TRUE, data = LEAST(data, $2) \
             WHERE id = ANY($1) AND cartao_id IS NULL AND meta_id IS NULL \
             AND NOT (pago AND data <= $2)",
        )
        .bind(&dados.ids)
        .bind(hoje())
        .execute(&mut *transacao)
        .await?
        .rows_affected(),
        _ => return Err(ErroApi::ruim("Ação inválida.")),
    };
    transacao.commit().await?;
    Ok(Json(json!({"alterados": alterados})))
}
