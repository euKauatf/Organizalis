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
| Notas rápidas | `app/src/components/notas-rapidas/` (montado no `AppShell`, rascunhos no localStorage) | usa `api/routers/anotacoes.py` |
| Configurações | `app/src/pages/Configuracoes.tsx`, `app/src/components/configuracoes/`, `app/src/lib/prefs.ts`, `app/src/components/layout/PrefsSync.tsx` | — |
| Geral | `app/src/App.tsx`, `app/src/components/layout/`, `app/src/components/ui/`, `app/src/lib/` (api, hooks, types, armazenamento) | `api/main.py`, `api/database.py`, `api/ia.py` |

## Regras gerais

- Antes de mudar algo, leia o arquivo. Não invente nomes de campos, rotas ou componentes: confira no código.
- Mudança pequena e localizada: faça direto. Mudança que toque mais de uma área ou que altere formato de dados: proponha o plano antes.
- Não faça refatorações amplas que não foram pedidas.
- Não coloque senhas, chaves de API ou tokens no código. Valores sensíveis ficam em `api/.env` (já ignorado pelo Git).
- Não commite nem faça push sem pedido explícito.
- O repositório está no meio de uma reorganização (vários arquivos deletados e novos ainda não versionados). Não restaure nem apague arquivos sem perguntar.

## Pontos de atenção conhecidos

- O editor de anotações (`app/src/components/anotacoes/useEditorRico.tsx`, `extensoes.ts`, `BarraFerramentas.tsx`) é usado também pelas Notas rápidas. Mudanças nele valem para os dois.
- Itens de anotação têm quatro tipos (`tipo` em `anotacoes`): `pasta`, `arquivo`, `texto` e `imagem`. Texto e imagem são cartões do mural da pasta (a imagem guarda em `conteudo` o caminho `/arquivos/anotacoes/...`, e o arquivo some do disco quando o cartão é apagado). O `conteudo` de uma pasta é o texto que aparece no topo dela. `GET /api/anotacoes` devolve também `total_itens`. A migração `004_anotacoes_grade_capa.sql` acrescentou `ordem`, `largura`, `altura` (disposição na grade, gravada por `PUT /api/anotacoes/disposicao`) e `capa`. Uma imagem só sai do disco quando nenhuma anotação a usa mais, nem no texto nem como capa.
- A grade da Home (`app/src/components/home/Grade.tsx` e `Caixa.tsx`) é usada também pela página de Anotações. Mudanças nela valem para as duas.
- Imagens das anotações são enviadas para `POST /api/anotacoes/imagens` e ficam em `api/envios/` (servidas em `/arquivos` por `api/main.py`). Na migração para Rust, essa rota e a pasta precisam ir junto.
- Nota solta (só no app desktop): a rota `/nota-rapida` abre numa janela Tauri própria (rótulo `nota-rapida`, sem moldura, transparente, efeito acrílico, sempre por cima), criada pelo front em `app/src/components/notas-rapidas/desktop.ts`. As permissões estão em `desktop/src-tauri/capabilities/default.json`. No navegador o botão de soltar não aparece. O atalho Ctrl+Shift+Espaço é global no desktop: registrado em `desktop/src-tauri/src/lib.rs` (plugin global-shortcut), que emite `atalho-nota-rapida` para o front. As janelas compartilham as notas pelo localStorage (`useSalvo` ouve o evento `storage`).
- Preferências (`app/src/lib/prefs.ts`, chave `brain-prefs`): tema `light`/`dark`/`system`, posição do menu (`menu`), tema importado ativo (`temaId`) e atalho das notas rápidas (`atalhoNotas`). Temas importados ficam em `organizalis-temas` (`app/src/lib/temas.ts`, só cores em hex). O `AppShell` publica `--folga-direita`, `--folga-baixo` e `--folga-topo` no `<html>`; elementos fixos (botão das notas, toasts, índice das Configurações) usam essas variáveis para não ficar sob o menu.
- O atalho global das notas no desktop é trocado pelo comando Tauri `definir_atalho_nota` (`desktop/src-tauri/src/lib.rs`), chamado pelo front em `notas-rapidas/desktop.ts`. O Rust sempre começa com Ctrl+Shift+Espaço; se o salvo for outro, o front o registra ao abrir.
- O modo foco (`app/src/lib/foco.ts`) esconde o menu lateral do `AppShell`; o editor de anotação desliga o modo ao sair da página.

- A Agenda já é servida pela API em Rust (`desktop/src-tauri/src/api/agenda.rs`), na porta 8001. O front manda `/api/agenda*` para `VITE_API_AGENDA_URL` (padrão `http://localhost:8001`) em `app/src/lib/api.ts`. Para a Agenda funcionar, o app desktop precisa estar rodando (`npx tauri dev` em `desktop\`), porque é ele que sobe a API Rust. O resto continua na API Python (8000). Plano completo em `desktop/PLANO_MIGRACAO.md`.

- A API que o atalho `desktop/Abrir-Organizalis.ps1` abre fica escondida, e no Windows o `--reload` do uvicorn não funciona assim (o reinício por Ctrl+C não chega ao processo). Depois de mudar o backend, reinicie a API.
- A senha do banco vem de `api/.env` (chave `password`), lida por `api/config.py`. Host, banco, usuário e porta ainda estão fixos em `api/database.py`.
- Há dois PostgreSQL instalados (13 e 18). O que roda na porta 5432 e tem o `brain_db` é o 18.
- `app/src/pages/Estudos.tsx` e `Alemao.tsx` existem, mas a rota `/estudos/alemao` depende do backend de `estudos.py` e da chave Gemini em `api/.env`.
