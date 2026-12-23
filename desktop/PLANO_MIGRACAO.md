# Plano: migrar a API do Organizalis para Rust

Mudança em 2026-12-22: o usuário decidiu usar o app em outros PCs com os mesmos dados, num PostgreSQL online. A etapa 4 (SQLite) sai de cena. Ver `PLANO_INSTALADOR.md`.

Status: aprovado em 2026-12-20 com as decisões 1 a 3. Etapa 0 concluída. Etapa 1 (Agenda) ligada no front: `api.ts` manda `/api/agenda*` para a porta 8001. Finanças fica por último, a pedido do usuário. Atalho "Organizalis" na área de trabalho abre tudo pelo `desktop/Abrir-Organizalis.ps1`.

## Estado atual

- Front em React (`app/`), com um único cliente HTTP em `app/src/lib/api.ts`.
- API em FastAPI (`api/`): cerca de 1.100 linhas em 4 routers (agenda, anotações, estudos, finanças) e cerca de 44 rotas.
- Banco PostgreSQL `brain_db`, com 10 tabelas usadas: `agenda_tarefas`, `agenda_categorias`, `anotacoes`, `transacoes`, `metas_investimentos`, `gastos_fixos`, `resumo_mensal`, `regras_dinheiro`, `vocabulario`, `gramatica`.
- Só `agenda_categorias` e as colunas novas de `agenda_tarefas` estão no repositório (`api/migracoes/001_...sql`). O resto do esquema foi criado fora do Git. Por isso o primeiro passo é versionar o esquema.
- Integração com o Gemini (estudos) pelo SDK Python (`api/ia.py`).

## Decisões recomendadas

1. **Como o front fala com o Rust.** Recomendo um servidor HTTP em Rust (axum) rodando dentro do app, nas mesmas rotas `/api/...`. Assim o front quase não muda: `api.ts` continua igual. A alternativa, comandos do Tauri, exige trocar cerca de 44 chamadas no front e é mais trabalho sem ganho visível agora.
2. **Banco.** Primeiro manter PostgreSQL, para comparar o Rust com a API Python no mesmo banco. Depois trocar para SQLite, que não exige instalar nem manter um serviço de banco. Isso é o que mais deixa o app leve.
3. **Chave do Gemini.** Continua em um arquivo local ignorado pelo Git, como `api/.env` hoje.
4. **Celular.** Fica para depois. Um servidor local dentro do computador não é acessível pelo celular. A escolha entre sincronizar com um servidor seu ou guardar no próprio aparelho precisa ser decidida antes da etapa 6.

## Etapas

**Etapa 0: segurança antes de tudo.**
- `pg_dump` completo do `brain_db` guardado fora do repositório, em `Documentos\Organizalis-backups\`. Restaurado em banco de teste e conferido: contagens iguais em todas as 10 tabelas.
- `pg_dump --schema-only` versionado em `api/esquema/esquema_atual.sql`. Fica fora de `api/migracoes/` de propósito: tudo que estiver lá é aplicado pelo app (`estrutura.rs`), e esse arquivo não é idempotente.
- Nenhum código de produto nesta etapa.

**Etapa 1: servidor axum com Agenda.** (Estado: rotas da Agenda escritas em `src-tauri/src/api/agenda.rs`. Comparação com a API Python: 62 de 62 passos iguais, contra cópias de teste do banco, com ids e datas iguais. Porta provisória 8001, porque a API Python continua no 8000. O teste no front foi feito em 2026-12-20: a Agenda carregou, criou, concluiu (com a próxima repetição) e apagou compromissos, e também criou, renomeou e recolorriu categorias, editou um compromisso e o reagendou arrastando, com a API Rust e um banco de teste.)
- Porta 8000, mesmas rotas e mesmos formatos JSON da API Python.
- Conexão com o PostgreSQL atual.
- Teste de equivalência: um script chama as duas APIs com as mesmas requisições e compara as respostas. A API Python continua existindo até a etapa 5.
- Critério de pronto: o front funciona com a Agenda servida pelo Rust, sem nenhuma mudança em `api.ts`.

**Etapa 2: Anotações e Finanças.** (Estado: as duas já rodam no Rust desde 2026-12-23. Só Estudos, desligado, continua no Python.)
- Anotações usa CTE recursiva (`cadeia`, `arvore`) para o caminho das pastas, e isso precisa de cuidado.
- Finanças tem `TO_CHAR` e `ON CONFLICT`, que precisam de equivalente.
- Mesmo teste de equivalência.

**Etapa 3: Estudos e Gemini.**
- Estudos tem 12 rotas, incluindo geração de frases, lacunas e histórias.
- O SDK Python vira chamada HTTP direta à API do Gemini, em Rust.
- Mesmo teste de equivalência, com cuidado extra com respostas que variam, que só valem o formato e não o texto.

**Etapa 4: troca para SQLite.**
- Escrever o esquema em SQLite, a partir do `pg_dump` da etapa 0.
- Script de migração que copia tabela por tabela e confere a contagem de linhas e somas de valores financeiros.
- Traduzir o que o SQLite não tem: `TO_CHAR` vira `strftime`, `interval` vira modificador de data, `ILIKE` vira `LIKE` (no SQLite já é sem diferença de maiúsculas para ASCII).
- Testes de equivalência de novo, agora contra o SQLite.

**Etapa 5: remover o Python do fluxo.**
- Só depois de um período de uso sem divergências. A pasta `api/` fica no Git, arquivada, até lá.
- Ajustar o CORS: a janela do Tauri usa outra origem em produção, então a API Rust libera essa origem.

**Etapa 6: recursos de computador.**
- Lembretes com notificação do sistema, ícone na bandeja, atalho global para adicionar tarefa, abertura com o Windows.

**Etapa 7: celular.**
- Depende da decisão 4. Tauri tem alvo para Android e iOS (iOS exige um Mac).

## Riscos

- **Datas e fuso horário.** Python e Rust tratam datas de forma diferente. As comparações de atrasadas e de repetição precisam dos mesmos resultados.
- **Números.** `transacoes.valor` e os saldos são numéricos. A serialização para JSON precisa dar o mesmo formato que o front espera.
- **Mensagens de erro.** O front usa `mensagemDeErro`, que lê `detail`. As rotas precisam devolver o mesmo campo.
- **Bug conhecido.** `api/routers/financas.py` devolve `return {"erro": ...}, 404`, o que não dá erro HTTP de verdade. Na migração, corrija para erro 404 correto e confirme que o front trata.
- **Esquema fora do Git.** Sem o esquema versionado, uma migração pode quebrar em silêncio. A etapa 0 resolve isso.

## Verificação em cada etapa

- Teste de equivalência entre as duas APIs para as rotas da etapa.
- `npm run build` e `npm run lint` no front.
- Abrir o app pela janela do Tauri e percorrer a área migrada.
- Conferir os dados no banco depois de criar, editar e apagar algo.

## O que preciso de você

1. Aprovar a decisão 1 (servidor axum dentro do app, sem mudar o front). Se preferir comandos do Tauri, me diga.
2. Confirmar a ordem: PostgreSQL primeiro e SQLite depois (recomendado), ou SQLite já na etapa 1.
3. Confirmar que o `pg_dump` da etapa 0 pode ser guardado fora do repositório, em um lugar seu.
