# Backend (api/)

FastAPI + PostgreSQL com `psycopg2` (SQL escrito à mão, sem ORM) e Pydantic para validar os dados. A IA usa o SDK `google-genai` (Gemini). Visão geral do projeto em `../CLAUDE.md`.

## Comandos

A partir de `api\`, com o venv ativado (`.\venv\Scripts\activate`):

- `uvicorn main:app --reload`: sobe a API em `http://localhost:8000`.
- Documentação interativa: `http://localhost:8000/docs`.

Dependências em `requirements.txt`: `fastapi`, `uvicorn[standard]`, `psycopg2-binary`, `google-genai`. Se instalar algo novo, adicione ao `requirements.txt`.

## Estrutura

- `main.py`: cria o app, configura o CORS e inclui os routers. Todo router novo precisa ser importado e incluído aqui.
- `database.py`: `get_db_connection()`, a única forma de abrir conexão com o banco.
- `ia.py`: cliente Gemini (`client`) e o nome do modelo (`MODELO_IA`). Lê `GEMINI_API_KEY` e `GEMINI_MODELO` de `api/.env`.
- `routers/`: um arquivo por área. Cada um tem seu `APIRouter`. Só `estudos.py` ainda vale: Agenda, Finanças e Anotações são servidas pela API Rust (`../desktop/src-tauri/src/api/`), e `agenda.py`, `anotacoes.py` e `financas.py` ficaram como referência.
- `levar_imagens.py`: copia `envios/anotacoes/` para a tabela `anotacoes_imagens`. Pode rodar mais de uma vez.
- `migracoes/` e `migrar.py`: mudanças no esquema do banco. Cada mudança vira um arquivo `.sql` numerado (`002_...sql`) que pode rodar mais de uma vez (`IF NOT EXISTS`). Quem aplica é o app desktop, ao abrir: acrescente o arquivo novo à lista `MIGRACOES`, em `../desktop/src-tauri/src/api/estrutura.rs`. O `migrar.py` só avisa isso.

## Convenções

- Todas as rotas começam com `/api/` e ficam no router da área correspondente.
- Modelos de entrada (`XxxCreate`, `XxxUpdate`) ficam no topo do próprio arquivo do router, como em `financas.py`.
- Consultas SQL com parâmetros (`%s`) e nunca com f-string vinda do usuário.
- Padrão de acesso ao banco, seguido nas rotas existentes:
  1. `conn = get_db_connection()`
  2. `cursor = conn.cursor(cursor_factory=RealDictCursor)` quando for ler linhas como dicionário
  3. `cursor.execute(...)`, depois `conn.commit()` nas escritas
  4. `cursor.close()` e `conn.close()` antes de devolver a resposta
- Erros de regra de negócio: `raise HTTPException(status_code=..., detail="mensagem")`, usado em `anotacoes.py` e `estudos.py`. O front lê o campo `detail`. Em `financas.py` e `agenda.py` ainda não há tratamento de erro desse tipo, então ao mexer neles, siga o padrão de `anotacoes.py`.
- Não crie nova forma de resposta de erro, como `{"erro": ...}` com status 200. Essa forma só existe em rotas antigas.
- Respostas são listas ou objetos JSON simples. Mantenha os nomes dos campos iguais aos de `app/src/lib/types.ts`.

## Segredos

- `api/.env` tem a chave do Gemini. Ele está no `.gitignore`. Não o leia em voz alta nem copie o conteúdo para outro lugar.
- `database.py` tem usuário e senha do banco fixos no código. Não repita essa senha em nenhum arquivo novo. Quando for editar `database.py`, proponha mover os dados para `.env` (ex.: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`).
- CORS: só são aceitos `http://localhost:5173`, `http://127.0.0.1:5173` e `http://tauri.localhost` (o app instalado). Se o front mudar de endereço, ajuste `main.py`.
