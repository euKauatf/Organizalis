---
name: nova-rota-api
description: Cria ou altera uma rota da API do Organizalis (FastAPI em api/routers/). Use sempre que o usuário pedir um endpoint, uma rota nova, um campo novo que o backend precisa devolver ou gravar, uma tabela nova consultada pela API, ou quando uma página do front precisar de dado que ainda não existe. Vale para qualquer área (agenda, financeiro, anotações, estudos), mesmo quando o usuário só disser "salvar isso no banco", "API de X" ou "criar endpoint".
---

# Nova rota da API

Use este procedimento para qualquer mudança em `api/routers/` ou em `api/main.py`. Antes de começar, leia `api/CLAUDE.md`. Ele tem as convenções gerais; este arquivo tem a sequência de passos.

## Antes de escrever código

- Abra o router da área (`api/routers/agenda.py`, `financas.py`, `anotacoes.py` ou `estudos.py`) e copie o padrão dele. Não crie um padrão novo.
- Confirme nomes de tabelas e colunas lendo as consultas SQL existentes. Se a tabela ou a coluna não aparecer em lugar nenhum, pergunte ao usuário antes de inventar.

## Passos

1. **Modelos de entrada.** Coloque no topo do router os modelos Pydantic: `XxxCreate` para criação e `XxxUpdate` para atualização, com os mesmos nomes de campo que o banco usa.
2. **Rota.** Escreva a rota com prefixo `/api/` no router da área. O verbo segue a ação: GET para ler, POST para criar, PUT para atualizar, DELETE para remover.
3. **Acesso ao banco.** Siga a sequência de `financas.py`: `get_db_connection()`, cursor (com `RealDictCursor` quando for ler linhas), `execute` com `%s` e nunca com f-string, `commit()` nas escritas, e fechar cursor e conexão antes de devolver a resposta.
4. **Router novo.** Se a área ainda não tiver arquivo em `routers/`, crie `api/routers/<area>.py` e adicione o import e o `app.include_router(...)` em `api/main.py`. Esquecer esse passo faz a rota simplesmente não existir.
5. **Erros.** Use `HTTPException(status_code=..., detail="mensagem em português")`, como em `anotacoes.py`. Não devolva `{"erro": ...}` com status 200.
6. **Segredos.** Nunca escreva senha, chave ou token no código. Se precisar de um valor novo, ele vai para `api/.env`.
7. **Front.** Se a resposta tiver campos novos, atualize a interface correspondente em `app/src/lib/types.ts`. Chame a rota com `api<T>()` de `app/src/lib/api.ts`. Se mudar uma interface que já existe, procure os usos com Grep antes de terminar, para não quebrar outra tela.

## Verificação

- Sintaxe do Python, a partir de `api\`: `.\venv\Scripts\python.exe -m py_compile routers\<area>.py main.py`.
- Se o usuário quiser testar de verdade e o PostgreSQL estiver rodando, sugira subir a API e usar `http://localhost:8000/docs`. Não tente subir o banco por conta própria.
- Na resposta final, diga qual rota foi criada ou alterada (método e caminho), quais campos ela recebe e devolve, e se ela foi testada contra o banco ou só checada em sintaxe.
