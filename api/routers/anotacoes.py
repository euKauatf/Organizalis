import base64
import binascii
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from database import get_db_connection
from psycopg2.extras import RealDictCursor

router = APIRouter(tags=["Anotações"])

PASTA_ENVIOS = Path(__file__).resolve().parent.parent / "envios"
PASTA_IMAGENS = PASTA_ENVIOS / "anotacoes"
TAMANHO_MAXIMO_IMAGEM = 8 * 1024 * 1024
DIAS_NA_LIXEIRA = 30
MAXIMO_RECENTES = 8
MAXIMO_ACHADOS = 30
TAMANHO_TRECHO = 140
EXTENSOES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
PADRAO_IMAGEM = re.compile(r"/arquivos/anotacoes/([0-9a-f]{32}\.(?:jpg|png|webp|gif))")


VISIVEIS = """
    WITH RECURSIVE visivel AS (
        SELECT id, titulo::text AS titulo, ARRAY[]::text[] AS caminho
        FROM anotacoes WHERE parent_id IS NULL AND apagado_em IS NULL
        UNION ALL
        SELECT a.id, a.titulo::text, v.caminho || v.titulo
        FROM anotacoes a JOIN visivel v ON a.parent_id = v.id WHERE a.apagado_em IS NULL
    )
"""


class LeitorDeTexto(HTMLParser):
    """Junta o texto de um HTML, com espaço entre os blocos e com o LaTeX das fórmulas."""

    JUNTO = {"a", "b", "code", "em", "i", "mark", "s", "strong", "sub", "sup", "u"}

    def __init__(self):
        super().__init__()
        self.partes: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag not in self.JUNTO:
            self.partes.append(" ")
        formula = dict(attrs).get("data-latex")
        if formula:
            self.partes.append(formula)

    def handle_endtag(self, tag):
        if tag not in self.JUNTO:
            self.partes.append(" ")

    def handle_data(self, data):
        self.partes.append(data)


@lru_cache(maxsize=5000)
def texto_do_html(html: Optional[str]) -> str:
    leitor = LeitorDeTexto()
    leitor.feed(html or "")
    leitor.close()
    return unicodedata.normalize("NFC", " ".join("".join(leitor.partes).split()))


class LetraSemAcento(dict):
    """Tabela para str.translate, preenchida conforme as letras aparecem."""

    def __missing__(self, codigo: int) -> str:
        letra = chr(codigo)
        base, *sinais = unicodedata.normalize("NFD", letra)
        if sinais and letra.isalpha() and all(unicodedata.category(s).startswith("M") for s in sinais):
            letra = base
        self[codigo] = letra.lower()[:1]
        return self[codigo]


LETRAS = LetraSemAcento()


@lru_cache(maxsize=5000)
def sem_acento(texto: str) -> str:
    """Texto em minúsculas e sem acento, com o mesmo número de letras, para as posições baterem."""
    return texto.translate(LETRAS)


def sem_fim_vazio(html: Optional[str]) -> str:
    """O editor acrescenta um parágrafo vazio no fim só de receber o cursor. Isso não conta como edição."""
    return re.sub(r"(?:<p></p>)+$", "", html or "")


def recortar(texto: str, inicio: int) -> str:
    """Pedaço do texto em volta de uma posição, sem cortar palavra no começo."""
    comeco = max(0, inicio - 40)
    if comeco:
        espaco = texto.find(" ", comeco, inicio)
        comeco = espaco + 1 if espaco >= 0 else inicio
    pedaco = texto[comeco : comeco + TAMANHO_TRECHO].strip()
    return ("…" if comeco else "") + pedaco + ("…" if comeco + TAMANHO_TRECHO < len(texto) else "")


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


def apagar_de_vez(cursor, ids: list[int]) -> set[str]:
    """Apaga os itens e tudo que estiver dentro deles. Devolve as imagens que eles citavam.

    O que foi para a lixeira por conta própria tem o seu prazo, então é solto da pasta em vez de ir junto.
    """
    arvore = """
        WITH RECURSIVE arvore AS (
            SELECT id FROM anotacoes WHERE id = ANY(%s)
            UNION
            SELECT a.id FROM anotacoes a JOIN arvore t ON a.parent_id = t.id WHERE a.apagado_em IS NULL
        )
    """
    cursor.execute(
        arvore
        + """
        UPDATE anotacoes SET parent_id = NULL, ordem = NULL
        WHERE apagado_em IS NOT NULL AND id <> ALL(%s) AND parent_id IN (SELECT id FROM arvore);
        """,
        (ids, ids),
    )
    cursor.execute(
        arvore
        + """
        DELETE FROM anotacoes WHERE id IN (SELECT id FROM arvore)
        RETURNING conteudo, capa;
        """,
        (ids,),
    )
    return imagens_citadas(*(texto for linha in cursor.fetchall() for texto in linha))


def apagar_vencidos(cursor) -> set[str]:
    """Apaga de vez o que passou do prazo na lixeira."""
    cursor.execute(
        "SELECT id FROM anotacoes WHERE apagado_em < now() - make_interval(days => %s);", (DIAS_NA_LIXEIRA,)
    )
    vencidos = [linha[0] for linha in cursor.fetchall()]
    return apagar_de_vez(cursor, vencidos) if vencidos else set()


def esta_na_lixeira(cursor, item_id: Optional[int]) -> bool:
    """Diz se o item, ou alguma pasta acima dele, está na lixeira."""
    cursor.execute(
        """
        WITH RECURSIVE cadeia AS (
            SELECT id, parent_id, apagado_em FROM anotacoes WHERE id = %s
            UNION
            SELECT a.id, a.parent_id, a.apagado_em FROM anotacoes a JOIN cadeia c ON a.id = c.parent_id
        )
        SELECT 1 FROM cadeia WHERE apagado_em IS NOT NULL LIMIT 1;
        """,
        (item_id,),
    )
    return cursor.fetchone() is not None


def proxima_ordem(cursor, pasta: Optional[int]) -> int:
    """Próxima posição livre no fim da pasta. Antes, numera os itens que ainda não têm ordem."""
    cursor.execute(
        """
        UPDATE anotacoes a SET ordem = n.nova
        FROM (
            SELECT id, ROW_NUMBER() OVER (ORDER BY data_criacao, id)
                + (SELECT COALESCE(MAX(ordem), -1) FROM anotacoes WHERE parent_id IS NOT DISTINCT FROM %s) AS nova
            FROM anotacoes WHERE parent_id IS NOT DISTINCT FROM %s AND ordem IS NULL
        ) n
        WHERE a.id = n.id;
        """,
        (pasta, pasta),
    )
    cursor.execute(
        "SELECT COALESCE(MAX(ordem), -1) + 1 FROM anotacoes WHERE parent_id IS NOT DISTINCT FROM %s;", (pasta,)
    )
    return cursor.fetchone()[0]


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
    enquadre_x: Optional[int] = Field(default=None, ge=0, le=100)
    enquadre_y: Optional[int] = Field(default=None, ge=0, le=100)
    fixado: Optional[bool] = None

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
        SELECT a.*, (SELECT COUNT(*) FROM anotacoes f WHERE f.parent_id = a.id AND f.apagado_em IS NULL) AS total_itens
        FROM anotacoes a
        WHERE {filtro} AND a.apagado_em IS NULL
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


@router.get("/api/anotacoes/inicio")
def get_inicio():
    """Itens fixados e as notas editadas por último, de qualquer pasta."""
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        VISIVEIS
        + """
        SELECT a.*, v.caminho,
            (SELECT COUNT(*) FROM anotacoes f WHERE f.parent_id = a.id AND f.apagado_em IS NULL) AS total_itens
        FROM anotacoes a JOIN visivel v ON v.id = a.id
        WHERE a.fixado_em IS NOT NULL
        ORDER BY a.fixado_em ASC, a.id ASC;
        """
    )
    fixados = cursor.fetchall()
    cursor.execute(
        VISIVEIS
        + """
        SELECT a.*, v.caminho
        FROM anotacoes a JOIN visivel v ON v.id = a.id
        WHERE a.tipo IN ('arquivo', 'texto') AND a.fixado_em IS NULL
        ORDER BY a.editado_em DESC NULLS LAST, a.id DESC
        LIMIT %s;
        """,
        (MAXIMO_RECENTES,),
    )
    recentes = cursor.fetchall()
    cursor.close()
    conn.close()
    return {"fixados": fixados, "recentes": recentes}


@router.get("/api/anotacoes/busca")
def buscar_anotacoes(q: str = Query(default="", max_length=200)):
    """Procura todas as palavras no título e no texto, sem ligar para acento nem maiúscula."""
    frase = sem_acento(unicodedata.normalize("NFC", " ".join(q.split())))
    termos = frase.split()
    if not termos:
        return {"itens": [], "total": 0}
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        VISIVEIS
        + """
        SELECT a.id, a.titulo, a.emoji, a.cor, a.tipo, a.parent_id, a.conteudo, a.editado_em, a.fixado_em,
               a.enquadre_x, a.enquadre_y, v.caminho
        FROM anotacoes a JOIN visivel v ON v.id = a.id
        ORDER BY a.editado_em DESC NULLS LAST, a.id DESC;
        """
    )
    itens = cursor.fetchall()
    cursor.close()
    conn.close()

    achados = []
    for item in itens:
        titulo = "" if item["tipo"] == "texto" else sem_acento(unicodedata.normalize("NFC", item["titulo"]))
        texto = "" if item["tipo"] == "imagem" else texto_do_html(item["conteudo"])
        corpo = sem_acento(texto)
        if not all(termo in titulo or termo in corpo for termo in termos):
            continue
        if titulo.startswith(frase):
            nota = 0
        elif all(termo in titulo for termo in termos):
            nota = 1
        else:
            nota = 2 if frase in corpo else 3
        posicoes = [p for p in (corpo.find(frase), *(corpo.find(termo) for termo in termos)) if p >= 0]
        item["trecho"] = recortar(texto, posicoes[0]) if posicoes else ""
        if item["tipo"] != "imagem":
            del item["conteudo"]
        achados.append((nota, item))
    achados.sort(key=lambda achado: achado[0])
    return {"itens": [item for _, item in achados[:MAXIMO_ACHADOS]], "total": len(achados)}


@router.get("/api/anotacoes/lixeira")
def get_lixeira():
    """Itens na lixeira, do apagado por último ao mais antigo. Antes, apaga de vez os que venceram."""
    conn = get_db_connection()
    cursor = conn.cursor()
    imagens = apagar_vencidos(cursor)
    conn.commit()
    apagar_imagens_soltas(cursor, imagens)
    cursor.close()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        """
        SELECT a.*,
            (SELECT COUNT(*) FROM anotacoes f WHERE f.parent_id = a.id AND f.apagado_em IS NULL) AS total_itens,
            p.titulo AS pasta,
            GREATEST(1, CEIL(%s - EXTRACT(EPOCH FROM now() - a.apagado_em) / 86400))::int AS dias_restantes
        FROM anotacoes a LEFT JOIN anotacoes p ON p.id = a.parent_id
        WHERE a.apagado_em IS NOT NULL
        ORDER BY a.apagado_em DESC, a.id DESC;
        """,
        (DIAS_NA_LIXEIRA,),
    )
    itens = cursor.fetchall()
    cursor.close()
    conn.close()
    return itens


@router.delete("/api/anotacoes/lixeira")
def esvaziar_lixeira():
    """Apaga de vez tudo que está na lixeira."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM anotacoes WHERE apagado_em IS NOT NULL;")
    imagens = apagar_de_vez(cursor, [linha[0] for linha in cursor.fetchall()])
    conn.commit()
    apagar_imagens_soltas(cursor, imagens)
    cursor.close()
    conn.close()
    return {"mensagem": "Lixeira vazia!"}


@router.put("/api/anotacoes/{item_id}/lixeira")
def mandar_para_lixeira(item_id: int):
    """Tira o item das pastas sem apagar. O que está dentro dele vai junto."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE anotacoes SET apagado_em = COALESCE(apagado_em, now()) WHERE id = %s RETURNING id;", (item_id,)
    )
    achou = cursor.fetchone() is not None
    imagens = apagar_vencidos(cursor)
    conn.commit()
    apagar_imagens_soltas(cursor, imagens)
    cursor.close()
    conn.close()
    if not achou:
        raise HTTPException(status_code=404, detail="Essa anotação não existe mais.")
    return {"mensagem": "Item na lixeira!"}


@router.put("/api/anotacoes/{item_id}/restaurar")
def restaurar_anotacao(item_id: int):
    """Tira o item da lixeira. Se a pasta de origem também foi apagada, ele volta para a raiz."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE anotacoes SET apagado_em = NULL WHERE id = %s RETURNING parent_id, ordem;", (item_id,)
    )
    achado = cursor.fetchone()
    if achado is None:
        cursor.close()
        conn.close()
        raise HTTPException(status_code=404, detail="Essa anotação não existe mais.")
    pasta, ordem = achado
    if pasta is not None and esta_na_lixeira(cursor, pasta):
        pasta, ordem = None, proxima_ordem(cursor, None)
        cursor.execute("UPDATE anotacoes SET parent_id = NULL, ordem = %s WHERE id = %s;", (ordem, item_id))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Item restaurado!", "parent_id": pasta}


@router.get("/api/anotacoes/{item_id}")
def get_anotacao_info(item_id: int):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM anotacoes WHERE id = %s;", (item_id,))
    item = cursor.fetchone()
    na_lixeira = item is not None and esta_na_lixeira(cursor, item_id)
    cursor.close()
    conn.close()
    if not item:
        raise HTTPException(status_code=404, detail="Essa anotação não existe mais.")
    if na_lixeira:
        raise HTTPException(status_code=404, detail="Essa anotação está na lixeira.")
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
    if item.parent_id is not None:
        cursor.execute("SELECT tipo FROM anotacoes WHERE id = %s;", (item.parent_id,))
        pasta = cursor.fetchone()
        if not pasta or pasta["tipo"] != "pasta" or esta_na_lixeira(cursor, item.parent_id):
            cursor.close()
            conn.close()
            raise HTTPException(status_code=400, detail="Essa pasta foi apagada. Escolha outro lugar.")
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
    cursor.execute("SELECT conteudo, capa, titulo FROM anotacoes WHERE id = %s;", (item_id,))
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
        if tipo_destino != "pasta" or dentro_de_si or esta_na_lixeira(cursor, destino):
            cursor.close()
            conn.close()
            raise HTTPException(status_code=400, detail="Não dá para mover para esse lugar.")
    if "parent_id" in campos:
        campos["ordem"] = proxima_ordem(cursor, destino)

    if "fixado" in campos:
        campos["fixado_em"] = datetime.now(timezone.utc) if campos.pop("fixado") else None
    conteudo, capa, titulo = anterior
    if campos.get("capa", capa) != capa:
        campos = {"enquadre_x": None, "enquadre_y": None, **campos}
    mudou_texto = "conteudo" in campos and sem_fim_vazio(campos["conteudo"]) != sem_fim_vazio(conteudo)
    if mudou_texto or campos.get("titulo", titulo) != titulo:
        campos["editado_em"] = datetime.now(timezone.utc)

    sets = ", ".join(f"{k} = %s" for k in campos)
    cursor.execute(f"UPDATE anotacoes SET {sets} WHERE id = %s", (*campos.values(), item_id))
    conn.commit()
    if "capa" in campos or "conteudo" in campos:
        apagar_imagens_soltas(cursor, imagens_citadas(conteudo, capa) - imagens_citadas(campos.get("conteudo"), campos.get("capa")))
    cursor.close()
    conn.close()
    return {"mensagem": "Anotação salva!"}


@router.delete("/api/anotacoes/{item_id}")
def deletar_anotacao(item_id: int):
    """Apaga de vez o item, tudo que estiver dentro dele e as imagens que só eles usavam."""
    conn = get_db_connection()
    cursor = conn.cursor()
    imagens = apagar_de_vez(cursor, [item_id])
    conn.commit()
    apagar_imagens_soltas(cursor, imagens)
    cursor.close()
    conn.close()
    return {"mensagem": "Item apagado com sucesso!"}


@router.get("/api/arquivos")
def get_arquivos():
    """Todas as notas (arquivos) de qualquer pasta, para escolher no painel da Home."""
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        """
        WITH RECURSIVE na_lixeira AS (
            SELECT id FROM anotacoes WHERE apagado_em IS NOT NULL
            UNION
            SELECT a.id FROM anotacoes a JOIN na_lixeira l ON a.parent_id = l.id
        )
        SELECT id, titulo, emoji, cor, parent_id FROM anotacoes
        WHERE tipo = 'arquivo' AND id NOT IN (SELECT id FROM na_lixeira)
        ORDER BY titulo ASC;
        """
    )
    itens = cursor.fetchall()
    cursor.close()
    conn.close()
    return itens
