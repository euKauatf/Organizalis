# Plano: ajustes no banco, exportar e importar

Status: etapa 1 aprovada e feita em 2026-12-22 (sem commit). Falta testar exportar e importar no app desktop. Etapa 2 esperando aprovação.

## Problema

Os ajustes ficam no localStorage (`app/src/lib/armazenamento.ts`). O navegador e o app desktop têm cada um o seu, limpar os dados do navegador apaga tudo, e o backup não os inclui.

## O que entra

| Ajuste | Chave | Exporta | Vai para o banco |
|---|---|---|---|
| Tema, cor, fonte, menu, atalho das notas | `brain-prefs` | sim | sim |
| Temas importados | `organizalis-temas` | sim | sim |
| Blocos da tela inicial, com fotos | `brain-layout` | sim | sim |
| Verso, com foto | `brain-verso` | sim | sim |
| Disposição do verso | `brain-verso-orientacao` | sim | sim |
| Modo das Finanças | `financas:modo` | sim | sim |
| Visão inicial e começo da semana da Agenda | `agenda:preferencias` | sim | sim |
| Rascunhos das notas rápidas | `organizalis-notas-rapidas` | só se marcar | não |
| Menu recolhido, últimas escolhas das Finanças | `organizalis-sidebar-recolhida`, `financas:ultimos` | não | não |

## Etapa 1: exportar e importar

Só front, em Configurações > Dados.

- Exportar baixa um JSON com versão do formato, data e os ajustes da tabela. Uma caixa, desmarcada, inclui os rascunhos.
- Importar lê o arquivo, mostra o que vai mudar, pede confirmação e oferece Desfazer.
- Só entram chaves conhecidas, e cada uma é validada:
  - Layout que não for lista, ou que perca blocos na validação, é recusado com aviso. Nunca vira tela vazia.
  - Temas mantêm o `id` original. Sem isso, o tema em uso some. Tema inválido é pulado com aviso.
  - Rascunhos são somados aos atuais, nunca trocados. Posição e tamanho da janela ficam de fora.
- Se uma gravação falhar no meio, por falta de espaço, tudo volta ao que era.
- Desfazer só volta o que ninguém mudou depois da importação e diz o que ficou de fora.

Dois defeitos de hoje precisam ser corrigidos junto:

- `EditorVerso.tsx` lê o verso só ao abrir. Depois de importar, mostraria o antigo, e Salvar desfaria a importação.
- `NotasRapidas.tsx` não avisa o desktop quando o atalho volta ao padrão, e o antigo continua valendo até reiniciar.

Pronto quando: exportar no navegador e importar no app deixa os dois iguais, inclusive fotos e tema importado.

## Etapa 2: ajustes no banco

- Migração `ajustes`, com o próximo número livre (006 a 008 já foram usados): `ajustes (chave text primary key, valor text not null, mudado_em bigint not null)`. JSON em texto e hora em milissegundos funcionam igual no PostgreSQL e no SQLite.
- API Rust: `GET /api/ajustes` e `PUT /api/ajustes/{chave}`. Só aceita as chaves da tabela acima, com limite de 16 MB nessa rota, porque duas fotos já passam dos 2 MB padrão. `/api/ajustes` entra em `ROTAS_RUST`.
- O localStorage continua como cópia local, no mesmo formato. O tema aparece sem piscar, e tudo funciona com o app desktop fechado.

Regras da sincronia:

1. Mudou um ajuste: grava local na hora, anota como pendente com a hora da mudança e envia logo depois. A anotação fica em chave separada.
2. O banco só aceita se a hora for mais nova que a dele e sempre devolve o que ficou valendo. A pendência só sai se for a mesma que foi enviada.
3. Ao abrir e ao voltar para a janela, busca o banco. Ajuste sem pendência recebe o valor do banco, mesmo mais antigo. É isso que faz um backup restaurado valer.
4. O que vem do banco é gravado sem virar pendência, para um lado não ficar reenviando ao outro.
5. API desligada não mostra erro. Ao abrir, tenta mais algumas vezes, porque a janela abre antes da API. Em Configurações > Dados aparece se há algo por enviar.
6. Uma aba envia por vez (`navigator.locks`). A sincronia fica no `AppShell`, então a nota solta não participa.

Primeira vez em cada lado:

- Só sobe o que existe no localStorage. Valor padrão nunca é enviado.
- Ajuste que falta no banco sobe. Ajuste que falta aqui desce.
- Se os dois lados tiverem ajustes diferentes, uma pergunta única: usar os guardados ou os daqui, dizendo o que muda. Antes da troca, baixa o arquivo da etapa 1 como cópia. Blocos são comparados sem o `id`, que é aleatório.
- Temas importados dos dois lados são somados.

Textos a atualizar: seção Dados, `LinhaBackup.tsx`, `EscolherConteudo.tsx`, `como_restaurar.txt`, `CLAUDE.md` e a lista de tabelas em `PLANO_MIGRACAO.md`.

Pronto quando, com banco de teste: mudança passa entre navegador e desktop nos dois sentidos; mudança feita com a API desligada chega depois; backup antigo restaurado vale; a primeira vez com lados diferentes pergunta e guarda cópia.

## Limite conhecido

Se os dois lados mudarem o mesmo ajuste sem se falarem, vale a mudança mais recente daquele ajuste inteiro. Tema e posição do menu, por exemplo, estão no mesmo ajuste.

## Fora do plano

- Sincronizar rascunhos das notas rápidas: exigiria tratar edição ao mesmo tempo. Já dá para salvar a nota em Anotações.
- Fotos: saíram dos ajustes em 2026-12-23. Ficam na tabela `imagens_home`, e os ajustes guardam só o caminho.
- Editor de temas e correção de contraste da cor personalizada: são visuais e ficam para a etapa final.
