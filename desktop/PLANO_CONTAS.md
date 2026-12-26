# Plano: contas com login e uso no celular

Status: etapas 1 e 2 feitas em 2026-12-23. Etapa 3 aprovada e em andamento. As outras esperam aprovação. O servidor está no ar só com uma conta de teste.

## O que foi decidido

- Login com e-mail e senha, para umas 5 pessoas próximas. Sem lançamento ao público.
- Usar no celular e no computador, com os mesmos dados.
- Isto substitui a etapa 5 do `PLANO_INSTALADOR.md`: os outros computadores vão entrar com login, não com a conexão do banco.

## Como vai funcionar

```
Celular (navegador) ─────────────┐
                                 ├─> Servidor (API em Rust + site) ─> Neon: um banco por conta
Computador (app Organizalis) ────┘
```

- **Servidor:** a mesma API em Rust de hoje, rodando na internet. Só ele conhece a senha do banco. Ele também entrega o site.
- **Contas:** só por convite, com link de uso único. Desde 2026-12-25, quem cuida do servidor cria o link com um toque, sem e-mail, e ele vale 30 dias; a pessoa escreve nome, e-mail e senha. O do dono continua com e-mail e 3 dias. A conta em si não vence. Cada conta tem um banco próprio no mesmo projeto do Neon, então as consultas de hoje continuam iguais, sem filtro por pessoa.
- **Celular:** o site abre no navegador e pode ser instalado na tela inicial, no Android e no iPhone, sem loja.
- **Computador:** o app continua o mesmo. A API local vira um repassador: recebe os pedidos da tela e os leva ao servidor com a sessão, que fica no Gerenciador de Credenciais do Windows.

## Serviços

| Serviço | Para quê | Custo esperado |
|---|---|---|
| Render, Virgínia (EUA), plano grátis, que dorme após 15 minutos sem uso | servidor | US$ 0, sem cartão |
| Neon, projeto novo na Virgínia, só para as contas | banco | US$ 0, sem cartão |

- Decidido em 2026-12-24: nada de cartão nem de gasto por enquanto. Por isso o Fly.io saiu. Ele fica em São Paulo e acorda mais rápido, mas exige cartão e, se o uso passar de US$ 5 no mês, cobra o mês inteiro.
- Sem cartão cadastrado, o Render suspende o serviço em vez de cobrar. Limites por mês: 750 horas ligado e 5 GB de saída. Leva perto de 1 minuto para acordar. Ele também pode suspender um serviço grátis que use muito um banco de fora.
- O Render não tem São Paulo. O banco das contas fica na mesma região do servidor, porque cada pedido faz várias consultas. O projeto do Neon que já existe, com os dados do usuário, fica em São Paulo e não entra na etapa 3.
- Descartados: Cloudflare Workers (exige reescrever o servidor, e 10 ms de processador por pedido não bastam para conferir a senha; o Containers é pago), Koyeb (pede cartão), Railway (só um crédito inicial) e Oracle (recupera máquina ociosa e exige cuidar do servidor).
- Preços e limites conferidos nas páginas oficiais em 2026-12-24. O servidor não guarda nada em disco e roda de um `Dockerfile`, então dá para trocar de hospedagem.
- No Neon grátis, todas as contas do projeto dividem 1 GB, 100 CU-horas e 5 GB de tráfego por mês. O primeiro limite a apertar deve ser o 1 GB, por causa das imagens. Cada conta terá uma cota. Se faltar, o plano pago do Neon não tem mínimo mensal e deve custar poucos dólares.
- O banco só dorme sem consultas. Verificação de saúde do servidor não pode tocar no banco.

## Segurança

O pior erro possível é uma pessoa ver os dados de outra. Regras:

1. O banco é escolhido só pela sessão, nunca por algo que o aparelho manda. Testes provam que a conta A não lê nem grava na B, inclusive imagens, fotos, backup e envio repetido.
2. Senha guardada com argon2id (19 MiB, 2 passagens), mínimo de 15 caracteres, de preferência uma frase. Tentativas com espera crescente, por conta e por endereço. Mesma mensagem para e-mail inexistente e senha errada.
3. Sessão sorteada de 256 bits; o banco guarda só o hash. No site, cookie `__Host-`, `Secure`, `HttpOnly`, `SameSite=Strict`. Vale 30 dias sem uso e 180 no total. Tela com os aparelhos conectados e botão de encerrar.
4. Todo pedido confere a origem, inclusive os GET, porque alguns das Finanças gravam (`gerar_previstos`).
5. O repassador do computador confere `Host` e `Origin`. Sem isso, qualquer site ou programa local usaria a conta.
6. CSP no site e no app.
7. Esqueci a senha: o dono gera um link de uso único, válido por 1 hora. Um comando no servidor recupera a conta do dono.
8. Nenhum conteúdo, endereço de banco ou senha em registro.

Quem cuida do servidor consegue, tecnicamente, ver os dados de todos. As pessoas precisam saber disso antes de entrar.

## O que impede hoje

1. A API guarda uma ligação só, para o processo inteiro (`api/mod.rs`), e nenhuma rota pede login.
2. O crate é um só e traz Tauri, cofre do Windows e registro. O servidor é Linux.
3. Banco vazio não abre: nenhuma migração cria `agenda_tarefas` nem `anotacoes`, e a 001 falha. As outras tabelas antigas não são usadas pelo Rust.
4. Finanças e Anotações usam `Local::now()`. Num servidor em UTC, das 21h à meia-noite já seria amanhã, e compras previstas no cartão seriam marcadas como pagas um dia antes.
5. Tema, blocos, verso, modo das Finanças e opções da Agenda ficam no aparelho. O celular começaria do zero (etapa 2 do `PLANO_AJUSTES.md`).
6. Fotos e blocos de uma pessoa iriam para a conta de outra no mesmo navegador (`fotosDaHome.ts` envia o que estiver guardado).
7. O backup depende do `pg_dump` deste computador.
8. A tabela `envios` só é limpa quando o app abre. Num servidor sempre ligado, cresceria sem parar.

## Etapas

### Etapa 1: servidor com contas, rodando só neste computador

- Separar um núcleo em Rust (API e banco), usado pelo app e pelo servidor novo, em `servidor/`.
- Criar uma conta do zero: as duas tabelas que faltam e depois as migrações de sempre.
- Banco de contas: pessoas, convites, sessões e redefinições.
- Uma ligação por conta, com 1 ou 2 conexões cada, e login na frente de todas as rotas, inclusive `/arquivos`.
- Uma função única para "hoje", com o fuso de São Paulo.
- Limites de tamanho por rota, cota por conta e limpeza de `envios`.

Pronto quando: duas contas de teste usam o servidor ao mesmo tempo, nenhuma alcança a outra, e o app atual continua funcionando como antes.

Feito em 2026-12-23:

- `nucleo/` (a API, sem mudança nas rotas) e `servidor/` (contas, sessões, convites, redefinição, cota de 150 MB por conta). Pacotes novos: `argon2`, `blake2`, `password-hash` e `phc`, só no servidor.
- Duas contas usadas ao mesmo tempo, com os mesmos números de item e as mesmas chaves de envio: nenhuma viu dado, imagem ou foto da outra. A estrutura de uma conta nova ficou igual à do `brain_db`.
- App: 171 pedidos comparados entre o executável anterior e o novo, sem diferença.
- Memória: 11 MB parado e pico de 87 MB com 4 imagens de 8 MB e logins juntos. 256 MB bastam (medido no Windows; medir de novo na etapa 3).
- Revisão de segurança: 9 achados confirmados, nenhum que alcance outra conta. Corrigidos, menos a busca em contas com muito texto. O que sobrou está anotado nas etapas 2 e 3.

### Etapa 2: site com login e pronto para o celular

- Telas de entrar, convite, nova senha, aparelhos conectados e sair.
- Ajustes no banco, pela etapa 2 do `PLANO_AJUSTES.md`.
- Dados do aparelho separados por conta e limpos ao sair, incluindo fotos e imagens guardadas.
- Instalação na tela inicial, aviso de versão nova e CSP. Esconder no celular o que é só de computador (atalhos, pasta de backup).
- Apagar fotos da Home que não estão em uso. Hoje elas contam na cota para sempre, porque o servidor ainda não conhece os ajustes.
- Trocar os textos que falam do PostgreSQL e de "Configurações > Dados" para quem usa pelo servidor.
- Texto de nota que não chegou ao servidor fica guardado no aparelho e é enviado depois.

Pronto quando: numa tela de celular simulada, dá para entrar, usar todas as páginas e sair sem deixar dados.

Feito em 2026-12-23, só neste computador:

- O site é o mesmo front, compilado com `npm run build:site`, e o servidor entrega as páginas. São 62 arquivos, perto de 950 KB para baixar.
- Testado num celular simulado (390 px), em 768 px e em 1440 px: convite, todas as páginas, senha nova, aparelhos, sair, trocar de conta no mesmo aparelho, duas abas, sem internet e versão nova. Depois de sair, não sobra chave, foto nem resposta da API no navegador.
- O app do computador foi testado com a CSP e com os ajustes no banco, num banco de teste.
- Duas revisões do código: a primeira achou 18 defeitos, e a segunda, sobre os consertos, mais 7. Todos foram corrigidos. Os piores apagariam temas importados, fotos ou textos ainda não enviados.
- Ainda não testado: iPhone e Android de verdade, e a instalação na tela inicial. Fica para a etapa 3.

### Etapa 3: no ar, com uma conta de teste

- Pronto em 2026-12-24: `render.yaml`, `.dockerignore`, `servidor/Dockerfile` e `servidor/Convidar-Dono.ps1`. Testado neste computador com um usuário de banco sem poderes de administrador: convite, login em dois aparelhos, a mesma nota nos dois e a página de espera da hospedagem no lugar da API. No ar desde 2026-12-24 em `https://organizalis.onrender.com`; cada resposta simples leva perto de 0,2 s. Publicar de novo: Manual Deploy, no painel do Render.
- O usuário cria a conta no Render e o projeto no Neon, e digita o endereço do banco no painel. O Render lê o código do GitHub, então ele precisa estar lá.
- Medir a velocidade, a memória e o tempo para acordar, inclusive com o site instalado na tela inicial.
- Testar no celular de verdade com dados fictícios. O usuário entrou com a conta de teste em 2026-12-24; ele usa iPhone.
- Medir envio lento: um GIF de 8 MB não termina em 60 segundos abaixo de 1,4 Mbit/s.
- A busca lê o texto de todas as notas de uma vez. Só pesa em conta com dezenas de MB de texto.

Pronto quando: o celular do usuário entra na conta de teste, cria e edita coisas, e o computador vê o mesmo.

### Etapa 4: os dados do usuário (parte 1 pronta em 2026-12-24)

Medido em 2026-12-24, com um banco de teste e a distância simulada:

| Caminho | Listas | Resumo das Finanças |
|---|---|---|
| Computador direto no banco em São Paulo, como hoje | perto de 0,06 s | perto de 0,2 s |
| Computador direto no banco na Virgínia | perto de 0,5 s | perto de 1,5 s |
| Servidor na Virgínia com o banco em São Paulo | perto de 0,6 s | perto de 1,6 s |
| Tudo pelo servidor, com o banco ao lado dele | perto de 0,2 s | perto de 0,25 s (estimado) |

Decisão recomendada: os dados vão para a Virgínia, num banco da conta do usuário, e o computador também entra pelo servidor, com login. Os outros caminhos deixam o computador ou o celular lento.

Ordem, cada parte com o ok do usuário:

1. **Login no app do computador, só com a conta de teste.** A API local vira um repassador: guarda a sessão no Gerenciador de Credenciais, confere `Host` e `Origin` e leva os pedidos ao servidor. Precisa de um pacote novo para falar HTTPS. As chaves do aparelho passam a levar o prefixo da conta, como no site, sem perder rascunhos nem temas. Enquanto está aberto ou na bandeja, o app chama `/saude` de 10 em 10 minutos, para o servidor não dormir; 750 horas por mês cobrem um serviço ligado o mês inteiro.
   - Feito e testado em 2026-12-24 numa cópia do app, com servidor e bancos locais: entrar, sair, trocar de conta, sessão encerrada de longe, servidor fora do ar, imagem de 7 MB, nota solta e a ida e volta entre os dois modos.
   - O HTTPS usa `hyper-rustls` e `tokio-rustls`, com o `ring`, o mesmo da conexão com o banco. Contra o servidor de verdade, um login inexistente voltou como senha errada em 1,4 s, e um certificado de outro endereço foi recusado.
   - O app instalado no computador do usuário já tem o login: instalador de 2026-12-24, 15:16. Falta entrar por ele com a conta de teste, no servidor de verdade, o que só o usuário pode fazer.
   - Os rascunhos e temas de hoje ficam no modo sem login. Levá-los para a conta é da parte 3, junto com os dados.
   - O app instalado em 2026-12-24 não faz backup nenhum no modo conta. O próximo instalador, com a parte 2, resolve.
2. **Backup de todas as contas**, feito pelo computador do usuário com um usuário do banco que só lê. Sem isso, o backup semanal de hoje pararia, porque o app deixa de conhecer a senha do banco. Testar restaurando num banco local.
   - Etapa 1 feita em 2026-12-24, só com bancos de teste neste computador: o usuário que só lê (`servidor criar-leitor`) e o backup (`backup_contas.rs`). Duas contas com notas, imagens e compromissos foram copiadas, restauradas e comparadas, sem diferença. Num servidor vazio, seguindo o texto de ajuda, as duas pessoas entraram e viram os dados.
   - O usuário do backup não consegue gravar, apagar nem criar nada. Se uma conta não puder ser lida, o backup inteiro é recusado e não deixa sobras.
   - Etapa 2 feita em 2026-12-24, sem instalador novo: tela em Configurações > Dados, endereço no cofre do Windows, backup semanal com ou sem login, 4 automáticos guardados de cada tipo e aviso depois de 14 dias.
   - Testada numa cópia do app, com servidor e bancos locais: endereço errado, do dono e de outro banco recusados; primeiro backup; automático no modo conta; aviso de 20 dias; senha trocada no meio e conserto. O endereço não fica na página nem no registro.
   - Etapa 3 preparada em 2026-12-25, à espera do ok. O roteiro está logo abaixo, em "Roteiro da etapa 3 do backup".
3. **Mudança dos dados.** Backup, gravações paradas em São Paulo, cópia para o banco da conta, comparação linha a linha (o mesmo método de `nuvem.rs`) e só então a troca. Conferir antes se tudo cabe na cota de 150 MB. O banco de São Paulo fica 30 dias só para leitura.
   - Ferramenta feita e testada em 2026-12-25, só com bancos locais: `desktop/src-tauri/src/mudanca.rs`, em Configurações > Dados > "Levar para a minha conta". Os dados de verdade ainda não foram levados. O roteiro está em "Roteiro da mudança dos dados".
4. **Fecho.** Instalador novo, senha do banco antigo trocada e a conta de teste apagada.

Pronto quando: iPhone e computador mostram os mesmos dados, conferidos com o backup, e um backup foi restaurado com sucesso.

Para voltar atrás: até a troca, basta não trocar. Depois dela, o banco de São Paulo tem tudo até aquele dia, e os backups têm o resto.

#### Roteiro da etapa 3 do backup

O site no ar em 2026-12-25 é anterior aos Hábitos e ao histórico das notas. Publicar leva também essas duas novidades, e com elas as migrações 014 e 015.

| Passo | Quem faz | O que muda | Como voltar |
|---|---|---|---|
| 1. Commit e push | usuário | só o GitHub; o Render não publica sozinho | novo commit |
| 2. Manual Deploy no Render | usuário | site novo; cada conta recebe a 014 e a 015 no primeiro uso | "Voltar o servidor", abaixo |
| 3. Conferir o site e a conta de teste no iPhone | os dois | nada | |
| 4. Backup pelo app instalado e cópia do instalador atual | os dois | nada | |
| 5. Gerar o instalador, instalar e abrir | o Claude gera, o usuário instala | o banco de São Paulo recebe a 014 e a 015; os outros PCs pedem atualização | "Voltar o app", abaixo |
| 6. Entrar com a conta de teste no app e rodar `servidor/Criar-Leitor.ps1` | usuário | usuário `organizalis_leitor` no Neon da Virgínia | "Desligar o leitor", abaixo |
| 7. Colar o endereço em Configurações > Dados | usuário | endereço no cofre e primeiro backup | Desligar, na mesma tela |
| 8. Restaurar esse backup num banco local e conferir | o Claude | nada na nuvem | |

- O Render publica o que está no GitHub, mas o instalador sai da pasta deste computador. No passo 5, nenhum outro chat pode estar com mudança pela metade em `app/`, `nucleo/` ou `desktop/`: tudo commitado e testado antes.
- Parar no passo que falhar. O 6 depende do 5, porque só o app novo tem a tela.
- A tela só aparece para a conta que cuida do servidor. Se a de teste não for essa, usar a que for.
- Voltar o servidor: o Rollback do Render sozinho não basta, porque a versão antiga recusa o banco já migrado (erro 426). Antes, em cada banco `conta_...`, no SQL Editor do Neon: `DELETE FROM migracoes WHERE numero IN (14, 15);`. Ensaiado aqui em 2026-12-25: a versão antiga volta a ler e gravar, e a nova entra depois sem perder nada. O plano grátis do Render só volta às duas publicações anteriores.
- Voltar o app: o mesmo comando no banco de São Paulo e o instalador antigo. As tabelas novas ficam, sem uso. Não ensaiado no Neon. O instalador novo sai com o mesmo nome do antigo, então copiar o antigo antes.
- Antes de voltar o servidor para uma versão anterior a 2026-12-25, cancelar os convites abertos: a versão antiga criaria uma conta sem e-mail com eles.
- Desligar o leitor: `ALTER ROLE organizalis_leitor NOLOGIN;`. Rodar o `Criar-Leitor.ps1` de novo religa, com outra senha.
- Falta confirmar no Neon: `ALTER ROLE ... SET` e `ALTER DEFAULT PRIVILEGES`. Criar usuário por comando já funcionou lá, em "Levar para a nuvem". Não criar esse usuário pelo painel do Neon: ele nasceria com poderes demais, e o app o recusaria.
- Tráfego: o Neon grátis dá 5 GB por mês por projeto e suspende o banco até o mês seguinte se passar. Cinco contas cheias, de 150 MB, dariam perto de 3 GB por mês só de backup semanal. Medir antes da etapa 5.

#### Roteiro da mudança dos dados

Os dados vão para um banco novo no servidor das contas. A conta só passa a usá-lo depois de tudo comparado, e o banco que ela usava fica lá, sem mudança.

1. Publicar o servidor com o código de 2026-12-25 ou mais novo e abrir a conta uma vez no site. Sem isso, a ferramenta recusa, porque a conta ainda não tem as migrações deste app.
2. Instalar o app novo em todos os computadores e abrir o site no celular uma vez, para ele pegar a versão nova. Numa página antiga, "Entre de novo" não reage depois da mudança; a saída é "Usar outra conta".
3. No app, "Usar com login", entrar na conta que vai receber os dados e voltar por Conta > "Dados sem login". É essa sessão que diz qual é a conta.
4. Fechar o app nos outros computadores. "Levar para a minha conta": colar o endereço do dono do projeto da Virgínia, conferir o nome e as quantidades e confirmar.
5. Entrar de novo, com a mesma senha, no computador e no celular, e conferir. Depois, fazer um backup das contas.

O que muda: a conta ganha outro número e perde as sessões, o que separa tudo o que os aparelhos guardaram dela antes. O usuário do app no banco de São Paulo passa a só ler, em todos os computadores.

Para voltar atrás, no SQL Editor do Neon (o que foi criado na conta depois da mudança fica no banco novo):

- Em São Paulo, com o nome do usuário do app e o do banco: `ALTER ROLE organizalis_NUMERO IN DATABASE BANCO RESET default_transaction_read_only;`
- Na Virgínia, só se a conta precisar voltar ao banco de antes. O nome dele está no registro do app (`organizalis.log`):

```sql
BEGIN;
DELETE FROM sessoes WHERE conta_id = NUMERO;
DELETE FROM redefinicoes WHERE conta_id = NUMERO;
UPDATE contas SET id = nextval(pg_get_serial_sequence('contas', 'id')), banco = 'conta_DE_ANTES' WHERE id = NUMERO;
COMMIT;
```

- Testado aqui: a cópia igual linha a linha, a conta trocada no meio, a segunda vez recusada, o celular com uma página velha aberta e os dois comandos de volta. Falta confirmar no Neon: `ALTER ROLE ... IN DATABASE ... SET` pelo próprio usuário do app. Se for recusado, a mudança para antes da troca e nada muda.
- Se o app fechar no meio da cópia, sobra na Virgínia um banco `conta_...` que nenhuma conta usa. No fecho, apagar esse e o de antes, conferindo com `SELECT banco FROM contas`.

### Etapa 5: as outras pessoas

A primeira é o pai do usuário, no Android. Só depois da etapa 4, porque depende do backup de todas as contas.

- "Baixar meus dados" e "Apagar minha conta".
- Página curta dizendo o que é guardado, onde e quem consegue ver.
- Testar num Android de verdade antes do convite.
- Convidar uma pessoa, esperar alguns dias e depois as outras.

## Depois

- Notificações dos compromissos. No iPhone, só com o site na tela inicial e iOS 16.4 ou mais novo.
- Criar e editar sem internet. É um projeto à parte.
- Compartilhar algo entre contas, entrar com Google, app de loja (no iPhone exige Mac e US$ 99 por ano).

## Riscos

- O login é a parte em que errar custa mais. Por isso ele é testado aqui antes de ir para a internet.
- Se o servidor cair, o app para para todos, no celular e no computador.
- Sem internet, continua sem funcionar, como hoje.
- A primeira abertura do dia soma o servidor e o banco acordando. Medir na etapa 3.
- Duas etapas de verificação no Render, no GitHub, no Neon e no e-mail do dono: quem entrar neles alcança os dados de todos.
- LGPD: uso particular entre pessoas próximas pode ficar fora da lei, mas isso não é garantido. O plano já segue o básico: avisar, exportar e apagar. Se um dia houver cobrança ou abertura ao público, procurar orientação jurídica antes.

## Falta saber

- Versão do iOS do iPhone do usuário. Para notificações, precisa ser 16.4 ou mais nova.
- Se o pai do usuário usaria só o Android ou também um computador.
- Quanto o servidor leva para acordar. Na medição de 2026-12-24, depois de 17 minutos parado, ele respondeu em 0,5 s: não tinha dormido.
