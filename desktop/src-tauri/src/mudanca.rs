//! Leva os dados do banco ligado a este app para a conta em que ele já entrou.
//!
//! A cópia vai para um banco novo no servidor das contas. A conta só passa a usá-lo depois de
//! tudo comparado, e o banco que ela usava antes fica lá, sem mudança, para dar para voltar.

use nucleo::{comum::codigo_do_banco, conexao::Conexao, leitor};
use serde::Serialize;
use sqlx::{Connection, Executor, FromRow, PgConnection};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::{
    Banco,
    api::Api,
    nuvem::{
        Contagem, NADA_MUDOU, Passo, Resumo, conectar, conferir_servidor, contar, derrubar_outras,
        diferencas, parar_gravacoes, pegar_a_vez, restaurar, resumir, retratar, sem_resposta,
        tabelas,
    },
    sessao_guardada,
};

/// A cota de cada conta no servidor (`ORGANIZALIS_COTA_MB`).
const COTA_MB: i64 = 150;
const SEM_SESSAO: &str = "Entre primeiro na sua conta, em Usar com login, e volte aqui.";
const OUTRO_BANCO: &str = "Esse endereço não é do banco das contas do servidor.";
const NAO_E_O_DONO: &str =
    "Esse usuário não pode preparar o banco da conta. Copie o endereço do dono do projeto.";
const JA_PAROU: &str = "Este banco já está só para consulta: os dados foram levados antes.";
const INCERTO: &str = "Perdi a conexão bem na hora da troca e não sei se ela terminou. Entre na sua conta e veja se os dados estão lá antes de mudar qualquer coisa.";

#[derive(FromRow)]
struct Conta {
    id: i32,
    nome: String,
    email: String,
    banco: String,
}

#[derive(Serialize)]
pub struct Encontro {
    conta_id: i32,
    nome: String,
    email: String,
    daqui: Contagem,
    la: Contagem,
}

#[derive(Serialize)]
pub struct Mudanca {
    #[serde(flatten)]
    resumo: Resumo,
    conta_id: i32,
    origem_parada: bool,
}

/// Mostra de quem é a conta e o que há nos dois lados, sem mudar nada.
#[tauri::command]
pub async fn conferir_conta(
    banco: tauri::State<'_, Banco>,
    endereco: String,
) -> Result<Encontro, String> {
    let (origem, sessao) = de_onde(&banco)?;
    let dono = Conexao::do_endereco(&endereco)?;
    conferir(&origem, &dono, &sessao).await
}

#[tauri::command]
pub async fn levar_para_conta(
    app: AppHandle,
    banco: tauri::State<'_, Banco>,
    endereco: String,
    conta_id: i32,
) -> Result<Mudanca, String> {
    let (origem, sessao) = de_onde(&banco)?;
    let dono = Conexao::do_endereco(&endereco)?;
    let avisar = |passo| {
        let _ = app.emit("levar-para-conta", passo);
    };
    levar(&banco.api, &origem, &dono, &sessao, conta_id, avisar).await
}

fn de_onde(banco: &Banco) -> Result<(Conexao, String), String> {
    let sessao = sessao_guardada()?.ok_or(SEM_SESSAO)?;
    let origem = banco
        .ligacao()
        .conexao
        .clone()
        .ok_or("O Organizalis ainda não está ligado a um banco de dados.")?;
    Ok((origem, sessao))
}

async fn conferir(origem: &Conexao, dono: &Conexao, sessao: &str) -> Result<Encontro, String> {
    let mut contas = conectar(dono).await?;
    let conta = achar_conta(&mut contas, sessao).await?;
    let mut daqui = conectar(origem).await?;
    let mut la = conectar(&no_banco(dono, &conta.banco)).await?;
    conferir_lados(&mut daqui, &mut la).await?;
    Ok(Encontro {
        conta_id: conta.id,
        nome: conta.nome,
        email: conta.email,
        daqui: contar(&mut daqui).await.map_err(sem_resposta)?,
        la: contar(&mut la).await.map_err(sem_resposta)?,
    })
}

async fn levar(
    api: &Api,
    origem: &Conexao,
    dono: &Conexao,
    sessao: &str,
    conta_id: i32,
    avisar: impl Fn(Passo),
) -> Result<Mudanca, String> {
    let _vez = pegar_a_vez()?;

    avisar(Passo::Destino);
    let mut contas = conectar(dono).await?;
    let conta = achar_conta(&mut contas, sessao).await?;
    if conta.id != conta_id {
        return Err(format!(
            "A conta mudou desde a conferência. {NADA_MUDOU} Confira de novo."
        ));
    }
    let mut daqui = conectar(origem).await?;
    let mut la = conectar(&no_banco(dono, &conta.banco)).await?;
    conferir_lados(&mut daqui, &mut la).await?;
    let _ = la.close().await;

    let nomes = tabelas(&mut daqui).await.map_err(sem_resposta)?;
    let mut parado = daqui.begin().await.map_err(sem_resposta)?;
    parar_gravacoes(&mut parado, &nomes).await.map_err(|erro| {
        log::error!("não consegui parar as gravações: {erro}");
        format!("O app ainda está gravando algo. Espere um pouco e tente de novo. {NADA_MUDOU}")
    })?;

    avisar(Passo::Backup);
    let backup = api.fazer_backup(origem).await?;

    avisar(Passo::Envio);
    let novo = no_banco(
        dono,
        &format!("conta_{}", &Uuid::new_v4().simple().to_string()[..16]),
    );
    let pronto = async {
        criar_banco(&mut contas, &novo.banco)
            .await
            .map_err(sem_resposta)?;
        restaurar(&backup, &novo).await?;
        avisar(Passo::Conferencia);
        let resumo = comparar(&mut parado, &novo, &backup).await?;
        // Se esta transação caiu, as gravações voltaram a entrar aqui e a cópia já está velha.
        so_para_consulta(&mut parado).await.map_err(sem_resposta)?;
        Ok::<_, String>(resumo)
    }
    .await;
    let _ = contas.close().await;
    let resumo = match pronto {
        Ok(resumo) => resumo,
        Err(erro) => {
            descartar(dono, &novo.banco).await;
            return Err(erro);
        }
    };

    avisar(Passo::Troca);
    let conta_id = trocar(dono, &conta, &novo.banco).await?;
    log::warn!(
        "a conta {} passou a usar {}; antes usava {}",
        conta_id,
        novo.banco,
        conta.banco
    );
    if let Err(erro) = derrubar_outras(&mut parado).await {
        log::error!("não consegui encerrar as conexões antigas: {erro}");
    }
    let origem_parada = match parado.commit().await {
        Ok(()) => true,
        Err(erro) => {
            log::error!("não consegui deixar o banco antigo só para consulta: {erro}");
            parar_de_novo(origem).await
        }
    };
    Ok(Mudanca {
        resumo,
        conta_id,
        origem_parada,
    })
}

fn no_banco(servidor: &Conexao, banco: &str) -> Conexao {
    Conexao {
        banco: banco.to_string(),
        ..servidor.clone()
    }
}

/// A sessão guardada diz qual é a conta e prova que ela é desse servidor.
async fn achar_conta(contas: &mut PgConnection, sessao: &str) -> Result<Conta, String> {
    let pode: Option<bool> = sqlx::query_scalar(
        "SELECT CASE WHEN to_regclass('public.contas') IS NOT NULL \
                 AND to_regclass('public.sessoes') IS NOT NULL \
             THEN (rolsuper OR rolcreatedb) AND has_table_privilege('public.contas', 'UPDATE') END \
         FROM pg_roles WHERE rolname = current_user",
    )
    .fetch_one(&mut *contas)
    .await
    .map_err(sem_resposta)?;
    match pode {
        Some(true) => {}
        Some(false) => return Err(NAO_E_O_DONO.to_string()),
        None => return Err(OUTRO_BANCO.to_string()),
    }
    sqlx::query_as(
        "SELECT c.id, c.nome, c.email, c.banco FROM sessoes s JOIN contas c ON c.id = s.conta_id \
         WHERE s.token = sha256(convert_to($1, 'UTF8'))",
    )
    .bind(sessao)
    .fetch_optional(contas)
    .await
    .map_err(sem_resposta)?
    .ok_or_else(|| {
        "A sua conta não está nesse servidor, ou a sua sessão acabou. Entre de novo em Usar com login."
            .to_string()
    })
}

async fn conferir_lados(daqui: &mut PgConnection, la: &mut PgConnection) -> Result<(), String> {
    let parado: bool =
        sqlx::query_scalar("SELECT current_setting('default_transaction_read_only')::bool")
            .fetch_one(&mut *daqui)
            .await
            .map_err(sem_resposta)?;
    if parado {
        return Err(JA_PAROU.to_string());
    }
    conferir_servidor(daqui, la).await?;
    // Com uma migração que o servidor não conhece, a conta deixaria de abrir.
    let (minhas, dela) = (migracoes(daqui).await?, migracoes(la).await?);
    if minhas.iter().any(|numero| !dela.contains(numero)) {
        return Err(
            "A sua conta está numa versão mais antiga que a deste app. Abra a conta no site uma vez e tente de novo. Se continuar assim, falta publicar o servidor."
                .to_string(),
        );
    }
    Ok(())
}

async fn migracoes(conexao: &mut PgConnection) -> Result<Vec<i32>, String> {
    let lidas = sqlx::query_scalar("SELECT numero FROM migracoes")
        .fetch_all(conexao)
        .await;
    match lidas {
        Err(erro) if codigo_do_banco(&erro).as_deref() == Some("42P01") => Ok(Vec::new()),
        lidas => lidas.map_err(sem_resposta),
    }
}

async fn criar_banco(contas: &mut PgConnection, banco: &str) -> Result<(), sqlx::Error> {
    contas
        .execute(format!("CREATE DATABASE {banco} TEMPLATE template0 ENCODING 'UTF8'").as_str())
        .await?;
    contas
        .execute(format!("REVOKE ALL ON DATABASE {banco} FROM PUBLIC").as_str())
        .await?;
    Ok(())
}

async fn comparar(
    parado: &mut PgConnection,
    novo: &Conexao,
    backup: &std::path::Path,
) -> Result<Resumo, String> {
    let mut la = conectar(novo).await?;
    let retrato_daqui = retratar(parado).await.map_err(sem_resposta)?;
    let retrato_de_la = retratar(&mut la).await.map_err(sem_resposta)?;
    if retrato_de_la != retrato_daqui {
        for item in diferencas(&retrato_daqui, &retrato_de_la) {
            log::error!("diferente depois do envio: {item}");
        }
        return Err(format!(
            "A cópia saiu diferente da original, então descartei. {NADA_MUDOU} Tente de novo."
        ));
    }
    let tamanho: i64 =
        sqlx::query_scalar("SELECT pg_database_size(current_database()) / (1024 * 1024)")
            .fetch_one(&mut la)
            .await
            .map_err(sem_resposta)?;
    if tamanho >= COTA_MB {
        return Err(format!(
            "Seus dados ocupam {tamanho} MB, e cada conta tem {COTA_MB} MB. Apague imagens que não usa e tente de novo. {NADA_MUDOU}"
        ));
    }
    leitor::liberar_se_existe(&mut la)
        .await
        .map_err(|erro| format!("{} {NADA_MUDOU}", erro.mensagem()))?;
    let resumo = resumir(&mut la, backup).await.map_err(sem_resposta)?;
    let _ = la.close().await;
    Ok(resumo)
}

/// Vale para este usuário neste banco, em todos os computadores. O dono do projeto não muda.
async fn so_para_consulta(conexao: &mut PgConnection) -> Result<(), sqlx::Error> {
    let comando: String = sqlx::query_scalar(
        "SELECT format('ALTER ROLE CURRENT_USER IN DATABASE %I SET default_transaction_read_only = on', \
             current_database())",
    )
    .fetch_one(&mut *conexao)
    .await?;
    conexao.execute(comando.as_str()).await?;
    Ok(())
}

async fn parar_de_novo(origem: &Conexao) -> bool {
    let Ok(mut conexao) = conectar(origem).await else {
        return false;
    };
    let parou = so_para_consulta(&mut conexao).await;
    if let Err(erro) = &parou {
        log::error!("o banco antigo continua aceitando gravações: {erro}");
        return false;
    }
    if let Err(erro) = derrubar_outras(&mut conexao).await {
        log::error!("não consegui encerrar as conexões antigas: {erro}");
    }
    true
}

async fn trocar(dono: &Conexao, conta: &Conta, novo: &str) -> Result<i32, String> {
    let erro = match conectar(dono).await {
        Ok(mut contas) => match apontar(&mut contas, conta, novo).await {
            Ok(id) => return Ok(id),
            Err(erro) => sem_resposta(erro),
        },
        Err(erro) => format!("{erro} {NADA_MUDOU}"),
    };
    // A resposta pode ter se perdido depois de a troca valer.
    let quem_usa = async {
        let mut contas = conectar(dono).await.ok()?;
        sqlx::query_scalar::<_, i32>("SELECT id FROM contas WHERE banco = $1")
            .bind(novo)
            .fetch_optional(&mut contas)
            .await
            .ok()
    };
    match quem_usa.await {
        Some(Some(id)) => Ok(id),
        Some(None) => {
            descartar(dono, novo).await;
            Err(erro)
        }
        None => Err(INCERTO.to_string()),
    }
}

/// Com outro número, tudo o que os aparelhos guardaram da conta antiga deixa de valer: uma página
/// aberta com os dados de antes não consegue gravar nos de agora.
async fn apontar(contas: &mut PgConnection, conta: &Conta, novo: &str) -> Result<i32, sqlx::Error> {
    let mut transacao = contas.begin().await?;
    sqlx::query("SELECT 1 FROM contas WHERE id = $1 AND banco = $2 FOR UPDATE")
        .bind(conta.id)
        .bind(&conta.banco)
        .fetch_one(&mut *transacao)
        .await?;
    for tabela in ["sessoes", "redefinicoes"] {
        sqlx::query(&format!("DELETE FROM {tabela} WHERE conta_id = $1"))
            .bind(conta.id)
            .execute(&mut *transacao)
            .await?;
    }
    let id = sqlx::query_scalar(
        "UPDATE contas SET id = nextval(pg_get_serial_sequence('contas', 'id')), banco = $1 \
         WHERE id = $2 RETURNING id",
    )
    .bind(novo)
    .bind(conta.id)
    .fetch_one(&mut *transacao)
    .await?;
    transacao.commit().await?;
    Ok(id)
}

/// Só apaga o banco se nenhuma conta o usa.
async fn descartar(dono: &Conexao, banco: &str) {
    let apagar = async {
        let mut contas = conectar(dono).await?;
        let em_uso: bool =
            sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM contas WHERE banco = $1)")
                .bind(banco)
                .fetch_one(&mut contas)
                .await
                .map_err(|erro| erro.to_string())?;
        if !em_uso {
            contas
                .execute(format!("DROP DATABASE IF EXISTS {banco} WITH (FORCE)").as_str())
                .await
                .map_err(|erro| erro.to_string())?;
        }
        Ok::<_, String>(())
    };
    if let Err(erro) = apagar.await {
        log::error!("não consegui apagar a cópia {banco}: {erro}");
    }
}

#[cfg(test)]
mod testes {
    use nucleo::{criar_pool, estrutura::criar_conta};

    use super::*;
    use crate::nuvem::Retrato;

    const CONTAS: &str = include_str!("../../../servidor/migracoes/001_contas.sql");
    const SESSAO: &str = "sessao-de-teste";
    const ANTIGO: &str = "conta_00000000000000aa";

    async fn executar(conexao: &Conexao, sql: &str) {
        let mut ligada = conectar(conexao).await.unwrap();
        ligada.execute(sql).await.unwrap();
    }

    async fn valor(conexao: &Conexao, sql: &str) -> i64 {
        let mut ligada = conectar(conexao).await.unwrap();
        sqlx::query_scalar(sql)
            .fetch_one(&mut ligada)
            .await
            .unwrap()
    }

    async fn retrato(conexao: &Conexao) -> Retrato {
        retratar(&mut conectar(conexao).await.unwrap())
            .await
            .unwrap()
    }

    async fn preparar(conexao: &Conexao, texto: &str) {
        let pool = criar_pool(conexao, 1);
        criar_conta(&pool).await.ok().unwrap();
        pool.close().await;
        let nota = format!(
            "INSERT INTO anotacoes (titulo, conteudo, tipo) \
             SELECT 'Nota ' || n, '{texto} ação ' || n, 'arquivo' FROM generate_series(1, 30) n"
        );
        executar(conexao, &nota).await;
    }

    /// Precisa de um PostgreSQL só de teste. O endereço em `ORGANIZALIS_TESTE_DONO` é de um
    /// usuário que cria bancos e usuários, sem ser o administrador, como na nuvem.
    #[tokio::test]
    #[ignore = "precisa de um PostgreSQL de teste"]
    async fn a_conta_recebe_tudo_e_o_resto_continua() {
        let servidor =
            Conexao::do_endereco(&std::env::var("ORGANIZALIS_TESTE_DONO").unwrap()).unwrap();
        assert!(
            servidor.servidor.starts_with("127.0.0.") && servidor.porta != 5432,
            "só com um servidor de teste"
        );
        let dono = no_banco(&servidor, "mudanca_contas");
        let antiga = no_banco(&servidor, ANTIGO);
        let origem = Conexao {
            usuario: "organizalis_teste".to_string(),
            senha: "so-de-teste".to_string(),
            ..no_banco(&servidor, "mudanca_origem")
        };
        for banco in [&dono, &antiga, &origem] {
            executar(&servidor, &format!("CREATE DATABASE {}", banco.banco)).await;
        }
        executar(
            &servidor,
            "CREATE ROLE organizalis_teste LOGIN PASSWORD 'so-de-teste'",
        )
        .await;
        executar(
            &no_banco(&servidor, &origem.banco),
            "GRANT USAGE, CREATE ON SCHEMA public TO organizalis_teste",
        )
        .await;
        executar(&dono, CONTAS).await;
        executar(
            &dono,
            &format!(
                "INSERT INTO contas (email, nome, senha, banco, dono) VALUES \
                     ('ana@exemplo.com', 'Ana', 'x', '{ANTIGO}', true), \
                     ('leo@exemplo.com', 'Leo', 'x', 'conta_00000000000000bb', false); \
                 INSERT INTO sessoes (token, conta_id, aparelho) VALUES \
                     (sha256('{SESSAO}'), 1, 'a'), (sha256('celular'), 1, 'b'), (sha256('leo'), 2, 'c')"
            ),
        )
        .await;
        preparar(&origem, "de verdade").await;
        preparar(&antiga, "de teste").await;
        let (era_origem, era_antiga) = (retrato(&origem).await, retrato(&antiga).await);

        let raiz = std::env::temp_dir().join(format!("organizalis-{}", Uuid::new_v4()));
        let api = Api::nova(raiz.clone());
        let tentar = async |dono: &Conexao, sessao: &str, conta_id: i32| {
            levar(&api, &origem, dono, sessao, conta_id, |_| {}).await
        };
        let bancos = "SELECT count(*) FROM pg_database WHERE datname LIKE 'conta\\_%'";

        // Recusas: nada muda em lugar nenhum.
        let recusa = tentar(&servidor, SESSAO, 1).await.err().unwrap();
        assert_eq!(recusa, OUTRO_BANCO);
        assert!(tentar(&dono, "outra", 1).await.is_err());
        assert!(tentar(&dono, SESSAO, 2).await.is_err());
        executar(
            &origem,
            "INSERT INTO migracoes (numero, arquivo) VALUES (9999, 'x')",
        )
        .await;
        let recusa = tentar(&dono, SESSAO, 1).await.err().unwrap();
        assert!(recusa.contains("versão mais antiga"), "{recusa}");
        executar(&origem, "DELETE FROM migracoes WHERE numero = 9999").await;

        // A conta mudou de banco no meio: a cópia é descartada.
        let copia = no_banco(&servidor, "conta_00000000000000cc");
        executar(&servidor, &format!("CREATE DATABASE {}", copia.banco)).await;
        let outra = Conta {
            id: 1,
            nome: String::new(),
            email: String::new(),
            banco: "conta_00000000000000dd".to_string(),
        };
        assert!(trocar(&dono, &outra, &copia.banco).await.is_err());
        assert_eq!(valor(&servidor, bancos).await, 1);
        assert_eq!(
            valor(&dono, "SELECT count(*) FROM sessoes").await,
            3,
            "ninguém saiu da conta"
        );
        assert!(retrato(&origem).await == era_origem);

        let encontro = conferir(&origem, &dono, SESSAO).await.unwrap();
        assert_eq!(
            (encontro.conta_id, encontro.email.as_str()),
            (1, "ana@exemplo.com")
        );

        let mudanca = tentar(&dono, SESSAO, 1).await.unwrap();
        assert!(mudanca.origem_parada);
        assert_eq!(mudanca.conta_id, 3);
        let nome: String = sqlx::query_scalar("SELECT banco FROM contas WHERE id = 3")
            .fetch_one(&mut conectar(&dono).await.unwrap())
            .await
            .unwrap();
        let nova = no_banco(&servidor, &nome);
        assert!(crate::api::backup::nome_de_banco(&nome));
        assert!(retrato(&nova).await == era_origem, "a cópia é igual");
        assert!(retrato(&antiga).await == era_antiga, "o banco antigo ficou");
        assert_eq!(valor(&dono, "SELECT count(*) FROM sessoes").await, 1);
        assert_eq!(
            valor(
                &dono,
                "SELECT count(*) FROM contas WHERE id = 2 AND nome = 'Leo'"
            )
            .await,
            1
        );

        // O banco de origem só lê, e uma segunda vez é recusada.
        let gravar = "UPDATE anotacoes SET titulo = 'x'";
        let mut ligada = conectar(&origem).await.unwrap();
        let erro = ligada.execute(gravar).await.err().unwrap();
        assert_eq!(codigo_do_banco(&erro).as_deref(), Some("25006"));
        executar(
            &dono,
            "INSERT INTO sessoes (token, conta_id, aparelho) VALUES (sha256('de novo'), 3, 'a')",
        )
        .await;
        assert_eq!(tentar(&dono, "de novo", 3).await.err().unwrap(), JA_PAROU);
        executar(&nova, gravar).await;

        // O caminho de volta que está no plano, com o dono de cada projeto.
        executar(
            &no_banco(&servidor, &origem.banco),
            "ALTER ROLE organizalis_teste IN DATABASE mudanca_origem RESET default_transaction_read_only",
        )
        .await;
        executar(&origem, gravar).await;
        executar(
            &dono,
            &format!(
                "BEGIN; \
                 DELETE FROM sessoes WHERE conta_id = 3; \
                 DELETE FROM redefinicoes WHERE conta_id = 3; \
                 UPDATE contas SET id = nextval(pg_get_serial_sequence('contas', 'id')), \
                     banco = '{ANTIGO}' WHERE id = 3; \
                 COMMIT;"
            ),
        )
        .await;
        let voltou = format!("SELECT count(*) FROM contas WHERE id = 4 AND banco = '{ANTIGO}'");
        assert_eq!(valor(&dono, &voltou).await, 1);

        drop(ligada);
        for banco in [&dono, &antiga, &origem, &nova] {
            executar(
                &servidor,
                &format!("DROP DATABASE {} WITH (FORCE)", banco.banco),
            )
            .await;
        }
        executar(&servidor, "DROP ROLE organizalis_teste").await;
        let _ = std::fs::remove_dir_all(&raiz);
    }
}
