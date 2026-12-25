use axum::{
    body::{Body, to_bytes},
    http::{Request, header::CONTENT_TYPE},
};
use sqlx::Executor;

use super::*;
use crate::{Ligada, conexao::Conexao, criar_pool, estrutura};

fn dia(texto: &str) -> NaiveDate {
    texto.parse().unwrap()
}

fn mes(chave: &str) -> NaiveDate {
    inicio_do_mes(chave).unwrap()
}

fn item(id: i32, compra: i32, data: &str, fatura: &str) -> ItemDeCompra {
    ItemDeCompra {
        id,
        compra,
        data: dia(data),
        fatura_mes: Some(fatura.to_string()),
        pago: true,
    }
}

fn mudar(
    itens: &[ItemDeCompra],
    pagas: &[&str],
    hoje: &str,
    antes: (u32, u32),
    depois: (u32, u32),
) -> Vec<(i32, String)> {
    let aberta = mes_da_fatura(dia(hoje), depois.0, depois.1);
    let dias = DiasNovos {
        fechamento: depois.0,
        vencimento: depois.1,
        aberta,
        corte: aberta.min(mes_da_fatura(dia(hoje), antes.0, antes.1)),
    };
    novas_faturas(itens, &pagas.iter().map(|m| mes(m)).collect(), &dias)
        .into_iter()
        .map(|(id, mes)| (id, mes.format("%Y-%m").to_string()))
        .collect()
}

fn em(lista: &[(i32, &str)]) -> Vec<(i32, String)> {
    lista.iter().map(|(id, mes)| (*id, mes.to_string())).collect()
}

#[test]
fn parcelas_do_fim_do_mes_ficam_uma_por_fatura() {
    let compra = [
        item(1, 1, "2026-12-31", "2027-01"),
        item(2, 1, "2027-01-31", "2027-02"),
        item(3, 1, "2027-02-28", "2027-03"),
    ];
    assert_eq!(
        mudar(&compra, &[], "2026-12-31", (5, 15), (30, 10)),
        em(&[(1, "2027-02"), (2, "2027-03"), (3, "2027-04")])
    );
}

#[test]
fn parcela_ja_cobrada_fica_e_as_outras_seguem_dela() {
    let compra = [
        item(1, 1, "2026-10-10", "2026-11"),
        item(2, 1, "2026-11-10", "2026-12"),
        item(3, 1, "2026-12-10", "2027-01"),
    ];
    assert_eq!(mudar(&compra, &["2026-11", "2026-12"], "2026-12-24", (5, 15), (20, 28)), []);
}

#[test]
fn fatura_encerrada_e_paga_nao_recebe_compra() {
    let compra = [item(1, 1, "2026-12-10", "2027-01")];
    assert_eq!(mudar(&compra, &["2026-12"], "2026-12-24", (5, 15), (20, 28)), []);
    assert_eq!(
        mudar(&compra, &[], "2026-12-24", (5, 15), (20, 28)),
        em(&[(1, "2026-12")])
    );
}

#[test]
fn compra_da_fatura_aberta_vai_quando_os_dias_atrasam_a_fatura() {
    let compra = [item(1, 1, "2026-12-10", "2027-01")];
    assert_eq!(
        mudar(&compra, &[], "2026-12-24", (5, 15), (5, 3)),
        em(&[(1, "2027-02")])
    );
    assert_eq!(mudar(&compra, &["2027-01"], "2026-12-24", (5, 15), (5, 3)), []);
}

struct Api(Ligada);

impl Api {
    async fn pedir(&self, metodo: &str, caminho: &str, corpo: Value) -> (u16, Value) {
        let pedido = Request::builder()
            .method(metodo)
            .uri(format!("/api/financas{caminho}"))
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(corpo.to_string()))
            .unwrap();
        let resposta = self.0.atender(pedido).await;
        let codigo = resposta.status().as_u16();
        let bytes = to_bytes(resposta.into_body(), usize::MAX).await.unwrap();
        (codigo, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
    }

    async fn certo(&self, metodo: &str, caminho: &str, corpo: Value) -> Value {
        let (codigo, resposta) = self.pedir(metodo, caminho, corpo).await;
        assert_eq!(codigo, 200, "{metodo} {caminho}: {resposta}");
        resposta
    }

    async fn ler(&self, caminho: &str) -> Value {
        self.certo("GET", caminho, Value::Null).await
    }

    async fn lancar(&self, extra: Value) -> Value {
        self.certo("POST", "/lancamentos", saida(extra)).await
    }

    async fn saldo(&self) -> f64 {
        self.ler("/resumo").await["saldo_total"].as_f64().unwrap()
    }

    async fn pendentes(&self, data: NaiveDate) -> Vec<i64> {
        let resumo = self
            .ler(&format!("/resumo?mes={}", data.format("%Y-%m")))
            .await;
        let pendentes = resumo["pendentes"].as_array().unwrap();
        pendentes.iter().map(|l| l["id"].as_i64().unwrap()).collect()
    }

    async fn fatura_de(&self, lancamento: &Value) -> Value {
        self.ler(&format!("/lancamentos/{}/compra", lancamento["id"]))
            .await["fatura_mes"]
            .clone()
    }
}

fn saida(extra: Value) -> Value {
    let mut dados = json!({"tipo": "saida", "descricao": "Teste", "valor": 100, "data": hoje()});
    dados
        .as_object_mut()
        .unwrap()
        .extend(extra.as_object().unwrap().clone());
    dados
}

/// Cria um banco só dele no PostgreSQL deste computador e o apaga no fim. A senha vem em
/// `ORGANIZALIS_TESTE_SENHA`.
#[tokio::test]
#[ignore = "precisa do PostgreSQL deste computador"]
async fn pagamentos_e_faturas_no_banco() {
    let senha = std::env::var("ORGANIZALIS_TESTE_SENHA").unwrap();
    let banco = format!("fin_teste_{}", uuid::Uuid::new_v4().simple());
    let geral = criar_pool(&Conexao::deste_computador(senha.clone(), "postgres".into()), 1);
    geral
        .execute(format!("CREATE DATABASE {banco}").as_str())
        .await
        .unwrap();
    let ligada = Ligada::nova(&Conexao::deste_computador(senha, banco.clone()), 3, Router::new());
    let pool = ligada.pool().clone();
    let resultado = tokio::spawn(async move {
        assert!(estrutura::criar_conta(ligada.pool()).await.is_ok());
        let api = Api(ligada);
        conferir_pagamentos(&api).await;
        conferir_faturas(&api).await;
    })
    .await;
    pool.close().await;
    geral
        .execute(format!("DROP DATABASE {banco} WITH (FORCE)").as_str())
        .await
        .unwrap();
    resultado.unwrap();
}

async fn conferir_pagamentos(api: &Api) {
    let amanha = hoje().succ_opt().unwrap();
    let ontem = hoje().pred_opt().unwrap();
    let conta = api
        .certo("POST", "/contas", json!({"nome": "Banco", "saldo_inicial": 1000}))
        .await["id"]
        .clone();
    let outra = api
        .certo("POST", "/contas", json!({"nome": "Outra", "saldo_inicial": 0}))
        .await["id"]
        .clone();
    let previsto = |data| saida(json!({"conta_id": conta, "pago": false, "data": data}));

    let agendado = api.lancar(json!({"conta_id": conta, "data": amanha})).await;
    let id = agendado["id"].as_i64().unwrap();
    assert_eq!(api.saldo().await, 1000.0);
    assert_eq!(api.pendentes(amanha).await, [id]);

    let pagar = format!("/lancamentos/{id}/pagar");
    let pago = api.certo("PUT", &pagar, json!({"pago": true})).await;
    assert_eq!(pago["data"], json!(hoje()));
    assert_eq!(api.saldo().await, 900.0);
    assert!(api.pendentes(amanha).await.is_empty());

    let desfeito = api
        .certo("PUT", &pagar, json!({"pago": false, "data": amanha}))
        .await;
    assert_eq!(desfeito["data"], json!(amanha));
    assert_eq!(api.saldo().await, 1000.0);

    let atrasado = api.certo("POST", "/lancamentos", previsto(ontem)).await;
    let ids = [id, atrasado["id"].as_i64().unwrap()];
    let lote = json!({"acao": "pagar", "ids": ids});
    let r = api.certo("POST", "/lancamentos/lote", lote.clone()).await;
    assert_eq!(r["alterados"], 2);
    assert_eq!(api.saldo().await, 800.0);
    let r = api.certo("POST", "/lancamentos/lote", lote).await;
    assert_eq!(r["alterados"], 0);
    let compra = api
        .ler(&format!("/lancamentos/{}/compra", atrasado["id"]))
        .await;
    assert_eq!(compra["data"], json!(ontem));

    let novo = api.certo("POST", "/lancamentos", previsto(amanha)).await;
    let pagar = format!("/lancamentos/{}/pagar", novo["id"]);
    let pago = api
        .certo("PUT", &pagar, json!({"pago": true, "conta_id": outra, "valor": 40}))
        .await;
    assert_eq!((&pago["conta_id"], pago["valor"].as_f64()), (&outra, Some(40.0)));
    let (codigo, _) = api
        .pedir("PUT", &pagar, json!({"pago": true, "conta_id": 999_999}))
        .await;
    assert_eq!(codigo, 400);

    let transferencia = api
        .lancar(json!({"tipo": "transferencia", "conta_id": conta, "conta_destino_id": outra, "pago": false}))
        .await;
    let pagar = format!("/lancamentos/{}/pagar", transferencia["id"]);
    let (codigo, _) = api
        .pedir("PUT", &pagar, json!({"pago": true, "conta_id": outra}))
        .await;
    assert_eq!(codigo, 400);
}

async fn conferir_faturas(api: &Api) {
    let cartao = |fecha, vence| json!({"nome": "Cartão", "limite": 5000, "dia_fechamento": fecha, "dia_vencimento": vence});
    let id = api.certo("POST", "/cartoes", cartao(5, 15)).await["id"].clone();
    let antiga = hoje()
        .checked_sub_months(Months::new(4))
        .unwrap()
        .with_day(12)
        .unwrap();
    let dados = |descricao: &str, data: NaiveDate, parcelas: i32| {
        json!({"descricao": descricao, "cartao_id": id, "data": data, "parcelas": parcelas})
    };
    let livro = api.lancar(dados("Livro", antiga, 1)).await;
    let fatura = livro["fatura_mes"].clone();
    let conta = api.ler("/contas").await[0]["id"].clone();
    api.certo(
        "POST",
        &format!("/cartoes/{id}/fatura/pagar"),
        json!({"mes": fatura, "valor": 100, "conta_id": conta}),
    )
    .await;
    api.certo("PUT", &format!("/cartoes/{id}"), cartao(20, 28)).await;
    assert_eq!(api.fatura_de(&livro).await, fatura);

    let editar = format!("/lancamentos/{}", livro["id"]);
    let editado = api
        .certo("PUT", &editar, saida(dados("Livro novo", antiga, 1)))
        .await;
    assert_eq!((&editado["id"], &editado["fatura_mes"]), (&livro["id"], &fatura));
    let aberta = api
        .ler(&format!("/cartoes/{id}/fatura?mes={}", fatura.as_str().unwrap()))
        .await;
    assert_eq!(aberta["fatura"]["status"], "paga");

    let parcelada = api
        .certo("PUT", &editar, saida(dados("Livro novo", antiga, 3)))
        .await;
    let primeira = mes(fatura.as_str().unwrap());
    let todas = api.ler(&format!("/cartoes/{id}/fatura")).await;
    let com_compra: Vec<&str> = todas["faturas"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|f| f["total"].as_f64().unwrap() > 0.0)
        .map(|f| f["mes"].as_str().unwrap())
        .collect();
    let esperadas = [primeira, mes_seguinte(primeira), mes_seguinte(mes_seguinte(primeira))];
    assert_eq!(com_compra, esperadas.map(|m| m.format("%Y-%m").to_string()));
    assert_eq!(parcelada["fatura_mes"], fatura);

    let outro_dia = antiga.with_day(13).unwrap();
    let mudou = api
        .certo("PUT", &editar, saida(dados("Livro novo", outro_dia, 1)))
        .await;
    assert_eq!(
        mudou["fatura_mes"],
        json!(mes_da_fatura(outro_dia, 20, 28).format("%Y-%m").to_string())
    );
}
