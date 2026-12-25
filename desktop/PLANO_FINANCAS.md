# Plano: Finanças do zero

Status: aprovado em 2026-12-20. Etapas 1, 2 (cartões), 4 (metas, adiantada a pedido do usuário) e 4b (modo avançado) concluídas em 2026-12-20, com as migrações 002 e 003 aplicadas no `brain_db`. Etapa 4c (Visão geral refeita) concluída em 2026-12-21. Etapa 3 (recorrentes) concluída em 2026-12-22, com a migração 007 aplicada no `brain_db`. Próximas, só com o ok do usuário: lançamento rápido (E), acabamento (G) e etapa 5.

Decisões do usuário (2026-12-20):
- Backend direto em Rust (`desktop/src-tauri/src/api/financas.rs`), na porta 8001, como a Agenda. Finanças sai do Python sem passar por uma reescrita intermediária.
- Os dados antigos são poucos. As tabelas novas começam vazias e as antigas (`transacoes`, `gastos_fixos`, `metas_investimentos`, `resumo_mensal`, `regras_dinheiro`) ficam no banco, intactas.
- O sistema trata de verdade: cartão de crédito (fatura e parcelas), várias contas com saldo, orçamento por categoria, lançamentos recorrentes e metas.
- A tela principal é um painel do mês, com os lançamentos abaixo.

## Ideias que guiam o desenho

1. **Todo dinheiro mora em algum lugar.** Cada entrada ou saída sai de uma conta (corrente, poupança, carteira, investimento) ou de um cartão. O saldo de cada conta é calculado, nunca digitado.
2. **Guardar não é gastar.** Aporte em meta e pagamento de fatura são movimentos entre lugares, não gastos. Por isso não inflam o "saiu" do mês nem estouram o orçamento. Hoje eles inflam.
3. **Previsto e realizado.** Contas fixas, salário e parcelas futuras aparecem no mês como previstos. Pagar é confirmar o previsto, com o valor real. Isso substitui "Contas fixas" e corrige o problema de desmarcar uma conta paga.
4. **O gasto no cartão conta na data da compra** para o orçamento e para "para onde foi". A fatura é só o momento de pagar.

## Banco (migração `api/migracoes/002_financas.sql`, idempotente)

Prefixo `fin_` para não colidir com as tabelas antigas. Valores em centavos (`BIGINT`); a API recebe e devolve reais, e converte na borda. A migração já cria todas as tabelas das etapas seguintes. Nada de `TO_CHAR` no SQL: o mês é calculado no Rust, o que facilita a troca futura para SQLite.

- `fin_contas`: nome, tipo (`corrente`, `poupanca`, `carteira`, `investimento`), cor, saldo inicial, arquivada.
- `fin_cartoes`: nome, cor, limite, dia de fechamento, dia de vencimento, conta que paga a fatura, arquivado.
- `fin_categorias`: nome, tipo (`entrada` ou `saida`), cor, ícone, arquivada. Já vem com as categorias padrão de hoje.
- `fin_lancamentos`: tipo (`entrada`, `saida`, `transferencia`, `pagamento_fatura`), descrição, valor (sempre positivo), data, categoria, conta de origem, conta de destino (transferência), cartão e mês da fatura, parcela n de N com grupo, recorrente de origem, meta, `pago` (previsto ou realizado), observação.
- `fin_recorrentes`: descrição, tipo, valor, categoria, conta ou cartão, dia do mês, início, fim opcional, ativo. Ao abrir um mês, a API cria os previstos que faltam (uma vez por mês e recorrente).
- `fin_orcamentos`: categoria, limite, mês opcional (sem mês = vale para todos; com mês = só naquele).
- `fin_metas`: título, valor alvo, prazo opcional, conta onde o dinheiro fica, cor, concluída em. O progresso é a soma dos aportes menos as retiradas (lançamentos com `meta_id`).

## API em Rust (`/api/financas/...`)

`app/src/lib/api.ts` passa a mandar `/api/financas*` para a URL da API Rust, como já faz com `/api/agenda*`. Erros sempre com status HTTP de verdade e `detail`, usando `comum.rs`.

- `contas`, `cartoes`, `categorias`, `metas`, `recorrentes`, `orcamentos`: listar, criar, editar, arquivar ou apagar.
- `lancamentos?mes=2026-12`: lista do mês, já com os previstos gerados. `POST` aceita `parcelas: N` e cria as N parcelas nas faturas seguintes. `PUT /{id}/pagar` confirma um previsto com o valor real.
- `resumo?mes=2026-12`: tudo o que o painel precisa numa chamada: saldo por conta, entrou, saiu, resultado, a pagar no mês, faturas abertas, orçamento por categoria e próximos vencimentos.
- `evolucao?meses=12`: entradas e saídas por mês, para o gráfico.
- `faturas/{cartao_id}?mes=2026-12`: itens e total da fatura. `POST .../pagar` gera o pagamento a partir da conta escolhida.
- `metas/{id}/aporte` e `metas/{id}/retirada`.

## Front (`app/src/pages/Financeiro.tsx` e `app/src/components/financeiro/`, reescritos)

Seletor de mês no topo e abas:

- **Visão geral (painel do mês):** saldo total e por conta; entrou, saiu e resultado do mês; quanto falta pagar; gráfico de evolução de 12 meses (Recharts); orçamento por categoria com barras e alerta de estouro; próximos vencimentos e faturas; últimos lançamentos.
- **Lançamentos:** extrato do mês agrupado por dia, com busca e filtros (conta, cartão, categoria, tipo, previstos). Os previstos aparecem com o botão de pagar.
- **Cartões:** fatura atual e próximas, limite usado e parcelas em aberto.
- **Metas:** progresso, prazo e quanto guardar por mês para chegar a tempo.
- **Ajustes:** contas, cartões, categorias, recorrentes e orçamentos.

Lançamento rápido: um botão sempre visível abre o formulário, que lembra a última conta e categoria usadas. O visual segue a skill `referencias-front`.

A Home troca as duas chamadas antigas (`Home.tsx:67-68`) por `/api/financas/resumo`.

## Etapas (cada uma termina usável e testada)

1. **Base (feita):** migração 002, `financas.rs` com contas, categorias, lançamentos (entrada, saída e transferência) e resumo. Front com Visão geral (sem gráfico), Lançamentos e Ajustes > Contas e Categorias.
2. **Cartões (feita):** sem migração nova (as colunas já existiam na 002). A compra no cartão é uma saída com `cartao_id`, sem conta, sempre paga, e conta como gasto no dia da compra. A fatura de uma compra é o mês do vencimento: compras a partir do dia de fechamento vão para o fechamento seguinte, e se o vencimento é menor ou igual ao fechamento, ele cai no mês depois do fechamento. Parcelas: N lançamentos com `grupo_parcela` (id da primeira), datas e faturas mês a mês, e o resto dos centavos na primeira. Editar ou apagar uma parcela refaz ou apaga a compra inteira (`GET /lancamentos/{id}/compra` devolve total, data e parcelas para preencher o formulário). Pagar fatura cria um `pagamento_fatura` que sai da conta e não conta como gasto. Pagamento parcial é aceito, e pagamento maior que o que falta, recusado. O resumo traz `cartoes` (limite usado, fatura do mês, atraso), soma ao `a_pagar` o que falta das faturas até o mês e desconta isso do saldo previsto da conta que paga. Mudar os dias do cartão recalcula as faturas a partir da atual. Front: aba Cartões (`components/financeiro/cartoes/`), cartão e parcelas no formulário de lançamento, e as faturas em "Para pagar e receber".
3. **Recorrentes e orçamento:** previstos gerados por mês, pagar com valor real, orçamento por categoria no painel.
   - Feito em 2026-12-22. Código em `desktop/src-tauri/src/api/financas/recorrentes.rs` e `app/src/components/financeiro/recorrentes/`; aba "Recorrentes" nos dois modos e opção "Repetir todo mês" no lançamento.
   - Geração: qualquer leitura de um mês cria os previstos que faltam até ele, no máximo 24 meses à frente. `fin_recorrentes_meses` marca cada mês já gerado, então apagar um mês não o traz de volta e leituras simultâneas não duplicam. Rota nova que leia lançamentos por mês precisa chamar `gerar_previstos` antes.
   - Só mensal. `inicio` guarda sempre o dia 1 do primeiro mês e `fim` o último dia do último. Dia 29 a 31 cai no último dia dos meses curtos. Se o dia já passou no mês em que começa, entra como atrasado.
   - Editar refaz os não pagos do mês atual em diante. Pausar, apagar ou arquivar a conta/cartão tira só os não pagos de hoje em diante; os atrasados e os pagos ficam. Retomar não cria os meses que passaram parados.
   - No cartão, a ocorrência fica `pago = false` até a data e depois vira paga sozinha. Enquanto é prevista, aparece em `fatura.previsto`, não entra no total nem no limite, mas desconta do "Livre para gastar" e do saldo previsto.
   - Ficaram de fora: recorrência anual ou semanal e transferência recorrente.
4. **Metas (feita, adiantada):** migração `003_financas_metas.sql` (ícone na meta e tabela `fin_metas_movimentos`). Cada aporte ou retirada é um movimento. A meta pode ter conta própria: aí guardar vira uma transferência "Guardar: X" para ela, retirar vira "Retirar: X" de volta, e o lançamento fica ligado à meta (`meta_id`), sem edição direta. Sem conta própria, o movimento só marca quanto do dinheiro é da meta. Ritmo: (alvo − guardado até o mês passado) ÷ meses até o prazo, contando o atual. O "já guardado" ao criar entra com data do mês anterior, para não contar como guardado no mês. Front: aba Metas (`components/financeiro/metas/`) e bloco no painel.
4b. **Modo avançado (pedido em 2026-12-20, depois dos cartões):** chave Básico/Avançado no topo de Finanças, salva no aparelho (`useSalvo`). O básico fica como está (Visão geral, Lançamentos, Metas, Ajustes). O avançado acrescenta: tabela de lançamentos (colunas ordenáveis, edição na linha, seleção múltipla, exportar CSV), gráficos e relatórios (evolução do saldo, gastos por categoria ao longo dos meses, comparação com meses anteriores e médias) e orçamento por categoria. O fluxo de caixa dia a dia ficou de fora por escolha do usuário. Feito: rotas `/orcamentos` (limite padrão ou só de um mês), `/relatorio?ate=&meses=` e `/lancamentos/lote` (apagar, categoria, pagar); front em `app/src/components/financeiro/avancado/` (`AbaOrcamento`, `TabelaLancamentos`, `AbaRelatorios`, este carregado sob demanda por causa do Recharts). No avançado, "Para onde foi" mostra o limite de cada categoria.
4c. **Visão geral refeita (2026-12-21):** ordem Livre para gastar, ritmo, próximos vencimentos, para onde foi, últimos lançamentos e metas; componentes em `components/financeiro/visao/`. "Livre para gastar" (só no mês atual) = saldo das contas `corrente` e `carteira`, menos os previstos até o fim do mês (com os atrasados) e menos as faturas em aberto, incluindo a que ainda não fechou; o valor por dia conta hoje. Entradas previstas e metas não entram na conta, só aparecem como aviso. Transferência prevista entre contas do dia a dia não desconta. Cartão pago por poupança ou investimento também não. Cartão arquivado com fatura em aberto continua no resumo até ser quitado, e fatura paga com data depois do fim do mês segue descontada. No `/resumo`: `livre`, `ritmo` (gasto acumulado por dia, deste mês e do anterior), `comparacao` (até o mesmo dia; saiu o campo `anterior`), `contas[].dia_a_dia` e `cartoes[].em_aberto`. O gráfico de ritmo é SVG próprio, para não carregar o Recharts na tela principal. Combinado para depois: lançamento rápido e acabamento.
4d. **Correções (2026-12-25):** quatro itens da análise de 2026-12-24.
   - Mudar os dias do cartão (`novas_faturas`, em `nucleo/src/financas.rs`): compra em fatura encerrada ou que já tem pagamento fica onde está, nenhuma entra em fatura encerrada e paga, e as parcelas seguem uma por mês. Editar uma compra sem trocar o cartão nem a data mantém a fatura dela.
   - Marcar como pago (`/pagar` e lote) o que ainda ia vencer passa a data para hoje, para o saldo mudar na hora. `/pagar` aceita também `conta_id`.
   - "Agendado" (`agendado`, em `lib/financas.ts`) é o pago com data futura: o saldo só muda no dia. Entra em `pendentes` do `/resumo`, junto com pagamento de fatura e transferência de meta com data futura, que só abrem para ver. No formulário, data futura marca "Ainda vou pagar" sozinha.
   - Janela de formulário nova nas Finanças usa `JanelaForm`, que pergunta antes de descartar.
   - Testes em `nucleo/src/financas/testes.rs`. O de banco é ignorado por padrão: `cargo test --lib financas -- --include-ignored`, com a senha do PostgreSQL local em `ORGANIZALIS_TESTE_SENHA`. Ele cria e apaga o próprio banco.
5. **Fechamento:** gráfico de evolução, bloco da Home, remover rotas e telas antigas. As rotas Python de finanças e o router saem de `main.py` só com o ok do usuário. As tabelas antigas continuam no banco.

Checagens a cada etapa: `cargo check` e `cargo clippy` em `desktop/src-tauri`, `npm run build` e `npm run lint` em `app`, e um teste pelo front contra um banco de teste.

## Como testar sem mexer nos dados reais

- Banco de teste `brain_db_teste_fin`: esquema de `api/esquema/esquema_atual.sql` mais `api/migracoes/002_financas.sql`.
- API de teste: compilar com `CARGO_TARGET_DIR` em outra pasta (o `app.exe` aberto trava o executável) e rodar com `ORGANIZALIS_BANCO=brain_db_teste_fin`, `ORGANIZALIS_API_PORTA=8011` e `ORGANIZALIS_ORIGENS=http://localhost:5174`. A cópia abre uma janela do app: defina também `WEBVIEW2_USER_DATA_FOLDER` com uma pasta temporária, senão ela disputa a pasta do WebView com o Organizalis de verdade e não abre.
- Front de teste: `VITE_API_AGENDA_URL=http://localhost:8011 npx vite --port 5174` em `app\`.

## Em aberto

- Os componentes antigos (`AbaMes`, `AbaContas`, `AbaMetas`, `AbaRegras`, `TransacaoForm`) não são mais usados pela página, mas continuam no disco até a etapa 5, quando o usuário decide se apaga.
- A Home ainda lê `/api/transacoes` e `/api/gastos_fixos` (dados antigos) até a etapa 5.

- **Regras de divisão (%)**: saem no desenho novo, e o orçamento por categoria cobre a mesma necessidade. Se fizerem falta, voltam como "orçamento em porcentagem da renda".
- Importar os lançamentos antigos para as tabelas novas: dá para fazer depois, se o usuário quiser.
