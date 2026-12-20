---
name: referencias-front
description: Usa como base as referências visuais e de movimento do Organizalis (React Bits, Transitions.dev e Taste Skill) ao criar ou melhorar telas, componentes, animações e layouts do front em app/. Use sempre que a tarefa for visual ou de interface, como "melhorar o design", "deixar mais bonito", "animação", "transição", "tela nova", "componente de fundo", "layout", "botão", "card", "hover", "arrastar" ou quando o usuário pedir um visual parecido com um desses sites.
---

# Referências do front

O usuário quer que o front seja construído com base nestes três sites, em vez de partir do zero:

| Site | Para que serve | Como usar |
|---|---|---|
| reactbits.dev | Componentes animados prontos (texto, fundos, micro-interações) | Componente pronto com código no projeto |
| transitions.dev | Transições e movimento de interface (66 na biblioteca) e regras de motion | Padrões de transição e checagem de movimento |
| tasteskill.dev | Regras de design para evitar layout genérico e checagem visual em 3 larguras | Skills `design-taste-frontend` (layout e direção de arte) e `taste-copywriting` (textos de tela) |
| impeccable.style | Vocabulário de revisão de design, com detector de "cara de IA" (63 checagens) | Skill `impeccable`, com comandos como `/polish`, `/distill` e `/clarify` |

Referência não é cópia. Adapte ao que já existe no Organizalis e às preferências do usuário.

As skills desses sites ficam instaladas no usuário (`~\.claude\skills\`), então valem para qualquer projeto nesta máquina.

## Antes de criar algo novo

1. Veja se já existe em `app/src/components/ui/` (Toast e outros). Se existir, reutilize.
2. Escolha a referência certa pela tabela acima. Se nenhuma servir, diga isso ao usuário antes de inventar.
3. Leia `app/CLAUDE.md` para as convenções do projeto.

## Stack do projeto (para bater com as referências)

- React 19 + TypeScript + Vite, Tailwind CSS v4. React Bits tem versões em TS com Tailwind (sufixo `-TS-TW`), que casam com este projeto.
- O React Compiler está ativo: componentes simples, sem `useMemo`/`useCallback` sem motivo.

## Cores e fontes vêm das preferências

O usuário escolhe cor de destaque e fonte dos títulos em Configurações (`app/src/lib/prefs.ts`). Esses valores chegam como variáveis CSS:

- `var(--accent)`: cor de destaque
- `var(--accent-ink)`: cor do texto sobre o destaque
- `var(--font-title)` e `var(--font-title-weight)`: fonte e peso dos títulos

Nunca fixe cor ou fonte de título em hex ou nome de família dentro do componente. Se uma referência traz uma cor fixa, troque pela variável.

## Movimento (transitions.dev)

- Transicione só as propriedades que mudam. Evite `transition: all`.
- Use uma duração por token (ex.: rápida para hover, mais longa para abrir painel), não valores soltos.
- Respeite `prefers-reduced-motion`: desligue ou reduza a animação quando o sistema pedir.
- Movimento deve responder a uma ação do usuário (abrir, confirmar, arrastar). Animação de entrada em todo elemento não é necessária.

## Layout e checagem (tasteskill.dev)

- Evite cartões idênticos empilhados e gradiente decorativo sem função.
- Antes de dar por pronta uma tela visual, confira em três larguras: 1440, 768 e 390 px. Procure margens desiguais, texto cortado e áreas vazias grandes.
- Entre os modelos já existentes em `app/src/components/home/` (`ModelosTela.tsx`), prefira o padrão do app a um layout novo.

## Componentes do React Bits

- Instalação, quando o usuário autorizar: `npx shadcn@latest add @react-bits/NOME-TS-TW`. Isso copia o código para o projeto, sem dependência do pacote.
- Licença: uso livre em app e site, inclusive comercial, mas os componentes não podem ser vendidos nem redistribuídos em si. Se o projeto virar produto pago, revisar isso antes.
- Antes de copiar código de qualquer site, confira a licença. Se o código for adaptado, avise o usuário para registrar a origem no README ou na mensagem do commit. Não adicione comentários no código para isso: o usuário pediu código sem comentários.

## Outras skills instaladas para o front

Escolha pela tarefa. Todas estão em `~\.claude\skills\`.

- **Movimento:** `animate` (criar) e `review-animations` (revisar). Desempenho de animação: `animation-performance` e `optimize-web-animations`. Interrupção e arraste: `interrupt-ui` e `gestures`. GSAP: `gsap`.
- **Polimento:** `emil-design-eng` (detalhes de interação), `better-ui` (raio, sombra, ícones), `better-layout`, `better-typography`, `better-colors`, `better-interface` (relatório geral com nota por área).
- **Acessibilidade e responsividade:** `better-accessibility`, `viewport-audit` (testa em todas as larguras e salva capturas antes e depois), `fix-layout-shift` (elementos que pulam ao carregar).
- **Estados e formulários:** `form-design`, `feedback-patterns`, `loading-states`.
- **Sistema visual:** `spacing-system`, `dark-mode-design`, `critique-visual-hierarchy`, `tailwindcss`.
- **Anti-clichê:** `no-ai-design-slop` (evitar defaults de IA). Respeite a direção de arte escolhida.

## Revisão visual

- Para revisar ou melhorar uma tela existente, use a skill `impeccable` (`/polish` para acabamento, `/distill` para hierarquia, `/clarify` para deixar a tarefa óbvia).
- Para textos da interface (botões, erros, vazios), use `taste-copywriting`.
- Não ative os hooks do Impeccable (`hooks on`) nem altere configurações do Claude sem o usuário pedir.

## Antes de entregar

1. `npm run build` e `npm run lint` em `app\`.
2. Verificar as três larguras, se a mudança for visual. Use a skill `playwright-cli` (`playwright-cli open <url>`, `screenshot`) ou `viewport-audit`. Os dois rodam no próprio navegador, sem subir nada no projeto.
3. Não instalar pacote nem rodar comando de terceiros sem o usuário autorizar.
