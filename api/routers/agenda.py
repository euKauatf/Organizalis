from fastapi import APIRouter
from pydantic import BaseModel
from datetime import date
from typing import Optional
from database import get_db_connection
from psycopg2.extras import RealDictCursor

router = APIRouter(tags=["Agenda"])

class TarefaCreate(BaseModel):
    titulo: str
    descricao: str = ""
    data_tarefa: date

class TarefaUpdate(BaseModel):
    concluida: Optional[bool] = None
    titulo: Optional[str] = None
    descricao: Optional[str] = None
    data_tarefa: Optional[date] = None

@router.get("/api/agenda")
def get_tarefas(ano: int = None, mes: int = None):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    if ano and mes:
        mes_formatado = f"{ano}-{mes:02d}"
        cursor.execute("SELECT * FROM agenda_tarefas WHERE TO_CHAR(data_tarefa, 'YYYY-MM') = %s ORDER BY data_tarefa ASC, id ASC;", (mes_formatado,))
    else:
        cursor.execute("SELECT * FROM agenda_tarefas ORDER BY data_tarefa ASC, id ASC;")
    tarefas = cursor.fetchall()
    cursor.close()
    conn.close()
    return tarefas

@router.post("/api/agenda")
def criar_tarefa(tarefa: TarefaCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO agenda_tarefas (titulo, descricao, data_tarefa) VALUES (%s, %s, %s)",
        (tarefa.titulo, tarefa.descricao, tarefa.data_tarefa)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Tarefa adicionada à agenda!"}

@router.put("/api/agenda/{tarefa_id}")
def atualizar_tarefa(tarefa_id: int, dados: TarefaUpdate):
    conn = get_db_connection()
    cursor = conn.cursor()
    campos = {k: v for k, v in dados.model_dump().items() if v is not None}
    if campos:
        sets = ", ".join(f"{k} = %s" for k in campos)
        cursor.execute(f"UPDATE agenda_tarefas SET {sets} WHERE id = %s", (*campos.values(), tarefa_id))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Status da tarefa atualizado!"}

@router.delete("/api/agenda/{tarefa_id}")
def deletar_tarefa(tarefa_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM agenda_tarefas WHERE id = %s", (tarefa_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Tarefa removida!"}