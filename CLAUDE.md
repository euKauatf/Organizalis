# Organizalis

Aplicação pessoal de organização (o nome vem de "organiza" + "-lis", relativo a organização). O repositório e a pasta continuam como `KaBrain`. Aplicação pessoal com um painel de páginas (Home, Agenda, Financeiro, Anotações, Estudos, Configurações). Tudo é em português: código, nomes de variáveis, rotas, comentários e mensagens.

## Estrutura

- `api/`: migrações do banco e o backend Python antigo (FastAPI), hoje só para Estudos. Ver `api/CLAUDE.md`.
- `nucleo/`: a API em Rust (rotas, regras e banco), usada pelo app desktop e pelo servidor.
- `desktop/`: o app Tauri para Windows, que sobe a API do `nucleo/` neste computador.
- `servidor/`: servidor com contas e login, para usar no celular. Ainda não está no ar. Plano em `desktop/PLANO_CONTAS.md`.
- `app/`: frontend React + TypeScript + Vite. Ver `app/CLAUDE.md`.
- `api/venv/` e `.venv/`: ambientes virtuais. Não editar nem versionar.

## Como rodar

Pré-requisitos: PostgreSQL rodando em `localhost:5432` com o banco `brain_db`.

Backend (a partir de `api\`):

```powershell
.\venv\Scripts\activate
uvicorn main:app --reload
```

Frontend (a partir de `app\`):

```powershell
npm run dev
```

- API Python (só Estudos, desligado) em `http://localhost:8000`, documentação automática em `http://localhost:8000/docs`.
- Front em `http://localhost:5173`. O CORS (`api/main.py`) libera esse endereço, `http://127.0.0.1:5173` e `http://tauri.localhost`, que é o do app instalado.

Checagens do front antes de dar uma tarefa por pronta: `npm run build` e `npm run lint`, dentro de `app\`.

## Áreas da aplicação

Cada área costuma ser uma sessão separada. Quando uma mudança atravessar áreas, faça-a na sessão Geral e registre a decisão aqui.

| Área | Front | Back |
|---|---|---|
| Home | `app/src/pages/Home.tsx`, `app/src/components/home/` | — |
| Agenda | `app/src/pages/Agenda.tsx`, `app/src/components/agenda/`, `app/src/components/TarefaForm.tsx`, `TarefaItem.tsx`, `TarefaDetalhes.tsx`, `app/src/lib/agenda.ts` | `api/routers/agenda.py` |
| Financeiro | `app/src/pages/Financeiro.tsx`, `app/src/components/financeiro/` | `api/routers/financas.py` |
| Anotações | `app/src/pages/Anotacao.tsx` | `nucleo/src/anotacoes.rs` e `anotacoes/` |
| Estudos e Alemão | `app/src/pages/Estudos.tsx`, `app/src/pages/Alemao.tsx` | `api/routers/estudos.py`, `api/ia.py` |
| Notas rápidas | `app/src/components/notas-rapidas/` (montado no `AppShell`, rascunhos no localStorage) | usa as rotas das Anotações |
| Configurações | `app/src/pages/Configuracoes.tsx`, `app/src/components/configuracoes/`, `app/src/lib/prefs.ts`, `app/src/components/layout/PrefsSync.tsx` | — |
| Geral | `app/src/App.tsx`, `app/src/components/layout/`, `app/src/components/ui/`, `app/src/lib/` (api, hooks, types, armazenamento) | `api/main.py`, `api/database.py`, `api/ia.py` |

## Regras gerais

- Antes de mudar algo, leia o arquivo. Não invente nomes de campos, rotas ou componentes: confira no código.
- Mudança pequena e localizada: faça direto. Mudança que toque mais de uma área ou que altere formato de dados: proponha o plano antes.
- Não faça refatorações amplas que não foram pedidas.
- Não coloque senhas, chaves de API ou tokens no código. Valores sensíveis ficam em `api/.env` (já ignorado pelo Git).
- Não commite nem faça push sem pedido explícito.
- O repositório está no meio de uma reorganização (vários arquivos deletados e novos ainda não versionados). Não restaure nem apague arquivos sem perguntar.

## Pontos de atenção conhecidos

- O editor de anotações (`app/src/components/anotacoes/useEditorRico.tsx`, `extensoes.ts`, `BarraFerramentas.tsx`) é usado também pelas Notas rápidas. Mudanças nele valem para os dois.
- Itens de anotação têm quatro tipos (`tipo` em `anotacoes`): `pasta`, `arquivo`, `texto` e `imagem`. Texto e imagem são cartões do mural da pasta (a imagem guarda em `conteudo` o caminho `/arquivos/anotacoes/...`, e o arquivo some do disco quando o cartão é apagado). O `conteudo` de uma pasta é o texto que aparece no topo dela. `GET /api/anotacoes` devolve também `total_itens`. A migração `004_anotacoes_grade_capa.sql` acrescentou `ordem`, `largura`, `altura` (disposição na grade, gravada por `PUT /api/anotacoes/disposicao`) e `capa`. Uma imagem só sai do disco quando nenhuma anotação a usa mais, nem no texto nem como capa.
- Lixeira das anotações: `PUT /api/anotacoes/{id}/lixeira` marca `apagado_em` (migração `005_anotacoes_lixeira.sql`) só no item escolhido, e o que está dentro dele some junto. `PUT /{id}/restaurar` desfaz (volta para a raiz se a pasta de origem estiver na lixeira). Passados 30 dias, o item é apagado de vez quando a lixeira é usada. O `DELETE /{id}` continua apagando na hora. Toda consulta nova em `anotacoes` precisa ignorar o que está na lixeira, inclusive o que está dentro de uma pasta apagada (`esta_na_lixeira`).
- Busca, recentes e fixados das anotações: `GET /api/anotacoes/busca?q=` procura todas as palavras no título e no texto sem HTML (inclui LaTeX), sem ligar para acento nem maiúscula; a comparação é feita no Rust (`anotacoes/texto.rs`), não no banco. `GET /api/anotacoes/inicio` devolve `fixados` e `recentes` (arquivos e textos). As duas usam a consulta `VISIVEIS`, que já ignora a lixeira e traz `caminho` (nomes das pastas acima). A migração `006_anotacoes_edicao_fixar.sql` criou `editado_em`, que só muda quando o título ou o conteúdo muda de verdade, e `fixado_em`, gravado por `PUT /{id}` com `fixado: true/false`. No front: `BuscaAnotacoes.tsx` (Ctrl+K fora do editor; dentro dele, Ctrl+K continua sendo link) e `AcessoRapido.tsx` (faixas do início). Abrir um texto ou imagem leva à pasta com `state: { destacar: id }`.
- Enquadramento das capas e imagens: a migração `008_anotacoes_enquadre.sql` criou `enquadre_x` e `enquadre_y` (0 a 100, vazio = centro), o ponto da imagem que sempre aparece, usado como `object-position`. São gravados por `PUT /{id}`, e trocar ou tirar a capa limpa os dois. Toda miniatura nova de capa ou imagem deve usar `posicaoDaImagem` (`anotacoes/enquadre.ts`). O véu dos textos com capa (`veu-capa`, em `index.css`) cobre só a área do texto.
- Anotações abaixo de 1024 px: as pastas ficam aos pares (prop `meia` da `Grade`; a que sobra ocupa a linha, a ordem não muda) e textos com mais de 300 px são recolhidos com "Mostrar tudo" (`CartaoTexto.tsx`).
- Pastas das anotações: o cartão só mostra o emoji quando ele não é o padrão (`EMOJI_PASTA`, em `anotacoes/aparencia.ts`). O tamanho padrão de cada tipo, usado até o usuário arrumar a página, está em `anotacoes/disposicao.ts`.
- Arrumar as anotações: soltar um cartão no meio de uma pasta guarda o item nela (props `recebe`, `onGuardar` e `saindo` da `Grade`); parar na borda da pasta reordena, e Esc cancela. "Arrumar na página", no menu do item, abre a barra `ArrumarItem.tsx`, para mover e redimensionar por toque ou teclado. Ordem e tamanho são gravados só por `gravarDisposicao` (`anotacoes/disposicao.ts`), que põe os pedidos em fila; o Desfazer usa `devolverAoLugar`. Os cartões deslizam por `useDeslizar` (`home/deslizar.ts`), ligado pela prop `animar`, usada também pela Home.
- As ações de um item (renomear, fixar, cor, capa, mover, lixeira) ficam num menu só, aberto pelo botão "⋯" ou pelo botão direito (`acoesComCapa.tsx` monta a lista e `MenuAcoes.tsx` desenha). Para uma ação nova, acrescente nessa lista, não um botão no cartão.
- A grade da Home (`app/src/components/home/Grade.tsx` e `Caixa.tsx`) é usada também pela página de Anotações. Mudanças nela valem para as duas.
- Altura dos blocos: só a Home passa `alturaAuto` para a `Grade`, e aí cada bloco cresce conforme o conteúdo (a coluna vem do layout salvo; só a posição vertical é recalculada). Quando o usuário puxa a altura, o layout grava `alturaFixa: true` (`app/src/lib/layout.ts`). Sem `alturaAuto`, como nas Anotações, valem as linhas fixas.
- Ajustar os blocos da Home: a alça de cada bloco (`data-pega`, em `Caixa.tsx`) arrasta ou abre o painel `home/AjustarBloco.tsx` (largura, altura, mover, trocar, adicionar depois, remover; setas movem e Shift com setas muda o tamanho). Ela aparece ao passar o mouse e fica sempre visível no Personalizar. Só existe quando a `Grade` recebe `onAjustar`, que as Anotações não passam. O botão `Passo.tsx` é usado também pelo `ArrumarItem.tsx`. No celular, o painel publica `--folga-painel` no `<html>`, que os toasts somam para não cobri-lo.
- `toast(texto, tipo, { rotulo, aoClicar })` mostra um aviso com botão, usado para "Desfazer". O Desfazer de `moverVarias` (`app/src/lib/agenda.ts`) dispara o evento `organizalis:agenda`, que faz toda `useAgenda` aberta recarregar.
- Fotos da Home (blocos de imagem e verso): ficam na tabela `imagens_home` (migração `010_imagens_home.sql`), servidas pela API Rust em `/api/imagens-home` (`nucleo/src/imagens_home.rs`). O ajuste salvo guarda só o caminho, cujo nome é o sha256 do arquivo. `app/src/lib/fotos.ts` mantém uma cópia no IndexedDB (`organizalis-fotos`), então a foto aparece com o app desktop fechado. `app/src/lib/fotosDaHome.ts` envia o que falta ao abrir a Home, ao focar a janela e quando a conexão volta; é ele que leva as fotos antigas (data URL no localStorage), trocando cada uma só depois que o servidor confirma. Para mostrar uma foto, use `useFoto`; para guardar, `guardarFoto`. Remover um bloco não apaga a foto do banco. Exportar ajustes embute as fotos no arquivo, que continua na versão 1.
- Datas que precisam acompanhar a virada do dia usam `useAgora` (`app/src/lib/hooks.ts`). `new Date()` direto no componente fica preso ao primeiro valor por causa do React Compiler.
- Imagens das anotações: `POST /api/anotacoes/imagens` grava na tabela `anotacoes_imagens` (migração `009_anotacoes_versao_imagens.sql`), e a API Rust as mostra em `/arquivos/anotacoes/<nome>`, o mesmo endereço de antes. Uma imagem tirada de uma nota é só marcada (`solta_em`) e some 30 dias depois, se ninguém a usar, porque recortar e colar, desfazer ou outro PC ainda podem precisar dela. A pasta `api/envios/` ficou como cópia antiga e não recebe mais nada. `python levar_imagens.py`, em `api\`, leva os arquivos dela para o banco (necessário ao restaurar um backup que ainda tenha `envios/`).
- Nota mudada em outro PC: quem grava `conteudo` manda `versao` (a que leu), `gravador` (um uuid por editor) e `vez` (número crescente). Se a versão não bate e o último a gravar foi outro, a API guarda o texto numa cópia "… (outra versão)" (`copia_de`) e responde `copia: true`; sem `gravador`, responde 409. Pedido atrasado do mesmo editor é ignorado. No front, todo texto passa por `criarCaneta` (`anotacoes/caneta.ts`), via `useTextoDaNota` nos cartões e na pasta ou direto no `EditorArquivo`. Não grave `conteudo` com `api()` solto. Para acrescentar no fim, use `juntarAoFim`. Ao voltar para a janela, a página relê (`useAoVoltar`) e o editor aberto recebe o texto novo por `trocarConteudo`, sem entrar no desfazer.
- Nota solta (só no app desktop): a rota `/nota-rapida` abre numa janela Tauri própria (rótulo `nota-rapida`, sem moldura, transparente, efeito acrílico, sempre por cima), criada pelo front em `app/src/components/notas-rapidas/desktop.ts`. As permissões estão em `desktop/src-tauri/capabilities/default.json`. No navegador o botão de soltar não aparece. O atalho Ctrl+Shift+Espaço é global no desktop: registrado em `desktop/src-tauri/src/lib.rs` (plugin global-shortcut), que emite `atalho-nota-rapida` para o front. As janelas compartilham as notas pelo localStorage (`useSalvo` ouve o evento `storage`).
- Preferências (`app/src/lib/prefs.ts`, chave `brain-prefs`): tema `light`/`dark`/`system`, posição do menu (`menu`), tema importado ativo (`temaId`) e atalho das notas rápidas (`atalhoNotas`). Temas importados ficam em `organizalis-temas` (`app/src/lib/temas.ts`, só cores em hex). O `AppShell` publica `--folga-direita`, `--folga-baixo` e `--folga-topo` no `<html>`; elementos fixos (painel das notas, toasts, índice das Configurações) usam essas variáveis para não ficar sob o menu.
- O atalho global das notas no desktop é trocado pelo comando Tauri `definir_atalho_nota` (`desktop/src-tauri/src/lib.rs`), chamado pelo front em `notas-rapidas/desktop.ts`. O Rust sempre começa com Ctrl+Shift+Espaço; se o salvo for outro, o front o registra ao abrir.
- O botão das notas rápidas (`notas-rapidas/BotaoNotas.tsx`) fica no menu, e no celular no topo, ao lado do tema. O botão flutuante só aparece no modo foco, quando o menu some.
- O modo foco (`app/src/lib/foco.ts`) esconde o menu lateral do `AppShell`; o editor de anotação desliga o modo ao sair da página.

- A API em Rust (`nucleo/src/`, porta 8001; o backup fica em `desktop/src-tauri/src/api/`) serve Agenda, Finanças, Anotações, fotos da Home e backup. O front manda essas rotas para `VITE_API_AGENDA_URL` (padrão `http://localhost:8001`) pela lista `ROTAS_RUST`, em `app/src/lib/api.ts`. Para elas funcionarem, o app desktop precisa estar rodando (`npx tauri dev` em `desktop\`), porque é ele que sobe a API Rust. Só Estudos, desligado, continua na API Python (8000), e o atalho não a sobe mais. `api/routers/anotacoes.py` não é mais usado: mudanças vão no Rust. Plano completo em `desktop/PLANO_MIGRACAO.md`.

- Vários PCs no mesmo banco (`nucleo/src/`):
  - Migrações: o app aplica sozinho as de `api/migracoes/` no primeiro pedido, uma vez cada, e registra na tabela `migracoes`. Arquivo novo precisa entrar em `MIGRACOES`, em `estrutura.rs` (um teste confere). Banco com migração que o app não conhece responde 426, e o front mostra `AvisoAppAntigo.tsx`. O backup fica fora dessa barreira.
  - Toda rota que cria algo recebe `Envio` (`envio.rs`): chama `repetido` no começo da transação e `concluir` no fim. A chave vai no cabeçalho `X-Envio`, posta por `api.ts` em todo POST às rotas Rust. O front repete uma vez sozinho quando a conexão cai.
  - Nas Finanças, gravação composta abre a transação com `escrever(&pool)`, que faz os PCs gravarem um de cada vez. Na Agenda, `atualizar_tarefa` trava o compromisso com `FOR UPDATE`. Editar uma compra mantém os números das parcelas.
  - Telas: `useCarregar(caminho, inicial, deps, { aoVoltar: true })` relê em silêncio ao voltar à janela (`app/src/lib/aoVoltar.ts`). Por isso os dados podem mudar com um campo aberto: compare o que foi digitado com o valor de quando o campo abriu, não com o atual.
- Data e hora no Rust vêm de `nucleo/src/hoje.rs` (`hoje()` e `agora()`), sempre no fuso de São Paulo, porque o servidor roda em UTC. `Local::now()` não entra no núcleo: um teste confere.
- O `nucleo/` não pode usar nada de Tauri, do Windows nem estático global com dados: ele atende várias contas no mesmo processo. O que é só do computador fica em `desktop/src-tauri/src/`.
- Servidor com contas (`servidor/`, `cargo run` nessa pasta): cada conta tem um banco próprio (`conta_<código>`), escolhido só pela sessão (`Sessao`, em `acesso.rs`), nunca por algo que o aparelho manda. Rota nova do núcleo já nasce atrás do login, porque tudo que não é rota do servidor cai em `dados::atender`.
  - Ambiente: `ORGANIZALIS_CONTAS` (endereço do banco das contas), `ORGANIZALIS_SITE` (endereço público, conferido em todo pedido), `PORT`, `ORGANIZALIS_ESCUTAR` (padrão `127.0.0.1`), `ORGANIZALIS_CABECALHO_IP` (só atrás da hospedagem), `ORGANIZALIS_COTA_MB`.
  - `servidor convidar-dono EMAIL` e `servidor redefinir EMAIL` mostram links. Migrações do banco das contas ficam em `servidor/migracoes/` e entram na lista de `app.rs`.
  - Conta nova: `api/esquema/conta_nova.sql` cria as duas tabelas mais antigas e depois rodam as migrações de sempre. Esse arquivo não entra em `MIGRACOES`.
  - Testes só com bancos locais próprios, criados e apagados pelo teste. O `brain_db` recusa gravações, então crie os bancos conectando em `postgres`.
- Dados na nuvem (`desktop/src-tauri/src/nuvem.rs`, tela em `configuracoes/LinhaNuvem.tsx`): "Levar para a nuvem" trava as gravações daqui, faz um backup, cria no servidor um usuário só do app (`organizalis_<número>`, dono das tabelas), envia com o `pg_restore`, compara as duas cópias e só então troca a conexão. O banco daqui fica com `default_transaction_read_only`: gravar nele responde 409.
  - Depois disso o `brain_db` local está parado no tempo. Não use os dados dele como atuais, e nunca teste contra a nuvem: testes usam cópias locais, com `ORGANIZALIS_BANCO` e `ORGANIZALIS_API_PORTA`. Uma cópia assim não lê o cofre do usuário, a não ser com `ORGANIZALIS_COFRE` (outra entrada).
  - Consulta com `ORDER BY` em texto leva `COLLATE "pt-BR-x-icu"`, porque a ordem padrão da nuvem põe "Água" depois de "Z". Cada consulta a mais custa uma ida pela internet, e o plano grátis tem limite de tráfego.
  - `pg_dump` e `pg_restore` só por `ferramentas.rs`, que leva os certificados (`desktop/src-tauri/certificados/raizes.pem`, da Mozilla) e a senha pelo ambiente. O backup da nuvem copia só as tabelas de `public`: função ou tipo próprio criado numa migração ficaria de fora. O Neon põe nas colunas uma opção só dele (`pg_attver`), que o PostgreSQL comum recusa; `tirar_marcas_do_servico` (`backup.rs`) a transforma em comentário no arquivo. Mudou algo no backup? Restaure um feito da nuvem num banco de teste.
  - Migração nova também chega à nuvem quando este app abre, e os outros PCs passam a pedir atualização: gere o instalador junto.
- App instalado: `npm run instalador`, em `desktop\`, gera o instalador (NSIS, por usuário) em `desktop/src-tauri/target/release/bundle/nsis/`. Ele é separado do app de desenvolvimento: identifier `com.organizalis.desktop` (o de desenvolvimento é `com.organizalis.app`), executável `organizalis.exe`, front em `http://tauri.localhost` e API Rust na porta 8011. No Rust, `INSTALADO` é a compilação release; no front, `INSTALADO` está em `app/src/lib/api.ts`. Não precisa da API Python.
- Conexão do app instalado: na primeira abertura, `PortaConexao.tsx` pede o endereço do banco ou a senha do PostgreSQL local. Fica no Gerenciador de Credenciais do Windows (serviço `Organizalis`), gravada por `desktop/src-tauri/src/cofre.rs` (a conexão em si está em `nucleo/src/conexao.rs`); para trocar, `LinhaConexao.tsx`, em Configurações > Dados. O app de desenvolvimento usa a mesma conexão guardada; sem ela, a de `api/.env`. A da nuvem fica também em `banco-nuvem`, para "Voltar para a nuvem". Servidor remoto exige TLS com certificado conferido. Nunca escreva o endereço nem a senha em log.
- O atalho da área de trabalho roda `desktop/Abrir-Organizalis.ps1`, que sobe o PostgreSQL, o front e o `target/debug/app.exe`. Aberto direto (barra de tarefas) com o front desligado, o `app.exe` chama esse roteiro e se fecha (`abrir_pelo_atalho`, em `lib.rs`). Mudança no Rust só vale depois de `cargo build` com o app fechado, inclusive pela bandeja.
- A senha do banco vem de `api/.env` (chave `password`), lida por `api/config.py`. Host, banco, usuário e porta ainda estão fixos em `api/database.py`.
- Backup: `GET` e `POST /api/backup` na API Rust (`desktop/src-tauri/src/api/backup.rs`), com botão em Configurações > Dados (`LinhaBackup.tsx`). Cada backup é uma pasta `organizalis-AAAA-MM-DD-HHMMSS` em `Documentos\Organizalis-backups`, com `brain_db.dump` (pg_dump, já com as imagens) e `COMO-RESTAURAR.txt`. Não inclui o localStorage (tema, blocos, verso, rascunhos). Os backups até 2026-12-23 trazem também a pasta `envios/`. Para testar, use `ORGANIZALIS_BACKUPS` com outra pasta.
- Opções do app desktop (seção Aplicativo das Configurações, só aparece no Tauri): `SecaoApp.tsx` e `app/src/lib/opcoesApp.ts` no front; `desktop/src-tauri/src/bandeja.rs` e `inicio.rs` no Rust. A bandeja fica salva em `janela.json`, na pasta de ajustes do app, porque o Rust precisa dela antes do front, e não entra no exportar. O início com o Windows é a entrada `Organizalis` em `HKCU\...\Run`, só no app instalado, com `--segundo-plano` (começa escondido se a bandeja estiver ligada); o desinstalador do Tauri já a remove. A janela principal nasce invisível (`visible: false`) e é mostrada no `setup`. Ao voltar da bandeja em outro dia, a página recarrega. Abrir o app de novo traz a janela que já existe, também no desenvolvimento; só uma cópia com `ORGANIZALIS_API_PORTA` definida abre separada.
- Opções da Agenda (`app/src/lib/prefsAgenda.ts`, chave `agenda:preferencias`): visão inicial e começo da semana. Conta com semana na Agenda usa `inicioDaSemana`/`posicaoNaSemana`, não `getDay()` direto.
- Exportar e importar ajustes: `app/src/lib/ajustes.ts` (formato, validação, comparação e Desfazer) e `LinhaAjustes.tsx`, em Configurações > Dados. Ajuste novo guardado com `useSalvo` que deva acompanhar o usuário precisa entrar em `ajustes.ts`. Para gravar várias chaves juntas, use `gravarTextos` (`armazenamento.ts`), que volta tudo se faltar espaço. O plano de levar os ajustes para o banco está em `desktop/PLANO_AJUSTES.md`.
- Há dois PostgreSQL instalados (13 e 18). O que roda na porta 5432 e tem o `brain_db` é o 18.
- Estudos está desligado por `ESTUDOS_ATIVO` em `app/src/lib/areas.ts` (decisão do usuário em 2026-12-21). Com `false`, somem o item do menu, as rotas, o bloco Alemão, os botões da Home que levam a Estudos e o modelo "Estudo". Os blocos já salvos no layout não são apagados. Para religar, troque para `true`.
- Carregamento e erro das páginas: os moldes ficam em `app/src/components/layout/Moldes.tsx`, e a proteção contra página quebrada em `Protecao.tsx` (em volta do `Outlet` no `AppShell` e do app inteiro no `App.tsx`). `useCarregar` devolve `pronto`, que só é `true` depois que os dados chegam. Use `pronto` antes de mostrar "nada aqui" ou valores zerados; com erro, use o molde com `parado`.
- `app/src/pages/Estudos.tsx` e `Alemao.tsx` existem, mas a rota `/estudos/alemao` depende do backend de `estudos.py` e da chave Gemini em `api/.env`.
