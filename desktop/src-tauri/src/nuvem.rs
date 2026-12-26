use std::{collections::BTreeMap, path::Path, time::Duration};

use nucleo::conexao::Conexao;
use serde::Serialize;
use sqlx::{ConnectOptions, Connection, Executor, FromRow, PgConnection};
use tokio::{
    sync::{Mutex, MutexGuard},
    time::{sleep, timeout},
};
use uuid::Uuid;

use crate::{
    api::Api,
    ferramentas::{FalhaDaFerramenta, Ferramentas},
};

const ESPERA_POR_CONEXAO: Duration = Duration::from_secs(20);
const TENTATIVAS: u32 = 5;
const PAUSA: Duration = Duration::from_secs(2);
pub(crate) const NADA_MUDOU: &str = "Seus dados continuam onde estavam e nada mudou no app.";

static EM_ANDAMENTO: Mutex<()> = Mutex::const_new(());

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Passo {
    Destino,
    Backup,
    Envio,
    Conferencia,
    Troca,
}

#[derive(Serialize, FromRow)]
pub struct Contagem {
    compromissos: i64,
    lancamentos: i64,
    anotacoes: i64,
    imagens: i64,
}

#[derive(Serialize)]
pub struct Resumo {
    #[serde(flatten)]
    contagem: Contagem,
    linhas: i64,
    backup: String,
}

/// Tabelas, colunas, regras, contadores e o conteúdo de cada linha, para comparar dois bancos.
pub(crate) type Retrato = BTreeMap<String, String>;

/// Copia os dados deste computador para um banco vazio na internet, confere e troca a conexão.
/// O banco daqui fica guardado, só para leitura.
pub async fn levar(
    api: &Api,
    origem: &Conexao,
    endereco: &str,
    avisar: impl Fn(Passo),
    trocar: impl AsyncFnOnce(&Conexao) -> Result<(), String>,
) -> Result<Resumo, String> {
    let _vez = pegar_a_vez()?;
    if !origem.local() {
        return Err("Seus dados já estão na nuvem.".to_string());
    }
    let dono = Conexao::do_endereco(endereco)?;
    if dono.local() {
        return Err("Esse endereço é deste computador. Use o do serviço na internet.".to_string());
    }

    avisar(Passo::Destino);
    let mut daqui = conectar(origem).await?;
    let mut la = conectar(&dono).await?;
    conferir_servidor(&mut daqui, &mut la).await?;
    let vazio = tabelas(&mut la).await.map_err(sem_resposta)?.is_empty();

    let nomes = tabelas(&mut daqui).await.map_err(sem_resposta)?;
    let mut parado = daqui.begin().await.map_err(sem_resposta)?;
    parar_gravacoes(&mut parado, &nomes).await.map_err(|erro| {
        log::error!("não consegui parar as gravações: {erro}");
        format!("O app ainda está gravando algo. Espere um pouco e tente de novo. {NADA_MUDOU}")
    })?;
    let retrato_daqui = retratar(&mut parado).await.map_err(sem_resposta)?;
    if !vazio {
        // Uma tentativa anterior pode ter enviado tudo e parado antes de trocar a conexão.
        let igual = retratar(&mut la)
            .await
            .is_ok_and(|retrato| retrato == retrato_daqui);
        if !igual {
            return Err(format!(
                "Esse banco já tem outros dados, então não mexi nele. Crie um banco vazio e use o endereço dele. {NADA_MUDOU}"
            ));
        }
    }

    avisar(Passo::Backup);
    let backup = api.fazer_backup(origem).await?;

    avisar(Passo::Envio);
    let nova = criar_usuario(&mut la, &dono).await?;
    let _ = la.close().await;
    let mut la = conectar_com_calma(&nova).await?;
    if vazio {
        restaurar(&backup, &nova).await?;
    }

    avisar(Passo::Conferencia);
    let retrato_de_la = retratar(&mut la).await.map_err(sem_resposta)?;
    if retrato_de_la != retrato_daqui {
        for item in diferencas(&retrato_daqui, &retrato_de_la) {
            log::error!("diferente depois do envio: {item}");
        }
        if vazio && let Err(erro) = la.execute("DROP OWNED BY CURRENT_USER").await {
            log::error!("não consegui limpar o banco novo: {erro}");
        }
        return Err(format!(
            "A cópia na nuvem saiu diferente da daqui, então descartei. {NADA_MUDOU} Tente de novo."
        ));
    }
    let resumo = resumir(&mut la, &backup).await.map_err(sem_resposta)?;
    let _ = la.close().await;

    avisar(Passo::Troca);
    // Se esta transação caiu, as gravações voltaram a entrar aqui e a cópia já está velha.
    so_para_leitura(&mut parado, &origem.banco)
        .await
        .map_err(sem_resposta)?;
    trocar(&nova).await?;
    if let Err(erro) = derrubar_outras(&mut parado).await {
        log::error!("não consegui encerrar as conexões antigas: {erro}");
    }
    if let Err(erro) = parado.commit().await {
        log::error!("não consegui deixar o banco daqui só para leitura: {erro}");
    }
    Ok(resumo)
}

pub(crate) fn pegar_a_vez() -> Result<MutexGuard<'static, ()>, String> {
    EM_ANDAMENTO
        .try_lock()
        .map_err(|_| "Os dados já estão sendo levados. Espere terminar.".to_string())
}

pub(crate) fn sem_resposta(erro: sqlx::Error) -> String {
    log::error!("erro ao levar os dados: {erro}");
    format!("Perdi a conexão no meio do caminho. {NADA_MUDOU} Tente de novo.")
}

pub(crate) async fn conectar(conexao: &Conexao) -> Result<PgConnection, String> {
    // Sem registro de comandos: criar o usuário leva a senha no texto.
    let opcoes = conexao.opcoes().disable_statement_logging();
    match timeout(ESPERA_POR_CONEXAO, PgConnection::connect_with(&opcoes)).await {
        Err(_) => Err("O servidor demorou demais para responder. Tente de novo.".to_string()),
        Ok(Err(erro)) => {
            log::warn!("não consegui conectar para levar os dados: {erro}");
            Err(conexao.explicar(&erro))
        }
        Ok(Ok(ligada)) => Ok(ligada),
    }
}

/// O serviço pode levar alguns segundos para aceitar um usuário recém-criado.
async fn conectar_com_calma(conexao: &Conexao) -> Result<PgConnection, String> {
    let mut tentativa = 1;
    loop {
        match conectar(conexao).await {
            Err(_) if tentativa < TENTATIVAS => {
                tentativa += 1;
                sleep(PAUSA).await;
            }
            Err(erro) => {
                return Err(format!(
                    "O usuário novo ainda não consegue entrar. {erro} {NADA_MUDOU}"
                ));
            }
            pronta => return pronta,
        }
    }
}

pub(crate) async fn conferir_servidor(
    daqui: &mut PgConnection,
    la: &mut PgConnection,
) -> Result<(), String> {
    const VERSAO: &str = "SELECT current_setting('server_version_num')::int / 10000";
    let versao_daqui: i32 = sqlx::query_scalar(VERSAO)
        .fetch_one(daqui)
        .await
        .map_err(sem_resposta)?;
    let (versao, texto_certo, ordena, cria_usuario): (i32, bool, bool, bool) = sqlx::query_as(
        "SELECT current_setting('server_version_num')::int / 10000, \
                current_setting('server_encoding') = 'UTF8', \
                to_regcollation('\"pt-BR-x-icu\"') IS NOT NULL, \
                (SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user) \
                    OR EXISTS (SELECT 1 FROM pg_roles WHERE rolcreaterole \
                               AND pg_has_role(current_user, oid, 'USAGE'))",
    )
    .fetch_one(la)
    .await
    .map_err(sem_resposta)?;
    if versao != versao_daqui {
        return Err(format!(
            "Esse banco usa o PostgreSQL {versao}, e o daqui usa o {versao_daqui}. Crie o projeto com a versão {versao_daqui}."
        ));
    }
    if !texto_certo || !ordena {
        return Err(
            "Esse banco não guarda textos em português do jeito que o Organizalis precisa."
                .to_string(),
        );
    }
    if !cria_usuario {
        return Err(
            "Esse usuário não pode preparar o banco. Copie o endereço do dono do projeto."
                .to_string(),
        );
    }
    Ok(())
}

pub(crate) async fn tabelas(conexao: &mut PgConnection) -> Result<Vec<String>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT format('%I.%I', n.nspname, c.relname) \
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
         WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') \
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass \
                           AND d.objid = c.oid AND d.deptype = 'e') \
         ORDER BY c.relname COLLATE \"C\"",
    )
    .fetch_all(conexao)
    .await
}

pub(crate) async fn parar_gravacoes(
    transacao: &mut PgConnection,
    tabelas: &[String],
) -> Result<(), sqlx::Error> {
    transacao.execute("SET TRANSACTION READ WRITE").await?;
    transacao.execute("SET LOCAL lock_timeout = '15s'").await?;
    // A nuvem derruba transações paradas por 5 minutos, e o envio pode demorar mais.
    transacao
        .execute("SET LOCAL idle_in_transaction_session_timeout = 0")
        .await?;
    if !tabelas.is_empty() {
        let comando = format!("LOCK TABLE {} IN SHARE MODE", tabelas.join(", "));
        transacao.execute(comando.as_str()).await?;
    }
    Ok(())
}

pub(crate) async fn retratar(conexao: &mut PgConnection) -> Result<Retrato, sqlx::Error> {
    let mut retrato = Retrato::new();
    for tabela in tabelas(conexao).await? {
        // Em JSON porque o texto comum da linha ganha aspas conforme o idioma do servidor.
        let conteudo: String = sqlx::query_scalar(&format!(
            "SELECT count(*) || ' linhas ' || md5(COALESCE(string_agg( \
                 md5(row_to_json(linha)::text), '' ORDER BY md5(row_to_json(linha)::text) COLLATE \"C\"), '')) \
             FROM {tabela} linha"
        ))
        .fetch_one(&mut *conexao)
        .await?;
        retrato.insert(format!("tabela {tabela}"), conteudo);
    }
    // O texto de um CHECK muda ao passar pelo backup, então dele só conta existir e valer.
    const ESTRUTURA: &str = "\
        SELECT 'coluna ' || c.relname || '.' || a.attname, \
               format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull || ' ' || a.attidentity::text \
                   || ' ' || COALESCE(pg_get_expr(d.adbin, d.adrelid), '') \
        FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid \
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum \
        WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') \
          AND a.attnum > 0 AND NOT a.attisdropped \
        UNION ALL \
        SELECT 'regra ' || conrelid::regclass::text || '.' || conname, \
               CASE contype WHEN 'c' THEN 'check ' || convalidated ELSE pg_get_constraintdef(oid) END \
        FROM pg_constraint WHERE connamespace = 'public'::regnamespace \
        UNION ALL \
        SELECT 'índice ' || indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' \
        UNION ALL \
        SELECT 'contador ' || sequencename, COALESCE(last_value::text, 'novo') \
        FROM pg_sequences WHERE schemaname = 'public'";
    let estrutura: Vec<(String, String)> =
        sqlx::query_as(ESTRUTURA).fetch_all(&mut *conexao).await?;
    retrato.extend(estrutura);
    Ok(retrato)
}

pub(crate) fn diferencas<'a>(um: &'a Retrato, outro: &'a Retrato) -> Vec<&'a str> {
    let mut nomes: Vec<&str> = um
        .keys()
        .chain(outro.keys())
        .filter(|nome| um.get(*nome) != outro.get(*nome))
        .map(String::as_str)
        .collect();
    nomes.sort_unstable();
    nomes.dedup();
    nomes
}

/// Usuário só do app: é dono das tabelas, para poder atualizá-las, mas não manda no servidor.
/// Cada banco tem o seu, para um envio novo não trocar a senha de outro banco já em uso.
async fn criar_usuario(la: &mut PgConnection, dono: &Conexao) -> Result<Conexao, String> {
    let usuario: String = sqlx::query_scalar(
        "SELECT 'organizalis_' || oid FROM pg_database WHERE datname = current_database()",
    )
    .fetch_one(&mut *la)
    .await
    .map_err(sem_resposta)?;
    let nova = Conexao {
        usuario,
        senha: format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple()),
        ..dono.clone()
    };
    let criar = async {
        let existe: bool =
            sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)")
                .bind(&nova.usuario)
                .fetch_one(&mut *la)
                .await?;
        let acao = if existe { "ALTER" } else { "CREATE" };
        la.execute(
            format!(
                "{acao} ROLE {} LOGIN PASSWORD '{}'",
                nova.usuario, nova.senha
            )
            .as_str(),
        )
        .await?;
        la.execute(format!("GRANT USAGE, CREATE ON SCHEMA public TO {}", nova.usuario).as_str())
            .await?;
        Ok::<_, sqlx::Error>(())
    };
    criar.await.map_err(|erro| {
        log::error!("não consegui criar o usuário do app: {erro}");
        format!("O servidor não deixou criar o usuário do Organizalis. {NADA_MUDOU}")
    })?;
    Ok(nova)
}

pub(crate) async fn restaurar(backup: &Path, nova: &Conexao) -> Result<(), String> {
    let ferramentas = Ferramentas::achar();
    let mut enviar = ferramentas.comando("pg_restore");
    enviar
        .args(["--single-transaction", "--exit-on-error"])
        .args(["--no-owner", "--no-privileges", "--no-comments"])
        .args(["--dbname", &nova.banco])
        .arg(backup);
    ferramentas
        .rodar_no_banco(enviar, nova)
        .await
        .map(|_| ())
        .map_err(|erro| {
            log::error!("o envio falhou: {erro}");
            let motivo = match erro {
                FalhaDaFerramenta::Demorou => "O envio demorou demais e foi cancelado.",
                _ => "Não consegui enviar os dados.",
            };
            format!("{motivo} {NADA_MUDOU} Tente de novo.")
        })
}

pub(crate) async fn contar(conexao: &mut PgConnection) -> Result<Contagem, sqlx::Error> {
    sqlx::query_as(
        "SELECT (SELECT count(*) FROM agenda_tarefas) AS compromissos, \
                (SELECT count(*) FROM fin_lancamentos) AS lancamentos, \
                (SELECT count(*) FROM anotacoes) AS anotacoes, \
                (SELECT count(*) FROM anotacoes_imagens) \
                    + (SELECT count(*) FROM imagens_home) AS imagens",
    )
    .fetch_one(conexao)
    .await
}

pub(crate) async fn resumir(la: &mut PgConnection, backup: &Path) -> Result<Resumo, sqlx::Error> {
    let contagem = contar(la).await?;
    let mut linhas = 0;
    for tabela in tabelas(la).await? {
        linhas += sqlx::query_scalar::<_, i64>(&format!("SELECT count(*) FROM {tabela}"))
            .fetch_one(&mut *la)
            .await?;
    }
    let pasta = backup.parent().unwrap_or(backup);
    Ok(Resumo {
        contagem,
        linhas,
        backup: pasta.display().to_string(),
    })
}

async fn so_para_leitura(transacao: &mut PgConnection, banco: &str) -> Result<(), sqlx::Error> {
    let nome: String = sqlx::query_scalar("SELECT quote_ident($1)")
        .bind(banco)
        .fetch_one(&mut *transacao)
        .await?;
    transacao
        .execute(format!("ALTER DATABASE {nome} SET default_transaction_read_only = on").as_str())
        .await?;
    Ok(())
}

/// Encerra as conexões do app que ainda iam gravar no banco daqui.
pub(crate) async fn derrubar_outras(transacao: &mut PgConnection) -> Result<(), sqlx::Error> {
    transacao
        .execute(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity \
             WHERE datname = current_database() AND application_name = 'organizalis' \
               AND pid <> pg_backend_pid()",
        )
        .await?;
    Ok(())
}
