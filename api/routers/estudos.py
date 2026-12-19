from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import date, timedelta
import json
from database import get_db_connection
from psycopg2.extras import RealDictCursor
from ia import client, MODELO_IA

router = APIRouter(tags=["Estudos"])


class VocabularioCreate(BaseModel):
    palavra: str
    traducao: str
    genero: Optional[str] = None
    classe_gramatical: Optional[str] = None
    plural: Optional[str] = None
    pronuncia: Optional[str] = None


class VocabularioUpdate(BaseModel):
    traducao: str


class PalavraRapida(BaseModel):
    palavra: str


class RevisaoInput(BaseModel):
    ids_palavras: list[int]
    qualidade: int


class GramaticaCreate(BaseModel):
    titulo: str
    categoria: str = "Geral"
    conteudo: str


def gerar_json(prompt: str):
    """Chama o Gemini pedindo JSON puro e devolve o objeto já convertido."""
    try:
        resposta = client.models.generate_content(
            model=MODELO_IA,
            contents=prompt,
            config={"response_mime_type": "application/json", "temperature": 0.9},
        )
        texto = (resposta.text or "").replace("```json", "").replace("```", "").strip()
        return json.loads(texto)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="A IA respondeu num formato inesperado. Tente de novo.")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Não consegui falar com a IA: {e}")


def normalizar_genero(valor):
    g = str(valor).lower().strip() if valor else None
    return g if g in ("der", "die", "das") else None


@router.get("/api/vocabulario")
def get_vocabulario():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM vocabulario ORDER BY proxima_revisao ASC, id DESC;")
    palavras = cursor.fetchall()
    cursor.close()
    conn.close()
    return palavras


@router.post("/api/vocabulario")
def criar_palavra_manual(p: VocabularioCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO vocabulario (palavra, genero, traducao, classe_gramatical, plural, pronuncia) VALUES (%s, %s, %s, %s, %s, %s)",
        (p.palavra, normalizar_genero(p.genero), p.traducao, p.classe_gramatical, p.plural, p.pronuncia),
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Palavra adicionada!"}


@router.post("/api/vocabulario/ia")
def criar_palavra_ia(req: PalavraRapida):
    prompt = f"""
    O usuário enviou o seguinte texto em alemão: "{req.palavra}".
    Pode ser uma única palavra ou uma frase completa.

    Sua tarefa é retornar um JSON ARRAY (uma lista de objetos).
    1. Se for uma frase ou expressão (ex: "Wie geht es Ihnen"), crie um objeto para a frase inteira com classe_gramatical = "expressão".
    2. Crie também um objeto individual para CADA palavra importante que compõe a frase (verbos no infinitivo, substantivos, adjetivos, advérbios).
    3. Se for apenas uma palavra simples, retorne um array com 1 único objeto.

    ESTRUTURA DE CADA OBJETO:
    - "palavra": a palavra ou frase original (com a capitalização correta do alemão, sem artigo).
    - "genero": EXATAMENTE "der", "die" ou "das" (apenas para substantivo singular, em minúsculas). Preste muita atenção aos neutros ("das"). Se não for substantivo, null.
    - "traducao": tradução principal para o português do Brasil.
    - "classe_gramatical": "substantivo", "verbo", "adjetivo", "expressão" ou "outro".
    - "plural": a forma no plural (apenas para substantivos, senão null).
    - "pronuncia": fonética simples abrasileirada (ex: "Tü-a").
    """
    dados_lista = gerar_json(prompt)
    if isinstance(dados_lista, dict):
        dados_lista = [dados_lista]

    conn = get_db_connection()
    cursor = conn.cursor()
    for d in dados_lista:
        if not d.get("palavra") or not d.get("traducao"):
            continue
        cursor.execute(
            "INSERT INTO vocabulario (palavra, genero, traducao, classe_gramatical, plural, pronuncia) VALUES (%s, %s, %s, %s, %s, %s)",
            (d["palavra"], normalizar_genero(d.get("genero")), d["traducao"], d.get("classe_gramatical"), d.get("plural"), d.get("pronuncia")),
        )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": f"{len(dados_lista)} item(ns) adicionado(s)!", "dados": dados_lista}


@router.put("/api/vocabulario/{palavra_id}")
def atualizar_traducao(palavra_id: int, dados: VocabularioUpdate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE vocabulario SET traducao = %s WHERE id = %s", (dados.traducao, palavra_id))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Tradução atualizada!"}


@router.delete("/api/vocabulario/{palavra_id}")
def deletar_palavra(palavra_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM vocabulario WHERE id = %s", (palavra_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Palavra deletada!"}


@router.post("/api/vocabulario/revisar")
def revisar_palavras(req: RevisaoInput):
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    q = req.qualidade
    for palavra_id in req.ids_palavras:
        cursor.execute("SELECT ease_factor, intervalo, repeticoes FROM vocabulario WHERE id = %s", (palavra_id,))
        vocab = cursor.fetchone()
        if not vocab:
            continue

        repeticoes = vocab["repeticoes"] or 0
        intervalo = vocab["intervalo"] or 1
        ef = float(vocab["ease_factor"] or 2.5)

        if q >= 3:
            if repeticoes == 0:
                intervalo = 1
            elif repeticoes == 1:
                intervalo = 6
            else:
                intervalo = round(intervalo * ef)
            repeticoes += 1
        else:
            repeticoes = 0
            intervalo = 1

        ef = max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
        proxima_data = date.today() + timedelta(days=intervalo)

        cursor.execute(
            "UPDATE vocabulario SET ease_factor=%s, intervalo=%s, repeticoes=%s, proxima_revisao=%s, dificuldade_atual=%s WHERE id=%s",
            (ef, intervalo, repeticoes, proxima_data, max(0, 5 - q), palavra_id),
        )
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Revisão processada!"}


def _regras_gramaticais(cursor):
    cursor.execute("SELECT titulo, conteudo FROM gramatica;")
    return cursor.fetchall() or []


@router.get("/api/estudos/alemao/gerar-frase")
def gerar_frase_revisao():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        "SELECT id, palavra, dificuldade_atual FROM vocabulario WHERE proxima_revisao <= CURRENT_DATE ORDER BY RANDOM() LIMIT 10;"
    )
    palavras = cursor.fetchall()
    if not palavras:
        cursor.execute("SELECT id, palavra, dificuldade_atual FROM vocabulario ORDER BY RANDOM() LIMIT 8;")
        palavras = cursor.fetchall()
    regras = _regras_gramaticais(cursor)
    cursor.close()
    conn.close()

    if not palavras:
        raise HTTPException(status_code=400, detail="Seu banco de palavras está vazio. Adicione vocabulário primeiro.")

    lista = [{"id": p["id"], "palavra": p["palavra"], "dificuldade": p["dificuldade_atual"]} for p in palavras]
    prompt = f"""
    Você é um professor de alemão criando exercícios de imersão.

    REGRAS ESTRITAS:
    1. O aluno conhece apenas estas palavras: {json.dumps(lista, ensure_ascii=False)}
    2. Crie UMA frase natural usando essas palavras (dê prioridade às de maior dificuldade).
    3. Adicione no MÁXIMO 2 palavras novas para dar contexto.
    4. O aluno já estudou estas regras gramaticais: {json.dumps(regras, ensure_ascii=False)}.
       Sinta-se encorajado a aplicá-las (plural, declinações, preposições) para testar o aluno.

    FORMATO (JSON):
    {{
      "frase_completa_pt": "tradução completa para o português",
      "palavras": [
        {{ "palavra": "Der", "conhecida": true }},
        {{ "palavra": "Hund", "id": 12, "conhecida": true }},
        {{ "palavra": "schläft", "conhecida": false, "traducao": "dorme" }}
      ]
    }}
    Cada item de "palavras" é uma palavra da frase, na ordem exata, com a pontuação grudada na palavra.
    Se for uma palavra da lista do aluno, inclua o "id" dela. Artigos e palavras básicas podem ser "conhecida": true sem id.
    Palavras novas têm "conhecida": false e uma "traducao".
    """
    return gerar_json(prompt)


@router.get("/api/estudos/alemao/gerar-lacuna")
def gerar_desafio_lacuna():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        "SELECT id, palavra, classe_gramatical FROM vocabulario WHERE classe_gramatical IN ('substantivo', 'verbo', 'adjetivo') ORDER BY RANDOM() LIMIT 15;"
    )
    palavras = cursor.fetchall() or []
    regras = _regras_gramaticais(cursor)
    cursor.close()
    conn.close()

    if not palavras:
        raise HTTPException(status_code=400, detail="Adicione alguns substantivos e verbos para liberar o desafio de lacunas.")

    prompt = f"""
    Você é um professor de alemão exigente, mestre em gramática.

    REGRAS ESTRITAS:
    1. O aluno conhece estas palavras: {json.dumps([p['palavra'] for p in palavras], ensure_ascii=False)}
    2. O aluno já estudou estas regras: {json.dumps(regras, ensure_ascii=False)}.
    3. Crie UMA frase em alemão usando as palavras conhecidas (pode adicionar 1 ou 2 palavras novas se precisar).
    4. Escolha EXATAMENTE 1 ou 2 palavras cruciais da frase para virarem lacunas.
    5. As lacunas DEVEM testar gramática: declinação de artigos (den, dem, des), preposições (mit, für, durch)
       ou conjugações verbais. Nunca faça lacuna de palavras óbvias.

    FORMATO (JSON):
    {{
      "frase_completa_pt": "Tradução completa da frase para o português.",
      "explicacao_gramatical": "Explicação direta (1 ou 2 frases) do porquê da resposta. Ex: 'mit sempre pede Dativo, por isso der vira dem.'",
      "palavras": [
        {{ "palavra": "Ich", "lacuna": false }},
        {{ "palavra": "gehe", "lacuna": false }},
        {{ "palavra": "mit", "lacuna": true, "dica": "preposição (com)" }},
        {{ "palavra": "dem", "lacuna": true, "dica": "artigo definido, dativo masculino" }},
        {{ "palavra": "Hund.", "lacuna": false }}
      ]
    }}
    """
    return gerar_json(prompt)


@router.get("/api/estudos/alemao/gerar-historia")
def gerar_historia_alemao():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT palavra FROM vocabulario ORDER BY RANDOM() LIMIT 60;")
    palavras = cursor.fetchall() or []
    cursor.close()
    conn.close()

    if len(palavras) < 10:
        raise HTTPException(status_code=400, detail=f"Você precisa de pelo menos 10 palavras para gerar uma história (tem {len(palavras)}).")

    prompt = f"""
    Você é um autor de contos curtos em alemão para um aluno de nível básico.

    REGRAS ESTRITAS:
    1. O aluno conhece estas palavras: {json.dumps([p['palavra'] for p in palavras], ensure_ascii=False)}
    2. Escreva uma história INÉDITA e curta (2 a 3 parágrafos).
    3. Use O MÁXIMO POSSÍVEL das palavras que o aluno já conhece.
    4. Adicione no MÁXIMO 5 palavras novas no conto inteiro.

    FORMATO (JSON):
    {{
      "titulo_pt": "Título da história em português",
      "paragrafos": [
        [
          {{ "palavra": "Der", "conhecida": true }},
          {{ "palavra": "Mann", "conhecida": true }},
          {{ "palavra": "schläft.", "conhecida": false, "traducao": "dorme" }}
        ]
      ]
    }}
    Cada parágrafo é uma lista de palavras na ordem, com a pontuação grudada na palavra.
    """
    return gerar_json(prompt)


@router.get("/api/gramatica")
def get_gramatica():
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute("SELECT * FROM gramatica ORDER BY id DESC;")
    regras = cursor.fetchall()
    cursor.close()
    conn.close()
    return regras


@router.post("/api/gramatica")
def criar_gramatica(req: GramaticaCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO gramatica (titulo, categoria, conteudo) VALUES (%s, %s, %s)", (req.titulo, req.categoria, req.conteudo))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Regra gramatical salva!"}


@router.delete("/api/gramatica/{regra_id}")
def deletar_gramatica(regra_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM gramatica WHERE id = %s", (regra_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"mensagem": "Regra gramatical deletada!"}
