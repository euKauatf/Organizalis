# Frontend (app/)

React 19 + TypeScript + Vite, com Tailwind CSS v4, React Router 7, Recharts (gráficos), Lucide (ícones) e TipTap (editor de anotações). Visão geral do projeto em `../CLAUDE.md`.

## Comandos

Rodar tudo a partir de `app\`:

- `npm run dev`: servidor de desenvolvimento em `http://localhost:5173`.
- `npm run build`: checagem de tipos (`tsc -b`) e build de produção. Use antes de dar uma tarefa por pronta.
- `npm run build:site`: as páginas do servidor com contas, em `dist-site/`. É o mesmo front com `VITE_SITE=1` (`.env.site`), mais o service worker montado por `site/montar.mjs`. A versão dele inclui `../servidor/src/site.rs`, para uma CSP nova chegar a quem já tem o site guardado.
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
  - `hooks.ts`, `armazenamento.ts`, `prefs.ts`, `format.ts`, `layout.ts`, `agenda.ts`, `verso.ts`, `imagem.ts`, `fotos.ts`, `fotosDaHome.ts`: utilitários de cada área.
  - `conta.ts` (`NO_SITE`, conta aberta, prefixo das chaves), `sessao.ts` (entrar, sair e limpar o aparelho), `sincronia.ts` (ajustes entre o aparelho e o banco), `instalacao.ts` (service worker, versão nova, tela inicial). As telas de login ficam em `src/components/conta/`, `src/pages/Convite.tsx` e `src/pages/Redefinir.tsx`.
  - Nada de `localStorage` direto: use `useSalvo`, `ler`, `gravar` ou `guardarNoAparelho`, de `armazenamento.ts`. As exceções são `public/tema.js`, `conta.ts` e `sessao.ts`.
  - O que só existe no aparelho e se perde ao sair precisa entrar em `soNesteAparelho` (`sessao.ts`) e em `descreverPerda` (`components/conta/perda.ts`).

## Referências visuais

Para qualquer mudança visual ou de movimento, use a skill `referencias-front` (`.claude/skills/referencias-front/`). Ela aponta como usar reactbits.dev, transitions.dev e tasteskill.dev como base.

## Base visual

- Escolha entre opções: `Seletor` (vale na hora ou no formulário) ou `Abas` (troca o que aparece embaixo), de `components/ui`. Não monte outro seletor à mão. Os dois rolam para o lado quando não cabem e aceitam as setas do teclado.
- Resumo no topo de uma aba de Finanças: `FaixaNumeros` (`components/financeiro/Numeros.tsx`), em colunas no computador e em linhas no celular. O botão da aba vai em `acao`, com `variante="secundario"`, porque o principal é o de lançar. No celular, `AbasFinancas` mostra as duas primeiras abas e põe o resto em "Mais".
- Janela com formulário: `Modal` com os botões dentro de `RodapeModal`, que fica preso embaixo. O `Modal` já segura o Tab, responde ao Esc e trava a página atrás.
- Tamanho de texto: use os degraus do Tailwind, mais `text-micro` (11 px, o menor permitido) e `text-corpo` (15 px). Não use `text-[13px]` e parecidos.
- Texto sobre fundo de cor cheia: `text-accent-ink`, `text-good-ink`, `text-bad-ink`, `text-gold-ink`. Branco fixo some no modo escuro. Vermelho sobre o cartão escuro (`leaf`): `text-leaf-bad`.
- `lib/prefs.ts` clareia a cor de destaque no modo escuro e calcula `--accent-text` no claro, para qualquer cor escolhida continuar legível. As cores base estão em `index.css` e repetidas em `BASE` (`lib/temas.ts`): mude nos dois.
- Celular: campo de texto fica com 16 px abaixo de 768 px e em telas de toque (regra em `index.css`), senão o iPhone dá zoom sozinho. Alvo de toque com pelo menos 40 px de altura. Tamanho que muda entre dedo e mouse usa as variantes `mouse:` e `toque:` (`index.css`), nunca `md:` ou `max-md:`, que só olham a largura e encolhem os botões no tablet. O menu lateral abre só com ícones abaixo de 1024 px de largura ou 500 px de altura (`useTelaApertada`). Botão que só aparece com o mouse em cima usa `pointer-fine:` para não sumir no tablet. O subtítulo do `CabecalhoPagina` some no celular; use `subtituloNoCelular` quando ele tiver informação, e `acoesAoLado` quando a única ação couber ao lado do título.
- Movimento: `Modal` e Toast têm entrada e saída prontas (no celular a janela sobe de baixo). A saída do `Modal` usa uma cópia da janela (`components/ui/saida.ts`), então pode ser desmontado direto. Ele também devolve o foco a quem o abriu. Ao navegar pelo menu, o `AppShell` volta ao topo; no "voltar", a rolagem é mantida. A abertura (`Splash`) aparece uma vez por sessão.

## Convenções

- Componentes em PascalCase, arquivos `.tsx`. Funções utilitárias em camelCase, arquivos `.ts`.
- TypeScript estrito: não use `any`. Tipar a resposta da API com as interfaces de `types.ts`.
- Erros de API já chegam como `ApiError` com mensagem pronta. Mostre com `mensagemDeErro(e)` ou com o sistema de Toast de `components/ui/`.
- O React Compiler está ativo (`vite.config.ts`). Escreva componentes simples e evite `useMemo`/`useCallback` a menos que haja um motivo concreto.
- Estilo com classes do Tailwind direto no JSX. Estilos globais ficam em `src/index.css`.
- URL da API vem de `VITE_API_URL` (padrão `http://localhost:8000`). Não coloque o endereço fixo em outros arquivos.
