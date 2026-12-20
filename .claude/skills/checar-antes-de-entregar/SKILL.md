---
name: checar-antes-de-entregar
description: Roda as verificações do Organizalis antes de dar uma tarefa por pronta ou antes de commitar: build e lint do front, checagem de sintaxe do Python e revisão do diff. Use sempre que terminar uma mudança em app/ ou api/, e quando o usuário disser "terminei", "pode fechar", "tá pronto?", "revisa isso", "passa uma checada" ou "antes de commitar".
---

# Checar antes de entregar

Use este procedimento no fim de qualquer mudança em `app/` ou `api/`, antes de dizer que a tarefa está pronta. O objetivo é que nada seja dado como pronto sem ter sido verificado.

## Passos

1. **Ver o que mudou.** Na raiz do repositório (`D:\KaBrain`), rode `git status` e `git diff --stat`. O repositório está no meio de uma reorganização, então há muitos arquivos alterados que não são desta tarefa. Considere só os arquivos ligados ao que foi pedido.

2. **Front (se `app/` mudou).** A partir de `app\`:
   - `npm run build`
   - `npm run lint`

   Se der erro, mostre a saída relevante. Se o erro estiver em um arquivo que você não tocou, diga que ele já existia antes da mudança, em vez de corrigir algo fora do escopo.

3. **Back (se `api/` mudou).** A partir de `api\`, para cada arquivo Python alterado:
   - `.\venv\Scripts\python.exe -m py_compile <arquivo>`

   Depois, procure senhas ou chaves escritas no código nas linhas novas do diff. Use Grep por `password`, `senha`, `api_key` e `token`. Se achar, aponte e não repita o valor na resposta.

4. **Revisão do diff.** Leia o diff das partes alteradas e procure:
   - nomes de campos que não batem entre o Pydantic do back e a interface em `app/src/lib/types.ts`;
   - rotas novas sem registro em `api/main.py`, ou telas novas sem rota em `app/src/App.tsx`;
   - chamadas de API feitas com `fetch` direto, em vez de `api<T>()`;
   - código morto, importações não usadas e comentários que só repetem o código.

   Se o usuário quiser uma revisão mais profunda, faça-a como um passo à parte, com a mesma leitura do diff, mais os critérios de segurança e de regras de negócio.

5. **Relatar.** Liste cada verificação com o resultado: passou ou falhou, e a saída relevante se falhou. Diga claramente o que não foi possível rodar e por quê. Nunca afirme que está tudo certo sem ter rodado a checagem correspondente.

6. **Commit e push.** Só faça se o usuário pedir. Antes de commitar, confirme quais arquivos entram no commit, para não misturar a reorganização que está pendente com a tarefa atual.
