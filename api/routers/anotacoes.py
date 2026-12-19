from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_db_connection
from psycopg2.extras import RealDictCursor

router = APIRouter(tags=["Anotações"])


class AnotacaoCreate(BaseModel):
    titulo: str
    emoji: str
    cor: str
    parent_id: Optional[int] = None
    tipo: str = "pasta"


class AnotacaoUpdate(BaseModel):
    """Atualização parcial: só os campos enviados mudam."""
    conteudo: Optional[str] = None
    titulo: Optional[str] = None
    emoji: Optional[str] = None
    cor: Optional[str] = None
    parent_id: Optional[int] = None


@router.get("/api/anotacoes")
def get_anotacoes(parent_id: Optional[int] = None):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    if parent_id:
        cursor.execute("SELECT * FROM anotacoes WHERE parent_id = %s ORDER BY tipo DESC, titulo ASC;", (parent_id,))
    else:
        cursor.execute("SELECT * FROM anotacoes WHERE parent_id IS NULL ORDER BY tipo DESC, titulo ASC;")
    itens = cursor.fetchall()
    cursor.close()
    conn.close()
    return itens


@router.get("/api/anotacoes/{item_id}")
def get_anotacao_info(item_id: int):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM anotacoes WHERE id = %s;", (item_id,))
    item = cursor.fetchone()
    cursor.close()
    conn.close()
    if not item:
        raise HTTPException(status_code=404, detail="Essa anotação não existe mais.")
    return item


@router.get("/api/anotacoes/{item_id}/caminho")
def get_caminho(item_id: int):
    """Lista de ancestrais (da raiz até o item), para o breadcrumb."""
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        """
        WITH RECURSIVE cadeia AS (
            SELECT id, titulo, emoji, parent_id, 0 AS nivel FROM anotacoes WHERE id = %s
            UNION ALL
            SELECT a.id, a.titulo, a.emoji, a.parent_id, c.nivel + 1
            FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id
        )
        SELECT id, titulo, emoji FROM cadeia ORDER BY nivel DESC;
        """,
        (item_id,),
    )
    caminho = cursor.fetchall()
    cursor.close()
    conn.close()
    return caminho


@router.post("/api/anotacoes")
def criar_anotacao(item: AnotacaoCreate):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        """
        INSERT INTO anotacoes (titulo, emoji, cor, parent_id, tipo)
        VALUES (%s, %s, %s, %s, %s) RETURNING id
        """,
        (item.titulo, item.emoji, item.cor, item.parent_id, item.tipo),
    )
    novo = cursor.fetchone()
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Item criado com sucesso!", "id": novo["id"]}


@router.put("/api/anotacoes/{item_id}")
def atualizar_anotacao(item_id: int, dados: AnotacaoUpdate):
    campos = {k: v for k, v in dados.model_dump(exclude_unset=True).items()}
    if not campos:
        return {"mensagem": "Nada para atualizar."}
    conn = get_db_connection()
    cursor = conn.cursor()
    sets = ", ".join(f"{k} = %s" for k in campos)
    cursor.execute(f"UPDATE anotacoes SET {sets} WHERE id = %s", (*campos.values(), item_id))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Anotação salva!"}


@router.delete("/api/anotacoes/{item_id}")
def deletar_anotacao(item_id: int):
    """Apaga o item e tudo que estiver dentro dele (pastas e arquivos)."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        WITH RECURSIVE arvore AS (
            SELECT id FROM anotacoes WHERE id = %s
            UNION ALL
            SELECT a.id FROM anotacoes a JOIN arvore t ON a.parent_id = t.id
        )
        DELETE FROM anotacoes WHERE id IN (SELECT id FROM arvore);
        """,
        (item_id,),
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Item apagado com sucesso!"}


@router.get("/api/arquivos")
def get_arquivos():
    """Todas as notas (arquivos) de qualquer pasta, para escolher no painel da Home."""
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        "SELECT id, titulo, emoji, cor, parent_id FROM anotacoes WHERE tipo = 'arquivo' ORDER BY titulo ASC;"
    )
    itens = cursor.fetchall()
    cursor.close()
    conn.close()
    return itens
