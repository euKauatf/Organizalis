# Plano: repetição da Agenda

Status em 2026-12-24: etapas 1 e 2 prontas, testadas e já na pasta principal. Falta o resto da entrega: backup da nuvem, `app.exe` recompilado e instalador novo. Até lá, a Agenda da pasta principal não funciona com o `app.exe` antigo.

## Problema

Hoje a repetição é um texto (`recorrencia`) em cada compromisso, e o próximo nasce ao concluir o atual, com a data contada a partir dele. Por isso:

- Concluir uma semanal com três semanas de atraso cria a próxima também atrasada.
- Mover um compromisso muda todos os seguintes, e apagar encerra a série sem avisar.
- As previsões do calendário não podem ser concluídas, movidas nem puladas.
- Desmarcar um concluído deixa o próximo na lista, e aparecem os dois.
- Duplicar um compromisso repetido cria uma segunda série igual.
- Não há intervalo (a cada 2 semanas), vários dias da semana nem data de fim.

## Ideia

A regra passa a ter tabela própria, a série. Cada compromisso repetido aponta para a série e guarda a data original dele nela. As próximas datas saem sempre da regra, nunca da data do compromisso anterior. Assim, mover um não arrasta os outros, e o dia 31 e o 29/02 voltam sozinhos.

O banco guarda só o compromisso atual da série e os que foram mexidos à parte. Os futuros continuam sendo previsões calculadas.

## Como vai funcionar

**Concluir com atraso**

- Diária e semanal: a próxima é a primeira data da regra de hoje em diante. As perdidas são puladas, e o aviso diz quantas.
- Mensal e anual: vêm uma de cada vez, mesmo atrasadas. Um aluguel de novembro não pago não pode sumir.

**Editar e apagar**

- Ao salvar ou apagar um compromisso repetido, a janela pergunta: "Só este" ou "Este e os próximos".
- Os já concluídos nunca mudam. Por isso não há a opção "todos".
- Um futuro que foi mudado à parte continua como está, e a janela diz quantos são.
- Apagar "só este" pula a data e traz a próxima. Apagar "este e os próximos" encerra a série no dia anterior.

**Arrastar e reagendar:** move só aquele, sem perguntar. O aviso traz o botão "Mover os próximos também".

**Previsões no calendário:** abrem com a data certa e podem ser concluídas, movidas, editadas ou puladas.

**Desmarcar:** o próximo que tinha nascido some, se ninguém mexeu nele.

**Duplicar:** cria um compromisso avulso, sem repetição.

**Formulário:** em "Repetir", as opções são não repete, todo dia, dias úteis (segunda a sexta), toda semana, todo mês, todo ano e personalizar. Personalizar abre "a cada N dias, semanas, meses ou anos", os dias da semana e "termina: nunca ou em uma data". Uma frase resume a escolha: "A cada 2 semanas, segunda e quarta, até 30 de junho".

- Se a data não cai em nenhum dos dias marcados, o primeiro fica no próximo dia marcado, e o formulário avisa.
- Na conta de "a cada 2 semanas", a semana vai de domingo a sábado, mesmo com a Agenda começando na segunda.
- Mudar só o fim não mexe nas datas. Encurtar apaga os futuros que ninguém mexeu.

**Campo rápido:** passa a entender "toda segunda e quarta", "todo dia útil" e "a cada 2 semanas". Com repetição, "até 30/06" é onde ela termina.

## Banco

Migração com o próximo número livre (hoje, 013). Todas as colunas entram de uma vez, para os outros PCs pedirem atualização uma vez só.

`agenda_series`:

| Coluna | Uso |
|---|---|
| `titulo`, `descricao`, `hora_inicio`, `hora_fim`, `categoria_id` | O que cada repetição nova recebe |
| `frequencia` | `diaria`, `semanal`, `mensal` ou `anual` |
| `intervalo` | A cada quantos, de 1 a 99 |
| `dias_semana` | Só na semanal, um ou mais dias |
| `dia_mes` | Na mensal e na anual, o dia pedido (31 continua 31) |
| `inicio`, `fim` | Primeira data e última possível; `fim` vazio não termina |
| `atual` | A data em aberto da série. As previsões são as datas depois dela |

`agenda_series_puladas`: `serie_id` e `data`, para "só este" apagado.

`agenda_tarefas` ganha `serie_id` e `serie_data` (a data original), com índice único nos dois. É ele que impede dois PCs de criarem a mesma repetição.

Conversão do que já existe:

- Cada compromisso repetido em aberto vira uma série que começa na data dele. Um mensal em mês curto recupera o dia 31 pela regra de hoje.
- Os concluídos ficam como estão, sem série. São só histórico.
- `recorrencia` e `recorrencia_gerada` continuam na tabela, sem uso. Apagá-las não tem volta e não traz ganho.

## API (`nucleo/src/agenda.rs`)

- A conta das datas fica num arquivo só dela (`agenda/regra.rs`), sem banco, com testes. A cópia que existe em `app/src/lib/agenda.ts` sai, junto com a busca do dia 31 pelo mês anterior.
- `GET /api/agenda/previstas?de=&ate=`: séries e datas previstas no período, no máximo 400 dias. É um pedido a mais ao trocar de mês.
- `POST /api/agenda` recebe `repeticao` no lugar de `recorrencia`.
- `PUT` e `DELETE /api/agenda/{id}` recebem `alcance`: `este` (padrão) ou `proximos`.
- `POST /api/agenda/series/{id}/ocorrencias`: transforma uma previsão em compromisso, para poder mexer nela.
- Toda gravação em série trava primeiro a série, depois o compromisso. As rotas `POST` usam `Envio`, como as outras.
- "Este e os próximos" a partir de uma previsão distante divide a série em duas. O que vem antes fica como está.

## Etapas

### Etapa 1: a série

Migração, conversão, rotas e a tela com o que já existe hoje, mais: conclusão com atraso, "só este" ou "este e os próximos", previsões que podem ser mexidas, desmarcar e duplicar. A escolha aparece igual na Agenda e na Home.

Pronto quando, em bancos de teste:

- A conversão de uma cópia do `brain_db` mantém todos os compromissos e datas, e rodar a migração de novo não muda nada.
- Dois pedidos ao mesmo tempo para concluir criam uma repetição só.
- Os casos deste plano passam nos testes: 31, 29/02, virada de ano, atraso, pulo e divisão da série.

### Etapa 2: regras novas

Intervalo, vários dias, dias úteis, data de fim, a tela de personalizar e as frases do campo rápido.

Pronto quando: cada regra mostra no calendário as mesmas datas que a API cria, em 1440, 768 e 390 px.

### Entrega

As duas etapas saem juntas. A migração chega à nuvem quando o app recompilado abrir, e a partir daí os outros PCs pedem atualização. Então: backup antes, `app.exe` recompilado e instalador novo no mesmo dia. Não abrir o app recompilado com uma etapa pela metade.

## Riscos

- **Não tem volta simples:** com a migração na nuvem, o app antigo não abre mais. Voltar atrás exige restaurar o backup.
- **Outras sessões:** se outra área criar uma migração antes, o número muda. Conferir na hora.
- **Séries renomeadas em mês curto:** podem ser convertidas no dia 28 ou 30 em vez do 31. Basta corrigir a data depois.

## Fora do plano

- Terminar depois de um número de vezes.
- "Última sexta do mês" e feriados.
- Compromisso de vários dias, lembretes e prioridade.
- Desfazer ao apagar, que vale para toda a Agenda e fica melhor à parte.
