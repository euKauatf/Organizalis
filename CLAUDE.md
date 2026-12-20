# Organizalis

Aplicação pessoal de organização (o nome vem de "organiza" + "-lis", relativo a organização). O repositório e a pasta continuam como `KaBrain`. Aplicação pessoal com um painel de páginas (Home, Agenda, Financeiro, Anotações, Estudos, Configurações). Tudo é em português: código, nomes de variáveis, rotas, comentários e mensagens.

## Estrutura

- `api/`: backend Python (FastAPI + PostgreSQL). Ver `api/CLAUDE.md`.
- `app/`: frontend React + TypeScript + Vite. Ver `app/CLAUDE.md`.
- `api/venv/` e `.venv/`: ambientes virtuais. Não editar nem versionar.

## Como rodar

Pré-requisitos: PostgreSQL rodando em `localhost:5432` com o banco `brain_db`.

Backend (a partir de `api\`):

```powershell
.\venv\Scripts\activate
uvicorn main:app --reload
```

Frontend (a partir de `app\`):

```powershell
npm run dev
```

- API em `http://localhost:8000`, documentação automática em `http://localhost:8000/docs`.
- Front em `http://localhost:5173`. Esse endereço é o único liberado no CORS (`api/main.py`).

Checagens do front antes de dar uma tarefa por pronta: `npm run build` e `npm run lint`, dentro de `app\`.

## Áreas da aplicação

Cada área costuma ser uma sessão separada. Quando uma mudança atravessar áreas, faça-a na sessão Geral e registre a decisão aqui.

| Área | Front | Back |
|---|---|---|
| Home | `app/src/pages/Home.tsx`, `app/src/components/home/` | — |
| Agenda | `app/src/pages/Agenda.tsx`, `app/src/components/agenda/`, `app/src/components/TarefaForm.tsx`, `TarefaItem.tsx`, `TarefaDetalhes.tsx`, `app/src/lib/agenda.ts` | `api/routers/agenda.py` |
| Financeiro | `app/src/pages/Financeiro.tsx`, `app/src/components/financeiro/` | `api/routers/financas.py` |
| Anotações | `app/src/pages/Anotacao.tsx` | `api/routers/anotacoes.py` |
| Estudos e Alemão | `app/src/pages/Estudos.tsx`, `app/src/pages/Alemao.tsx` | `api/routers/estudos.py`, `api/ia.py` |
| Configurações | `app/src/pages/Configuracoes.tsx`, `app/src/lib/prefs.ts`, `app/src/components/layout/PrefsSync.tsx` | — |
| Geral | `app/src/App.tsx`, `app/src/components/layout/`, `app/src/components/ui/`, `app/src/lib/` (api, hooks, types, armazenamento) | `api/main.py`, `api/database.py`, `api/ia.py` |

## Regras gerais

- Antes de mudar algo, leia o arquivo. Não invente nomes de campos, rotas ou componentes: confira no código.
- Mudança pequena e localizada: faça direto. Mudança que toque mais de uma área ou que altere formato de dados: proponha o plano antes.
- Não faça refatorações amplas que não foram pedidas.
- Não coloque senhas, chaves de API ou tokens no código. Valores sensíveis ficam em `api/.env` (já ignorado pelo Git).
- Não commite nem faça push sem pedido explícito.
- O repositório está no meio de uma reorganização (vários arquivos deletados e novos ainda não versionados). Não restaure nem apague arquivos sem perguntar.

## Pontos de atenção conhecidos

- A Agenda já é servida pela API em Rust (`desktop/src-tauri/src/api/agenda.rs`), na porta 8001. O front manda `/api/agenda*` para `VITE_API_AGENDA_URL` (padrão `http://localhost:8001`) em `app/src/lib/api.ts`. Para a Agenda funcionar, o app desktop precisa estar rodando (`npx tauri dev` em `desktop\`), porque é ele que sobe a API Rust. O resto continua na API Python (8000). Plano completo em `desktop/PLANO_MIGRACAO.md`.

- A senha do banco vem de `api/.env` (chave `password`), lida por `api/config.py`. Host, banco, usuário e porta ainda estão fixos em `api/database.py`.
- Há dois PostgreSQL instalados (13 e 18). O que roda na porta 5432 e tem o `brain_db` é o 18.
- `app/src/pages/Estudos.tsx` e `Alemao.tsx` existem, mas a rota `/estudos/alemao` depende do backend de `estudos.py` e da chave Gemini em `api/.env`.
