import base64
import binascii
import re
import uuid
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from database import get_db_connection
from psycopg2.extras import RealDictCursor

router = APIRouter(tags=["Anotações"])

PASTA_ENVIOS = Path(__file__).resolve().parent.parent / "envios"
PASTA_IMAGENS = PASTA_ENVIOS / "anotacoes"
TAMANHO_MAXIMO_IMAGEM = 8 * 1024 * 1024
EXTENSOES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
PADRAO_IMAGEM = re.compile(r"/arquivos/anotacoes/([0-9a-f]{32}\.(?:jpg|png|webp|gif))")


def validar_capa(valor: Optional[str]) -> Optional[str]:
    if not valor:
        return None
    if not PADRAO_IMAGEM.fullmatch(valor):
        raise ValueError("A capa precisa ser uma imagem enviada pelo próprio app.")
    return valor


def imagens_citadas(*textos: Optional[str]) -> set[str]:
    return {nome for texto in textos if texto for nome in PADRAO_IMAGEM.findall(texto)}


def apagar_imagens_soltas(cursor, nomes: set[str]) -> None:
    """Apaga do disco as imagens que nenhuma anotação usa mais (nem no texto nem como capa)."""
    for nome in nomes:
        cursor.execute(
            "SELECT 1 FROM anotacoes WHERE conteudo LIKE %s OR capa LIKE %s LIMIT 1;",
            (f"%{nome}%", f"%{nome}%"),
        )
        if cursor.fetchone() is None:
            (PASTA_IMAGENS / nome).unlink(missing_ok=True)


class AnotacaoCreate(BaseModel):
    titulo: str = Field(min_length=1, max_length=255)
    emoji: str = Field(max_length=10)
    cor: str = Field(max_length=50)
    parent_id: Optional[int] = None
    tipo: Literal["pasta", "arquivo", "texto", "imagem"] = "pasta"
    conteudo: Optional[str] = None


class ImagemEnvio(BaseModel):
    dados: str


class AnotacaoUpdate(BaseModel):
    """Atualização parcial: só os campos enviados mudam."""
    conteudo: Optional[str] = None
    titulo: Optional[str] = Field(default=None, min_length=1, max_length=255)
    emoji: Optional[str] = Field(default=None, max_length=10)
    cor: Optional[str] = Field(default=None, max_length=50)
    parent_id: Optional[int] = None
    capa: Optional[str] = Field(default=None, max_length=255)

    _capa = field_validator("capa")(validar_capa)


class PosicaoItem(BaseModel):
    id: int
    ordem: int = Field(ge=0)
    largura: int = Field(ge=3, le=12)
    altura: int = Field(ge=1, le=18)


class Disposicao(BaseModel):
    itens: list[PosicaoItem] = Field(max_length=1000)


@router.get("/api/anotacoes")
def get_anotacoes(parent_id: Optional[int] = None):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    consulta = """
        SELECT a.*, (SELECT COUNT(*) FROM anotacoes f WHERE f.parent_id = a.id) AS total_itens
        FROM anotacoes a
        WHERE {filtro}
        ORDER BY a.ordem ASC NULLS LAST, a.data_criacao ASC, a.id ASC;
    """
    if parent_id:
        cursor.execute(consulta.format(filtro="a.parent_id = %s"), (parent_id,))
    else:
        cursor.execute(consulta.format(filtro="a.parent_id IS NULL"))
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
        INSERT INTO anotacoes (titulo, emoji, cor, parent_id, tipo, conteudo)
        VALUES (%s, %s, %s, %s, %s, %s) RETURNING id
        """,
        (item.titulo, item.emoji, item.cor, item.parent_id, item.tipo, item.conteudo or ""),
    )
    novo = cursor.fetchone()
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Item criado com sucesso!", "id": novo["id"]}


@router.post("/api/anotacoes/imagens")
def enviar_imagem(envio: ImagemEnvio):
    achado = re.fullmatch(r"data:(image/[a-z]+);base64,(.+)", envio.dados, re.DOTALL)
    if not achado or achado.group(1) not in EXTENSOES:
        raise HTTPException(status_code=400, detail="Só dá para enviar imagens JPG, PNG, WEBP ou GIF.")
    try:
        conteudo = base64.b64decode(achado.group(2), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Não consegui ler essa imagem.")
    if len(conteudo) > TAMANHO_MAXIMO_IMAGEM:
        raise HTTPException(status_code=413, detail="A imagem passa de 8 MB.")
    PASTA_IMAGENS.mkdir(parents=True, exist_ok=True)
    nome = f"{uuid.uuid4().hex}.{EXTENSOES[achado.group(1)]}"
    (PASTA_IMAGENS / nome).write_bytes(conteudo)
    return {"url": f"/arquivos/anotacoes/{nome}"}


@router.put("/api/anotacoes/disposicao")
def salvar_disposicao(dados: Disposicao):
    """Grava a ordem e o tamanho (colunas e linhas da grade) dos itens de uma pasta."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.executemany(
        "UPDATE anotacoes SET ordem = %s, largura = %s, altura = %s WHERE id = %s;",
        [(i.ordem, i.largura, i.altura, i.id) for i in dados.itens],
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Disposição salva!"}


@router.put("/api/anotacoes/{item_id}")
def atualizar_anotacao(item_id: int, dados: AnotacaoUpdate):
    campos = {k: v for k, v in dados.model_dump(exclude_unset=True).items()}
    if not campos:
        return {"mensagem": "Nada para atualizar."}
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT conteudo, capa FROM anotacoes WHERE id = %s;", (item_id,))
    anterior = cursor.fetchone()
    if anterior is None:
        cursor.close()
        conn.close()
        raise HTTPException(status_code=404, detail="Essa anotação não existe mais.")

    destino = campos.get("parent_id")
    if destino is not None:
        cursor.execute(
            """
            WITH RECURSIVE cadeia AS (
                SELECT id, parent_id, tipo FROM anotacoes WHERE id = %s
                UNION ALL
                SELECT a.id, a.parent_id, a.tipo FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id
            )
            SELECT (SELECT tipo FROM anotacoes WHERE id = %s), EXISTS (SELECT 1 FROM cadeia WHERE id = %s);
            """,
            (destino, destino, item_id),
        )
        tipo_destino, dentro_de_si = cursor.fetchone()
        if tipo_destino != "pasta" or dentro_de_si:
            cursor.close()
            conn.close()
            raise HTTPException(status_code=400, detail="Não dá para mover para esse lugar.")
        cursor.execute(
            "SELECT COALESCE(MAX(ordem), -1) + 1 FROM anotacoes WHERE parent_id = %s;", (destino,)
        )
        campos["ordem"] = cursor.fetchone()[0]

    sets = ", ".join(f"{k} = %s" for k in campos)
    cursor.execute(f"UPDATE anotacoes SET {sets} WHERE id = %s", (*campos.values(), item_id))
    conn.commit()
    if "capa" in campos or "conteudo" in campos:
        apagar_imagens_soltas(cursor, imagens_citadas(*anterior) - imagens_citadas(campos.get("conteudo"), campos.get("capa")))
    cursor.close()
    conn.close()
    return {"mensagem": "Anotação salva!"}


@router.delete("/api/anotacoes/{item_id}")
def deletar_anotacao(item_id: int):
    """Apaga o item e tudo que estiver dentro dele, e as imagens que só eles usavam."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        WITH RECURSIVE arvore AS (
            SELECT id FROM anotacoes WHERE id = %s
            UNION ALL
            SELECT a.id FROM anotacoes a JOIN arvore t ON a.parent_id = t.id
        )
        DELETE FROM anotacoes WHERE id IN (SELECT id FROM arvore)
        RETURNING conteudo, capa;
        """,
        (item_id,),
    )
    apagados = cursor.fetchall()
    conn.commit()
    apagar_imagens_soltas(cursor, imagens_citadas(*(texto for linha in apagados for texto in linha)))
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
