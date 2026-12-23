# Plano: instalador para outros PCs, com os dados na nuvem

Status: etapas 1 a 3 feitas em 2026-12-23, sem commit. Etapa 4 feita em 2026-12-23: os dados estão na nuvem. Etapa 5 substituída pelo `PLANO_CONTAS.md` (login em vez de conexão com o banco), proposto e esperando aprovação.

Testado no app instalado (numa pasta de teste, com uma cópia do banco): primeira conexão e mensagens de erro, reabertura, troca de conexão, banco fora do ar e volta, segunda abertura, porta 8011 ocupada, exportar ajustes, backup e registro de erros sem senha.

## O que foi decidido

- Outros PCs com Windows, todos vendo os mesmos dados.
- O banco sai deste computador e vai para um serviço online. Celular e Mac ficam de fora por enquanto.
- Isto substitui a troca para SQLite (etapa 4 do `PLANO_MIGRACAO.md`): o PostgreSQL continua.

## Como vai funcionar

Cada PC instala o Organizalis. O app traz a tela e a API em Rust, que se conecta ao banco online com criptografia. Na primeira abertura ele pede o endereço de conexão, testa e guarda no Gerenciador de Credenciais do Windows. Python, Node e PostgreSQL deixam de ser necessários nos outros PCs.

Consequências:
- Sem internet, o app abre, mas não mostra os dados.
- Compromissos, finanças, anotações e imagens passam a ficar também num serviço de terceiros.

## Serviço recomendado: Neon, plano grátis, São Paulo, PostgreSQL 18

| | Neon | Supabase |
|---|---|---|
| Espaço grátis | 1 GB | 500 MB |
| Sem uso | dorme em 5 min e acorda sozinho | pausa após 7 dias e só volta pelo painel |
| PostgreSQL 18 | sim | não confirmado |
| Histórico grátis | 6 horas | nenhum |

- Tráfego: 5 GB por mês no plano grátis. As imagens ficam guardadas no app e não são baixadas de novo a cada abertura.
- O limite que pode incomodar são 100 CU-hora por mês, perto de 13 h por dia de banco acordado no tamanho mínimo. Se estourar, o banco para até o mês virar. Não há cobrança.
- Os números são das páginas oficiais em 2026-12-22. Conferir na criação da conta.

## O que impedia no começo

Os itens 1 a 4 foram resolvidos na etapa 1. O 5 fica para a etapa 2 e o 6 para a etapa 3.

1. `frontendDist` aponta para uma pasta que não existe: o `tauri build` falha.
2. A API não aceita o endereço da janela instalada (`http://tauri.localhost`).
3. Servidor, usuário e caminho da senha estão presos a este PC (`banco.rs`), e a conexão não tem criptografia (`tls-none`).
4. A API só abre a porta depois de conectar ao banco, uma vez. Abrir o app sem rede deixaria tudo parado até reabrir.
5. Anotações e as imagens dependem do Python.
6. Dois PCs podem apagar o trabalho um do outro: a nota é gravada inteira, sem conferir se mudou no outro.

## Etapas

### Etapa 1: app que instala e abre

Só mexe na base do desktop. Continua usando o banco daqui.

- Corrigir `frontendDist` e liberar `http://tauri.localhost`.
- Tela de conexão na primeira abertura, com teste. Em desenvolvimento, `api/.env` continua valendo.
- Conexão com criptografia e conferência do certificado (`VerifyFull`) para qualquer servidor que não seja este PC.
- API abre a porta primeiro, tenta de novo quando a rede volta e diz "sem internet" em vez de "erro interno". Registro de erros em arquivo, sem a senha.
- Uma janela só: abrir de novo traz a que já está aberta. A versão de desenvolvimento usa outro nome e outra porta, para as duas conviverem aqui.
- Instalador `.exe` em português, sem pedir administrador.

Pronto quando: o instalador abre neste PC com Agenda e Finanças funcionando, inclusive ao abrir sem rede e reconectar.

### Etapa 2: Anotações em Rust, imagens no banco

- 15 rotas de `anotacoes.py` mais a que serve as imagens, comparadas com a API Python em cópias do banco.
- Imagens numa tabela própria, com o mesmo endereço `/arquivos/anotacoes/...`, para as notas antigas continuarem certas.
- Proteção de nota: se ela mudou em outro PC, o app avisa e guarda as duas versões, em vez de gravar por cima.

Pronto quando: o app funciona com a API Python desligada.

Feito em 2026-12-23. 711 pedidos comparados com a API Python em cópias do banco; diferem só ids inválidos na URL (400 em vez de 422 ou 404). Imagem fora de uso some 30 dias depois, não na hora. `api/envios/` e `anotacoes.py` continuam no lugar, sem uso.

### Etapa 3: vários PCs ao mesmo tempo

- Travas ao editar compromisso e lançamento, para não duplicar repetição nem compra no cartão.
- Telas recarregam ao voltar para a janela.
- Repetir um envio que caiu não cria item em dobro.
- Resumo e relatório das Finanças usam uma conexão só e menos idas ao banco. O resumo faz perto de 29 idas hoje: imperceptível aqui, sentido pela internet.
- Migrações passam para o Rust, com registro da versão. PC desatualizado recebe "Atualize o Organizalis".

Pronto quando: dois apps ligados ao mesmo banco de teste passam pelos casos acima. Combinar com a sessão Finanças.

Feito em 2026-12-23. Dois apps no mesmo banco de teste, gravando juntos: nenhuma repetição, compra ou fatura em dobro (o app anterior falhou nos mesmos testes). Consultas por pedido: resumo de 18 para 11, relatório de 12 meses de 44 para 7 (com os dados de hoje). Se um PC some no meio de uma gravação, os outros esperam até 15 s. Fica assim: se os dois PCs editam o mesmo compromisso ou lançamento, vale o último a salvar. Para a etapa 4: o usuário do banco precisa ser dono das tabelas, porque é o app que aplica as migrações.

### Etapa 4: levar os dados

1. Você cria a conta e o projeto (São Paulo, versão 18). Eu não crio contas nem recebo a senha: você a digita na tela do app.
2. Backup novo, com todas as migrações já aplicadas aqui.
   O botão de backup recusa banco online por enquanto: o `pg_dump` do Windows não acha as raízes de certificado (testado com `sslrootcert=system`). Resolver nesta etapa.
3. Restaurar no banco online e conferir contagem de linhas, somas das finanças e imagens.
4. Usuário do banco só para o app, sem poder de administrador.
5. O banco daqui fica parado e guardado. Nada é apagado.

Pronto quando: este PC usa o banco online e os números batem.

Feito em 2026-12-23. O usuário criou o projeto no Neon (São Paulo) e enviou pelo app. Conferido por fora: compromissos, lançamentos e imagens iguais aos daqui, e o backup feito da nuvem restaura num PostgreSQL comum com as 23 tabelas iguais. Os itens 2 a 5 viraram um botão no app: Configurações > Dados > Levar para a nuvem. Testado com um segundo PostgreSQL 18 com criptografia, dono sem superusuário e ordenação igual à do Neon: gravações durante o envio, app fechado no meio, certificado desconhecido, banco que já tem dados, segundo envio no mesmo projeto, backup da nuvem e restauração aqui. O Neon de verdade mostrou um defeito que o teste não pegou: o backup trazia uma opção só dele e não restaurava aqui. Corrigido em `backup.rs` e conferido no app final.

O app de desenvolvimento deste PC também passa a usar a nuvem, com os mesmos ajustes. Não é preciso instalar nada aqui.

### Etapa 5: outros PCs

- Instalar, colar a conexão (Configurações > Dados > Copiar conexão, no PC que já usa a nuvem) e importar os ajustes pelo arquivo.
- Backup: o botão continua só nos PCs com PostgreSQL. Nos outros, ele avisa. As imagens já vão dentro do backup.
- Atualizar é instalar a versão nova por cima.

## Depois

- Ajustes no banco (etapa 2 do `PLANO_AJUSTES.md`), para tema e blocos ficarem iguais em todos os PCs.
- Atualização automática. Precisa de um lugar para publicar os instaladores e de uma chave guardada.

## Cuidados

- O instalador não é assinado. O Windows mostra "Windows protegeu o computador", e é preciso clicar em "Mais informações" e "Executar assim mesmo". Onde o Controle Inteligente de Aplicativos estiver ligado, ele bloqueia: conferir antes. Não desligar essa proteção só por isso.
- Neste PC, a última tela do instalador oferece criar um atalho na área de trabalho. Ele se chama Organizalis e substitui o que já existe e abre o app de desenvolvimento: desmarcar, ou renomear o antigo antes.
- Exportar os ajustes no app atual, com os rascunhos marcados, antes de trocar pelo instalado. Ele guarda os ajustes em outro lugar e abre com o padrão.
- Na desinstalação, "apagar dados do app" remove os ajustes locais. A conexão continua guardada no Gerenciador de Credenciais (`banco.Organizalis`): ao deixar de usar um PC, apagar por lá.

## O que ainda não foi testado

- Instalar em outro PC, com os avisos do Windows na tela.
- Conexão real com o Neon e a demora ao acordar o banco.

## Preciso do seu ok para

- Baixar os pacotes da etapa 1: criptografia do `sqlx` (rustls), `keyring`, `tauri-plugin-single-instance` e o NSIS, que o Tauri baixa sozinho para montar o instalador.
