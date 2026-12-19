---
name: nova-pagina
description: Cria uma nova página ou tela no front do Organizalis (React + Vite em app/). Use quando o usuário pedir uma página, tela, aba, subtela ou item novo no menu, como "criar página de metas", "tela de relatórios", "nova seção em Estudos" ou "adicionar no menu". Cobre a rota em App.tsx, o item no menu do AppShell, o arquivo da página e os tipos de dados.
---

# Nova página no front

Use este procedimento para criar uma página ou tela nova em `app/src/`. Antes de começar, leia `app/CLAUDE.md`.

## Antes de escrever código

- Abra uma página parecida que já existe (por exemplo `app/src/pages/Agenda.tsx`) e use como modelo de estrutura e de componentes.
- Confirme os nomes exatos dos componentes de `app/src/components/ui/index.tsx` antes de importar. Use os que existirem, como `CabecalhoPagina`, `Painel`, `Botao`, `Vazio` e `AvisoErro`. Não crie um componente novo se já houver um parecido.

## Passos

1. **Arquivo da página.** Crie `app/src/pages/<Nome>.tsx` com `export function <Nome>()`. Todas as páginas usam exportação nomeada, não `default`.
2. **Rota.** Registre a página em `app/src/App.tsx`, dentro do `<Route element={<AppShell />}>`. Sub-telas de uma área usam o caminho aninhado, como `/estudos/alemao`.
3. **Menu.** Só adicione a página ao menu se ela for de primeiro nível. Nesse caso, inclua um item em `NAV` no `app/src/components/layout/AppShell.tsx`, com um ícone do `lucide-react`.
   - Cuidado: a barra inferior do celular usa `grid-cols-6` e hoje já tem 6 itens (5 de `NAV` e Configurações). Um item a mais exige trocar essa classe, por exemplo para `grid-cols-7`, e conferir se os rótulos cabem. Diga isso ao usuário antes de mudar.
   - Sub-telas não entram no menu. Elas são linkadas a partir da página mãe.
4. **Dados.** Busque dados com `api<T>()` de `app/src/lib/api.ts` e defina as interfaces em `app/src/lib/types.ts`. Se o dado ainda não existir na API, pare e use a skill `nova-rota-api` antes de continuar a página.
5. **Textos.** Escreva tudo em português, com acentos corretos, como o resto do app.
6. **Estados.** Toda página que busca dados precisa tratar três casos: carregando, erro (com `AvisoErro` e `mensagemDeErro`) e vazio (com `Vazio`).
7. **Visual.** Siga as classes Tailwind das páginas existentes e o tema claro e escuro que já é usado no app. Confira no desktop e no celular.

## Verificação

Depois de criar a página, rode a skill `checar-antes-de-entregar`. Ela executa `npm run build` e `npm run lint` a partir de `app\`.

Na resposta final, diga qual arquivo foi criado, qual rota foi registrada, se o item entrou no menu, e o resultado do build.
