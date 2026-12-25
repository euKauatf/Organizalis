use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use nucleo::{comum::ErroApi, conexao::Conexao};
use sqlx::{Connection, FromRow, PgConnection};
use tokio::time::timeout;

use tauri::{AppHandle, Emitter};

use crate::{
    Banco,
    api::backup::{
        ARQUIVO_AJUDA, ARQUIVO_DA_LISTA, ARQUIVO_DAS_CONTAS, SUFIXO_AUTOMATICO, Tipo, abrir_pasta,
        copiar_banco, dias_desde_o_ultimo, esperar_a_vez, falha, fechar_pasta, limpar_automaticos,
        nome_de_banco, pasta_dos_backups, pegar_a_vez,
    },
    cofre, recusar_na_copia_de_teste,
};

const AJUDA: &str = include_str!("como_restaurar_contas.txt");
const ESPERA_POR_CONEXAO: Duration = Duration::from_secs(20);
/// Sessões e links não valem num servidor restaurado: cada pessoa entra de novo com a senha.
const SO_A_ESTRUTURA: [&str; 3] = [
    "--exclude-table-data=public.sessoes",
    "--exclude-table-data=public.redefinicoes",
    "--exclude-table-data=public.tentativas",
];
const NAO_SO_LE: &str = "Esse usuário pode mudar os dados das contas. O backup usa só o endereço do usuário que lê, feito pelo servidor.";

const OUTRO_BANCO: &str = "Esse endereço não é do banco das contas do servidor.";

#[derive(FromRow)]
struct Conta {
    nome: String,
    email: String,
    banco: String,
}

pub fn leitor_guardado() -> Result<Option<Conexao>, String> {
    if recusar_na_copia_de_teste().is_err() {
        return Ok(None);
    }
    cofre::leitor()
}

/// Só guarda depois de entrar com ele e ver que não consegue mudar nada.
#[tauri::command]
pub async fn guardar_leitor(app: AppHandle, endereco: String) -> Result<(), String> {
    recusar_na_copia_de_teste()?;
    let leitor = Conexao::do_endereco(&endereco)?;
    conferir_leitor(&leitor)
        .await
        .map_err(|erro| erro.mensagem())?;
    cofre::guardar_leitor(&leitor)?;
    let _ = app.emit("backup-mudou", ());
    Ok(())
}

/// Os backups já feitos continuam na pasta.
#[tauri::command]
pub fn esquecer_leitor(app: AppHandle) -> Result<(), String> {
    recusar_na_copia_de_teste()?;
    cofre::esquecer_leitor()?;
    let _ = app.emit("backup-mudou", ());
    Ok(())
}

#[tauri::command]
pub async fn fazer_backup_contas(
    app: AppHandle,
    banco: tauri::State<'_, Banco>,
) -> Result<(), String> {
    let leitor = leitor_guardado()?.ok_or("O backup das contas ainda não foi configurado.")?;
    let documentos = banco.api.documentos().to_path_buf();
    // Numa tarefa à parte, fechar a página no meio não deixa o backup pela metade.
    tauri::async_runtime::spawn(async move {
        fazer(&documentos, &leitor)
            .await
            .map_err(|erro| erro.mensagem())
    })
    .await
    .map_err(|erro| {
        log::error!("o backup das contas parou: {erro}");
        "O backup parou no meio. Tente de novo.".to_string()
    })??;
    let _ = app.emit("backup-mudou", ());
    Ok(())
}

/// Copia o banco das contas e o de cada pessoa. Ou sai tudo, ou não sai nada. Devolve a pasta.
async fn fazer(documentos: &Path, leitor: &Conexao) -> Result<PathBuf, ErroApi> {
    let _trava = pegar_a_vez()?;
    gerar(documentos, leitor, "").await
}

/// Faz o backup automático se o último, feito à mão ou não, tem `dias` ou mais. Devolve se fez.
pub async fn fazer_se_passou(
    documentos: &Path,
    leitor: &Conexao,
    dias: i64,
) -> Result<bool, ErroApi> {
    let _trava = esperar_a_vez().await;
    if dias_desde_o_ultimo(documentos, Tipo::Contas)
        .await?
        .is_some_and(|passados| passados < dias)
    {
        return Ok(false);
    }
    gerar(documentos, leitor, SUFIXO_AUTOMATICO).await?;
    limpar_automaticos(pasta_dos_backups(documentos), Tipo::Contas).await;
    Ok(true)
}

async fn gerar(documentos: &Path, leitor: &Conexao, sufixo: &str) -> Result<PathBuf, ErroApi> {
    conferir_leitor(leitor).await?;
    let nome = Tipo::Contas.nome_novo(sufixo);
    let parcial = abrir_pasta(&pasta_dos_backups(documentos), &nome)?;
    let (copiado, lista) = match copiar(&parcial, leitor).await {
        Ok(lista) => (Ok(()), lista),
        Err(erro) => (Err(erro), String::new()),
    };
    let textos = vec![
        (ARQUIVO_DA_LISTA, lista),
        (ARQUIVO_AJUDA, AJUDA.to_string()),
    ];
    fechar_pasta(parcial, copiado, textos).await
}

async fn copiar(pasta: &Path, leitor: &Conexao) -> Result<String, ErroApi> {
    copiar_banco(&pasta.join(ARQUIVO_DAS_CONTAS), leitor, &SO_A_ESTRUTURA).await?;
    // Lida depois da cópia acima: quem entrou no meio tem os dados guardados, nunca o contrário.
    let contas: Vec<Conta> = async {
        let mut conexao = conectar(leitor).await?;
        let contas = sqlx::query_as("SELECT nome, email, banco FROM contas ORDER BY id")
            .fetch_all(&mut conexao)
            .await?;
        conexao.close().await?;
        Ok::<_, sqlx::Error>(contas)
    }
    .await
    .map_err(|erro| sem_resposta(&erro, leitor))?;

    let mut lista = String::new();
    for conta in contas {
        if !nome_de_banco(&conta.banco) {
            return Err(falha(
                &"nome de banco fora do formato na lista de contas",
                "A lista de contas tem um banco com nome estranho, então parei o backup.",
            ));
        }
        let dela = Conexao {
            banco: conta.banco.clone(),
            ..leitor.clone()
        };
        let arquivo = format!("{}.dump", conta.banco);
        copiar_banco(&pasta.join(&arquivo), &dela, &[]).await?;
        lista += &linha(&arquivo, &conta);
    }
    Ok(lista)
}

/// O endereço do dono do banco também serviria para copiar, mas não deve ficar neste computador.
async fn conferir_leitor(leitor: &Conexao) -> Result<(), ErroApi> {
    let so_le: Option<bool> = async {
        let mut conexao = conectar(leitor).await?;
        let so_le = sqlx::query_scalar(
            "SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb) \
                 AND NOT has_table_privilege(to_regclass('public.contas'), 'INSERT, UPDATE, DELETE, TRUNCATE') \
             FROM pg_roles WHERE rolname = current_user",
        )
        .fetch_one(&mut conexao)
        .await?;
        conexao.close().await?;
        Ok::<_, sqlx::Error>(so_le)
    }
    .await
    .map_err(|erro| sem_resposta(&erro, leitor))?;
    match so_le {
        Some(true) => Ok(()),
        Some(false) => Err(ErroApi::ruim(NAO_SO_LE)),
        None => Err(ErroApi::ruim(OUTRO_BANCO)),
    }
}

async fn conectar(conexao: &Conexao) -> Result<PgConnection, sqlx::Error> {
    timeout(
        ESPERA_POR_CONEXAO,
        PgConnection::connect_with(&conexao.opcoes()),
    )
    .await
    .map_err(|_| sqlx::Error::PoolTimedOut)?
}

fn sem_resposta(erro: &sqlx::Error, leitor: &Conexao) -> ErroApi {
    falha(erro, &leitor.explicar(erro))
}

fn linha(arquivo: &str, conta: &Conta) -> String {
    let nome: String = conta.nome.chars().filter(|l| !l.is_control()).collect();
    format!("{arquivo}  {nome} <{}>\r\n", conta.email)
}

#[cfg(test)]
mod testes {
    use std::fs;

    use sqlx::Executor;

    use super::*;
    use crate::nuvem::{Retrato, diferencas, restaurar, retratar};

    #[test]
    fn nome_com_quebra_de_linha_nao_cria_outra_conta_na_lista() {
        let conta = Conta {
            nome: "Ana\r\nconta_x.dump".to_string(),
            email: "ana@exemplo.com".to_string(),
            banco: String::new(),
        };
        assert_eq!(linha("a.dump", &conta).lines().count(), 1);
    }

    fn endereco(nome: &str) -> Conexao {
        let conexao = Conexao::do_endereco(&std::env::var(nome).unwrap()).unwrap();
        assert!(
            conexao.servidor.starts_with("127.0.0."),
            "só com um servidor de teste"
        );
        conexao
    }

    async fn retrato(conexao: &Conexao) -> Retrato {
        let mut ligada = conectar(conexao).await.unwrap();
        retratar(&mut ligada).await.unwrap()
    }

    /// Precisa de um PostgreSQL só de teste, com contas criadas pelo servidor. Endereço do banco
    /// das contas em `ORGANIZALIS_TESTE_DONO`, e o do leitor em `ORGANIZALIS_TESTE_LEITOR`.
    #[tokio::test]
    #[ignore = "precisa de um PostgreSQL de teste"]
    async fn cada_conta_volta_igual() {
        let dono = endereco("ORGANIZALIS_TESTE_DONO");
        let leitor = endereco("ORGANIZALIS_TESTE_LEITOR");
        let raiz = std::env::temp_dir().join(format!("organizalis-{}", uuid::Uuid::new_v4()));

        let recusa = gerar(&raiz, &dono, "").await.err().unwrap();
        assert_eq!(recusa.mensagem(), NAO_SO_LE);
        let outro = Conexao {
            banco: "postgres".to_string(),
            ..leitor.clone()
        };
        let recusa = gerar(&raiz, &outro, "").await.err().unwrap();
        assert_eq!(recusa.mensagem(), OUTRO_BANCO);

        let pasta = gerar(&raiz, &leitor, "").await.ok().unwrap();
        let mut dumps: Vec<_> = fs::read_dir(&pasta)
            .unwrap()
            .map(|item| item.unwrap().path())
            .filter(|arquivo| arquivo.extension().is_some_and(|fim| fim == "dump"))
            .collect();
        dumps.sort();
        assert!(dumps.len() >= 3, "faltam contas de teste");

        let mut servidor = conectar(&dono).await.unwrap();
        for arquivo in &dumps {
            let nome = arquivo.file_stem().unwrap().to_str().unwrap();
            let banco = if nome == "contas" { &dono.banco } else { nome };
            let original = Conexao {
                banco: banco.to_string(),
                ..dono.clone()
            };
            let volta = Conexao {
                banco: format!("volta_{nome}"),
                ..dono.clone()
            };
            let criar = format!("CREATE DATABASE {} TEMPLATE template0", volta.banco);
            servidor.execute(criar.as_str()).await.unwrap();
            restaurar(arquivo, &volta).await.unwrap();
            let (antes, depois) = (retrato(&original).await, retrato(&volta).await);
            let apagar = format!("DROP DATABASE {} WITH (FORCE)", volta.banco);
            servidor.execute(apagar.as_str()).await.unwrap();
            let mudou: Vec<&str> = diferencas(&antes, &depois)
                .into_iter()
                .filter(|item| {
                    nome != "contas"
                        || !["sessoes", "redefinicoes", "tentativas"]
                            .iter()
                            .any(|tabela| *item == format!("tabela public.{tabela}"))
                })
                .collect();
            assert!(antes.len() > 10, "{nome} está vazio");
            assert!(mudou.is_empty(), "{nome}: {mudou:?}");
        }
        // Com `ORGANIZALIS_BACKUPS`, o backup fica lá, para testar o COMO-RESTAURAR.
        let _ = fs::remove_dir_all(&raiz);
    }
}
