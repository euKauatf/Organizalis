# Frontend (app/)

React 19 + TypeScript + Vite, com Tailwind CSS v4, React Router 7, Recharts (gráficos), Lucide (ícones) e TipTap (editor de anotações). Visão geral do projeto em `../CLAUDE.md`.

## Comandos

Rodar tudo a partir de `app\`:

- `npm run dev`: servidor de desenvolvimento em `http://localhost:5173`.
- `npm run build`: checagem de tipos (`tsc -b`) e build de produção. Use antes de dar uma tarefa por pronta.
- `npm run lint`: ESLint.

## Estrutura

- `src/App.tsx`: rotas. Cada página nova precisa ser registrada aqui, dentro do `AppShell`.
- `src/pages/`: uma página por rota.
- `src/components/<área>/`: componentes específicos de uma área (`home/`, `financeiro/`). Componentes usados por mais de uma área ficam em `src/components/` ou em `src/components/ui/`.
- `src/components/ui/`: componentes genéricos reutilizados (ex.: Toast). Antes de criar um componente de botão, modal ou aviso, veja se já existe um aqui.
- `src/components/layout/`: casca da aplicação (`AppShell`) e sincronização de preferências.
- `src/lib/`: funções e tipos compartilhados.
  - `api.ts`: único cliente HTTP. Use `api<T>(caminho, { method, body })` para chamar o backend, e não `fetch` direto.
  - `types.ts`: interfaces dos dados que vêm da API. Mantenha-as alinhadas com os modelos Pydantic do backend.
  - `hooks.ts`, `armazenamento.ts`, `prefs.ts`, `format.ts`, `layout.ts`, `agenda.ts`, `verso.ts`, `imagem.ts`: utilitários de cada área.

## Referências visuais

Para qualquer mudança visual ou de movimento, use a skill `referencias-front` (`.claude/skills/referencias-front/`). Ela aponta como usar reactbits.dev, transitions.dev e tasteskill.dev como base.

## Convenções

- Componentes em PascalCase, arquivos `.tsx`. Funções utilitárias em camelCase, arquivos `.ts`.
- TypeScript estrito: não use `any`. Tipar a resposta da API com as interfaces de `types.ts`.
- Erros de API já chegam como `ApiError` com mensagem pronta. Mostre com `mensagemDeErro(e)` ou com o sistema de Toast de `components/ui/`.
- O React Compiler está ativo (`vite.config.ts`). Escreva componentes simples e evite `useMemo`/`useCallback` a menos que haja um motivo concreto.
- Estilo com classes do Tailwind direto no JSX. Estilos globais ficam em `src/index.css`.
- URL da API vem de `VITE_API_URL` (padrão `http://localhost:8000`). Não coloque o endereço fixo em outros arquivos.
