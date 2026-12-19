import calendar
from datetime import date, time, timedelta
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from psycopg2.extras import RealDictCursor

from database import get_db_connection

router = APIRouter(tags=["Agenda"])

Recorrencia = Literal["diaria", "semanal", "mensal", "anual"]
Cor = Literal["azul", "verde", "roxo", "rosa", "laranja", "amarelo", "vermelho", "cinza"]


class TarefaCreate(BaseModel):
    titulo: str
    descricao: str = ""
    data_tarefa: date
    hora_inicio: Optional[time] = None
    hora_fim: Optional[time] = None
    recorrencia: Optional[Recorrencia] = None
    categoria_id: Optional[int] = None


class TarefaUpdate(BaseModel):
    """Só os campos enviados mudam. Mandar null limpa o campo (ex.: hora_inicio null = dia inteiro)."""
    concluida: Optional[bool] = None
    titulo: Optional[str] = None
    descricao: Optional[str] = None
    data_tarefa: Optional[date] = None
    hora_inicio: Optional[time] = None
    hora_fim: Optional[time] = None
    recorrencia: Optional[Recorrencia] = None
    categoria_id: Optional[int] = None


class CategoriaCreate(BaseModel):
    nome: str
    cor: Cor = "azul"


class CategoriaUpdate(BaseModel):
    nome: Optional[str] = None
    cor: Optional[Cor] = None


def _validar_horario(inicio: Optional[time], fim: Optional[time]):
    if fim is not None and inicio is None:
        raise HTTPException(status_code=400, detail="Informe o horário de início antes do término.")
    if inicio is not None and fim is not None and fim <= inicio:
        raise HTTPException(status_code=400, detail="O término precisa ser depois do início.")


def _validar_categoria(cursor, categoria_id: Optional[int]):
    if categoria_id is None:
        return
    cursor.execute("SELECT 1 FROM agenda_categorias WHERE id = %s", (categoria_id,))
    if cursor.fetchone() is None:
        raise HTTPException(status_code=400, detail="Essa categoria não existe mais.")


def _proxima_data(d: date, recorrencia: str) -> date:
    if recorrencia == "diaria":
        return d + timedelta(days=1)
    if recorrencia == "semanal":
        return d + timedelta(weeks=1)
    if recorrencia == "mensal":
        ano, mes = (d.year + 1, 1) if d.month == 12 else (d.year, d.month + 1)
    else:  # anual
        ano, mes = d.year + 1, d.month
    # dia 31 num mês de 30 dias (ou 29/02 fora do bissexto) cai no último dia do mês
    return date(ano, mes, min(d.day, calendar.monthrange(ano, mes)[1]))


def _nome_categoria(nome: Optional[str]) -> str:
    nome = (nome or "").strip()
    if not nome:
        raise HTTPException(status_code=400, detail="Dê um nome para a categoria.")
    if len(nome) > 40:
        raise HTTPException(status_code=400, detail="O nome da categoria pode ter no máximo 40 letras.")
    return nome


# ---------------- Compromissos ----------------

@router.get("/api/agenda")
def get_tarefas(ano: int = None, mes: int = None):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    ordem = "ORDER BY data_tarefa ASC, hora_inicio ASC NULLS FIRST, id ASC"
    if ano and mes:
        cursor.execute(
            f"SELECT * FROM agenda_tarefas WHERE TO_CHAR(data_tarefa, 'YYYY-MM') = %s {ordem};",
            (f"{ano}-{mes:02d}",),
        )
    else:
        cursor.execute(f"SELECT * FROM agenda_tarefas {ordem};")
    tarefas = cursor.fetchall()
    cursor.close()
    conn.close()
    return tarefas


@router.post("/api/agenda")
def criar_tarefa(tarefa: TarefaCreate):
    if not tarefa.titulo.strip():
        raise HTTPException(status_code=400, detail="Dê um título para o compromisso.")
    _validar_horario(tarefa.hora_inicio, tarefa.hora_fim)
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        _validar_categoria(cursor, tarefa.categoria_id)
        cursor.execute(
            """
            INSERT INTO agenda_tarefas
                (titulo, descricao, data_tarefa, hora_inicio, hora_fim, recorrencia, categoria_id)
            VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id
            """,
            (
                tarefa.titulo.strip(),
                tarefa.descricao,
                tarefa.data_tarefa,
                tarefa.hora_inicio,
                tarefa.hora_fim,
                tarefa.recorrencia,
                tarefa.categoria_id,
            ),
        )
        novo_id = cursor.fetchone()[0]
        conn.commit()
    finally:
        cursor.close()
        conn.close()
    return {"mensagem": "Tarefa adicionada à agenda!", "id": novo_id}


@router.put("/api/agenda/{tarefa_id}")
def atualizar_tarefa(tarefa_id: int, dados: TarefaUpdate):
    campos = dados.model_dump(exclude_unset=True)
    if "titulo" in campos and not (campos["titulo"] or "").strip():
        raise HTTPException(status_code=400, detail="Dê um título para o compromisso.")
    if "data_tarefa" in campos and campos["data_tarefa"] is None:
        raise HTTPException(status_code=400, detail="O compromisso precisa de uma data.")
    if campos.get("concluida", False) is None:
        campos.pop("concluida")
    if "descricao" in campos and campos["descricao"] is None:
        campos["descricao"] = ""

    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cursor.execute("SELECT * FROM agenda_tarefas WHERE id = %s", (tarefa_id,))
        atual = cursor.fetchone()
        if atual is None:
            raise HTTPException(status_code=404, detail="Esse compromisso não existe mais.")

        final = {**atual, **campos}
        _validar_horario(final["hora_inicio"], final["hora_fim"])
        if "categoria_id" in campos:
            _validar_categoria(cursor, campos["categoria_id"])

        if campos:
            # as chaves vêm do modelo TarefaUpdate, não do usuário; os valores vão por %s
            sets = ", ".join(f"{k} = %s" for k in campos)
            cursor.execute(
                f"UPDATE agenda_tarefas SET {sets} WHERE id = %s",
                (*campos.values(), tarefa_id),
            )

        # Concluiu um compromisso que se repete: cria o próximo (uma vez só)
        proxima = None
        if campos.get("concluida") and final["recorrencia"] and not atual["recorrencia_gerada"]:
            proxima = _proxima_data(final["data_tarefa"], final["recorrencia"])
            cursor.execute(
                """
                INSERT INTO agenda_tarefas
                    (titulo, descricao, data_tarefa, hora_inicio, hora_fim, recorrencia, categoria_id)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    final["titulo"],
                    final["descricao"],
                    proxima,
                    final["hora_inicio"],
                    final["hora_fim"],
                    final["recorrencia"],
                    final["categoria_id"],
                ),
            )
            cursor.execute("UPDATE agenda_tarefas SET recorrencia_gerada = TRUE WHERE id = %s", (tarefa_id,))

        conn.commit()
    finally:
        cursor.close()
        conn.close()
    return {"mensagem": "Compromisso atualizado!", "proxima": proxima}


@router.delete("/api/agenda/{tarefa_id}")
def deletar_tarefa(tarefa_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM agenda_tarefas WHERE id = %s", (tarefa_id,))
    apagou = cursor.rowcount
    conn.commit()
    cursor.close()
    conn.close()
    if not apagou:
        raise HTTPException(status_code=404, detail="Esse compromisso não existe mais.")
    return {"mensagem": "Tarefa removida!"}


# ---------------- Categorias ----------------

@router.get("/api/agenda/categorias")
def listar_categorias():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT id, nome, cor FROM agenda_categorias ORDER BY nome ASC, id ASC;")
    categorias = cursor.fetchall()
    cursor.close()
    conn.close()
    return categorias


@router.post("/api/agenda/categorias")
def criar_categoria(categoria: CategoriaCreate):
    nome = _nome_categoria(categoria.nome)
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        "INSERT INTO agenda_categorias (nome, cor) VALUES (%s, %s) RETURNING id, nome, cor",
        (nome, categoria.cor),
    )
    nova = cursor.fetchone()
    conn.commit()
    cursor.close()
    conn.close()
    return nova


@router.put("/api/agenda/categorias/{categoria_id}")
def atualizar_categoria(categoria_id: int, dados: CategoriaUpdate):
    campos = {k: v for k, v in dados.model_dump(exclude_unset=True).items() if v is not None}
    if "nome" in campos:
        campos["nome"] = _nome_categoria(campos["nome"])
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    try:
        if campos:
            sets = ", ".join(f"{k} = %s" for k in campos)
            cursor.execute(
                f"UPDATE agenda_categorias SET {sets} WHERE id = %s RETURNING id, nome, cor",
                (*campos.values(), categoria_id),
            )
        else:
            cursor.execute("SELECT id, nome, cor FROM agenda_categorias WHERE id = %s", (categoria_id,))
        categoria = cursor.fetchone()
        if categoria is None:
            raise HTTPException(status_code=404, detail="Essa categoria não existe mais.")
        conn.commit()
    finally:
        cursor.close()
        conn.close()
    return categoria


@router.delete("/api/agenda/categorias/{categoria_id}")
def deletar_categoria(categoria_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    # os compromissos dessa categoria ficam sem categoria (ON DELETE SET NULL)
    cursor.execute("DELETE FROM agenda_categorias WHERE id = %s", (categoria_id,))
    apagou = cursor.rowcount
    conn.commit()
    cursor.close()
    conn.close()
    if not apagou:
        raise HTTPException(status_code=404, detail="Essa categoria não existe mais.")
    return {"mensagem": "Categoria removida!"}
