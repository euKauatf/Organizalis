from fastapi import APIRouter
from pydantic import BaseModel
from datetime import date
from database import get_db_connection
from psycopg2.extras import RealDictCursor

router = APIRouter(tags=["Finanças"])

class TransacaoCreate(BaseModel):
    tipo: str
    descricao: str
    categoria: str
    metodo_pgto: str
    valor: float
    data: date

class MetaCreate(BaseModel):
    tipo: str = "meta"
    titulo: str
    valor_alvo: float
    valor_atual: float = 0.0

class MetaDeposito(BaseModel):
    valor_adicional: float

class GastoFixoCreate(BaseModel):
    mes_referencia: str
    descricao: str
    valor_estimado: float
    data_vencimento: date
    valor_pago: float = 0.0
    pago: bool = False

class GastoFixoUpdate(BaseModel):
    pago: bool
    valor_pago: float

class ResumoMensalUpdate(BaseModel):
    salario_mes: float
    salario_investido: float
    reserva_meta: float
    reserva_emergencial: float

class RegraCreate(BaseModel):
    titulo: str
    porcentagem: float
    tipo_alvo: str = "geral"

@router.get("/api/transacoes")
def get_transacoes(ano: int = None, mes: int = None):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    if ano and mes:
        mes_formatado = f"{ano}-{mes:02d}" 
        cursor.execute("SELECT * FROM transacoes WHERE TO_CHAR(data, 'YYYY-MM') = %s ORDER BY data DESC;", (mes_formatado,))
    else:
        cursor.execute("SELECT * FROM transacoes ORDER BY data DESC;")
    transacoes = cursor.fetchall()
    cursor.close()
    conn.close()
    return transacoes

@router.post("/api/transacoes")
def criar_transacao(nova_transacao: TransacaoCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO transacoes (tipo, descricao, categoria, metodo_pgto, valor, data) VALUES (%s, %s, %s, %s, %s, %s)",
        (nova_transacao.tipo, nova_transacao.descricao, nova_transacao.categoria, nova_transacao.metodo_pgto, nova_transacao.valor, nova_transacao.data)
    )
    conn.commit() 
    cursor.close()
    conn.close()
    return {"mensagem": "Transação salva com sucesso!"}

@router.put("/api/transacoes/{transacao_id}")
def editar_transacao(transacao_id: int, t: TransacaoCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE transacoes SET tipo=%s, descricao=%s, categoria=%s, metodo_pgto=%s, valor=%s, data=%s WHERE id=%s",
        (t.tipo, t.descricao, t.categoria, t.metodo_pgto, t.valor, t.data, transacao_id)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Transação atualizada!"}

@router.delete("/api/transacoes/{transacao_id}")
def deletar_transacao(transacao_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM transacoes WHERE id = %s", (transacao_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Transação apagada com sucesso!"}

@router.get("/api/metas")
def get_metas():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM metas_investimentos ORDER BY id DESC;")
    metas = cursor.fetchall()
    cursor.close()
    conn.close()
    return metas

@router.post("/api/metas")
def criar_meta(nova_meta: MetaCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO metas_investimentos (tipo, titulo, valor_alvo, valor_atual) VALUES (%s, %s, %s, %s)",
        (nova_meta.tipo, nova_meta.titulo, nova_meta.valor_alvo, nova_meta.valor_atual)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Meta salva com sucesso!"}

@router.delete("/api/metas/{meta_id}")
def deletar_meta(meta_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM metas_investimentos WHERE id = %s", (meta_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Meta apagada com sucesso!"}

@router.put("/api/metas/{meta_id}/depositar")
def depositar_meta(meta_id: int, deposito: MetaDeposito):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT titulo FROM metas_investimentos WHERE id = %s", (meta_id,))
    meta = cursor.fetchone()
    if not meta:
        cursor.close()
        conn.close()
        return {"erro": "Meta não encontrada"}, 404

    cursor.execute("UPDATE metas_investimentos SET valor_atual = valor_atual + %s WHERE id = %s", (deposito.valor_adicional, meta_id))
    cursor.execute(
        "INSERT INTO transacoes (tipo, descricao, categoria, metodo_pgto, valor, data) VALUES (%s, %s, %s, %s, %s, %s)",
        ("saida", f"Aporte Meta: {meta['titulo']}", "Investimento/Meta", "Pix", deposito.valor_adicional, date.today())
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Depósito realizado e transação registrada!"}

@router.get("/api/gastos_fixos")
def get_gastos_fixos(mes_referencia: str):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM gastos_fixos WHERE mes_referencia = %s ORDER BY data_vencimento ASC;", (mes_referencia,))
    gastos = cursor.fetchall()
    cursor.close()
    conn.close()
    return gastos

@router.post("/api/gastos_fixos")
def criar_gasto_fixo(gasto: GastoFixoCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO gastos_fixos (mes_referencia, descricao, valor_estimado, valor_pago, pago, data_vencimento) VALUES (%s, %s, %s, %s, %s, %s)",
        (gasto.mes_referencia, gasto.descricao, gasto.valor_estimado, gasto.valor_pago, gasto.pago, gasto.data_vencimento)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Gasto fixo criado com sucesso!"}

@router.put("/api/gastos_fixos/{gasto_id}/pagar")
def atualizar_pagamento_gasto(gasto_id: int, dados: GastoFixoUpdate):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM gastos_fixos WHERE id = %s", (gasto_id,))
    gasto = cursor.fetchone()
    if not gasto:
        cursor.close()
        conn.close()
        return {"erro": "Gasto não encontrado"}, 404

    cursor.execute("UPDATE gastos_fixos SET pago = %s, valor_pago = %s WHERE id = %s", (dados.pago, dados.valor_pago, gasto_id))
    
    if not dados.pago and gasto['pago']:
        cursor.execute(
            """DELETE FROM transacoes WHERE id = (
                SELECT id FROM transacoes WHERE descricao = %s AND categoria = 'Gastos Fixos' AND valor = %s
                ORDER BY id DESC LIMIT 1)""",
            (f"Conta Paga: {gasto['descricao']}", gasto['valor_pago'])
        )

    if dados.pago and not gasto['pago']:
        cursor.execute(
            "INSERT INTO transacoes (tipo, descricao, categoria, metodo_pgto, valor, data) VALUES (%s, %s, %s, %s, %s, %s)",
            ("saida", f"Conta Paga: {gasto['descricao']}", "Gastos Fixos", "Pix", dados.valor_pago, date.today())
        )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Status de pagamento atualizado!"}

@router.delete("/api/gastos_fixos/{gasto_id}")
def deletar_gasto_fixo(gasto_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM gastos_fixos WHERE id = %s", (gasto_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Gasto fixo apagado com sucesso!"}

@router.get("/api/resumo/{mes_referencia}")
def get_resumo(mes_referencia: str):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM resumo_mensal WHERE mes_referencia = %s", (mes_referencia,))
    resumo = cursor.fetchone()
    if not resumo:
        resumo = {"mes_referencia": mes_referencia, "salario_mes": 0.0, "salario_investido": 0.0, "reserva_meta": 0.0, "reserva_emergencial": 0.0}
    cursor.close()
    conn.close()
    return resumo

@router.put("/api/resumo/{mes_referencia}")
def atualizar_resumo(mes_referencia: str, dados: ResumoMensalUpdate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO resumo_mensal (mes_referencia, salario_mes, salario_investido, reserva_meta, reserva_emergencial)
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (mes_referencia) DO UPDATE SET
        salario_mes = EXCLUDED.salario_mes, salario_investido = EXCLUDED.salario_investido,
        reserva_meta = EXCLUDED.reserva_meta, reserva_emergencial = EXCLUDED.reserva_emergencial;
        """,
        (mes_referencia, dados.salario_mes, dados.salario_investido, dados.reserva_meta, dados.reserva_emergencial)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Resumo atualizado com sucesso!"}

@router.get("/api/regras")
def get_regras():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM regras_dinheiro ORDER BY id DESC;")
    regras = cursor.fetchall()
    cursor.close()
    conn.close()
    return regras

@router.post("/api/regras")
def criar_regra(regra: RegraCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO regras_dinheiro (titulo, porcentagem, tipo_alvo) VALUES (%s, %s, %s)",
        (regra.titulo, regra.porcentagem, regra.tipo_alvo)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Regra criada com sucesso!"}

@router.delete("/api/regras/{regra_id}")
def deletar_regra(regra_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM regras_dinheiro WHERE id = %s", (regra_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Regra apagada com sucesso!"}