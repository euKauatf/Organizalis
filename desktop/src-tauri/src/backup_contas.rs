use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use nucleo::{comum::ErroApi, conexao::Conexao};
use sqlx::{Connection, FromRow, PgConnection};
use tokio::time::timeout;

use crate::api::backup::{
    EM_ANDAMENTO, abrir_pasta, copiar_banco, falha, fechar_pasta, nome_das_contas,
    pasta_dos_backups,
};

const ARQUIVO_DAS_CONTAS: &str = "contas.dump";
const ARQUIVO_DA_LISTA: &str = "CONTAS.txt";
const ARQUIVO_AJUDA: &str = "COMO-RESTAURAR.txt";
const AJUDA: &str = include_str!("como_restaurar_contas.txt");
const ESPERA_POR_CONEXAO: Duration = Duration::from_secs(20);
/// Sessões e links não valem num servidor restaurado: cada pessoa entra de novo com a senha.
const SO_A_ESTRUTURA: [&str; 3] = [
    "--exclude-table-data=public.sessoes",
    "--exclude-table-data=public.redefinicoes",
    "--exclude-table-data=public.tentativas",
];
const NAO_SO_LE: &str = "Esse usuário pode mudar os dados das contas. O backup usa só o endereço do usuário que lê, feito pelo servidor.";

#[derive(FromRow)]
struct Conta {
    nome: String,
    email: String,
    banco: String,
}

/// Copia o banco das contas e o de cada pessoa. Ou sai tudo, ou não sai nada. Devolve a pasta.
pub async fn fazer(documentos: &Path, leitor: &Conexao) -> Result<PathBuf, ErroApi> {
    let _trava = EM_ANDAMENTO.lock().await;
    conferir_leitor(leitor).await?;
    let parcial = abrir_pasta(&pasta_dos_backups(documentos), &nome_das_contas())?;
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
    let so_le: bool = async {
        let mut conexao = conectar(leitor).await?;
        let so_le = sqlx::query_scalar(
            "SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb) \
                 AND NOT has_table_privilege('public.contas', 'INSERT, UPDATE, DELETE, TRUNCATE') \
             FROM pg_roles WHERE rolname = current_user",
        )
        .fetch_one(&mut conexao)
        .await?;
        conexao.close().await?;
        Ok::<_, sqlx::Error>(so_le)
    }
    .await
    .map_err(|erro| sem_resposta(&erro, leitor))?;
    if !so_le {
        return Err(ErroApi::ruim(NAO_SO_LE));
    }
    Ok(())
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

/// O nome vira arquivo e vem de fora, então só passa o formato que o servidor cria.
fn nome_de_banco(nome: &str) -> bool {
    nome.strip_prefix("conta_").is_some_and(|codigo| {
        codigo.len() == 16
            && codigo
                .bytes()
                .all(|letra| matches!(letra, b'0'..=b'9' | b'a'..=b'f'))
    })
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
    fn so_o_nome_que_o_servidor_cria_vira_arquivo() {
        assert!(nome_de_banco("conta_0123456789abcdef"));
        for nome in [
            "conta_0123456789abcde",
            "conta_0123456789ABCDEF",
            "conta_../../0123456789",
            "postgres",
            "",
        ] {
            assert!(!nome_de_banco(nome), "{nome}");
        }
    }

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

        let recusa = fazer(&raiz, &dono).await.err().unwrap();
        assert_eq!(recusa.mensagem(), NAO_SO_LE);

        let pasta = fazer(&raiz, &leitor).await.ok().unwrap();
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
