use std::time::Duration;

use percent_encoding::{NON_ALPHANUMERIC, percent_decode_str, utf8_percent_encode};
use serde::{Deserialize, Serialize};
use sqlx::{
    Connection,
    postgres::{PgConnectOptions, PgConnection, PgSslMode},
};
use tokio::time::timeout;
use url::Url;

use crate::ferramentas::raiz_de_teste;

const COFRE: &str = "Organizalis";
const ENTRADA: &str = "banco";
const ENTRADA_DA_NUVEM: &str = "banco-nuvem";
const SEM_OS_DADOS: &str = "Conectei, mas esse banco não tem os dados do Organizalis. Para enviá-los, use Levar para a nuvem, em Configurações > Dados, no computador onde eles estão.";
const USUARIO_ERRADO: &str = "Esse endereço é do dono do servidor. Use o que o Organizalis copia em Configurações > Dados, no computador que já está ligado à nuvem. Se não houver outro, redefina a senha do usuário que começa com organizalis no painel do serviço e copie o endereço dele.";
const PORTA_PADRAO: u16 = 5432;
const ESPERA_DO_TESTE: Duration = Duration::from_secs(20);
const ENDERECO_ESTRANHO: &str =
    "Não reconheci esse endereço. Ele começa com postgresql:// e traz usuário, senha e servidor.";

#[derive(Clone, Serialize, Deserialize)]
pub struct Conexao {
    pub servidor: String,
    pub porta: u16,
    pub usuario: String,
    pub senha: String,
    pub banco: String,
}

impl Conexao {
    pub fn deste_computador(senha: String, banco: String) -> Self {
        Self {
            servidor: "localhost".to_string(),
            porta: PORTA_PADRAO,
            usuario: "postgres".to_string(),
            senha,
            banco,
        }
    }

    pub fn do_endereco(texto: &str) -> Result<Self, String> {
        let inicio = texto.find("postgres").ok_or(ENDERECO_ESTRANHO)?;
        let endereco = texto[inicio..]
            .split(|letra: char| letra.is_whitespace() || letra == '\'' || letra == '"')
            .next()
            .unwrap_or_default();
        let url = Url::parse(endereco).map_err(|_| ENDERECO_ESTRANHO)?;
        if !matches!(url.scheme(), "postgres" | "postgresql") {
            return Err(ENDERECO_ESTRANHO.to_string());
        }
        let decifrar = |parte: &str| {
            percent_decode_str(parte)
                .decode_utf8()
                .map(|valor| valor.into_owned())
                .map_err(|_| ENDERECO_ESTRANHO.to_string())
        };
        let servidor = url
            .host_str()
            .unwrap_or_default()
            .trim_matches(['[', ']'])
            .to_lowercase();
        let conexao = Self {
            servidor: endereco_direto(servidor),
            porta: url.port().unwrap_or(PORTA_PADRAO),
            usuario: decifrar(url.username())?,
            senha: decifrar(url.password().unwrap_or_default())?,
            banco: decifrar(url.path().trim_start_matches('/'))?,
        };
        if conexao.servidor.is_empty() || conexao.usuario.is_empty() || conexao.banco.is_empty() {
            return Err(ENDERECO_ESTRANHO.to_string());
        }
        if conexao.senha.is_empty() || conexao.senha.chars().all(|letra| letra == '*') {
            return Err(
                "O endereço veio sem a senha. Copie de novo com a senha à mostra.".to_string(),
            );
        }
        Ok(conexao)
    }

    pub fn local(&self) -> bool {
        matches!(self.servidor.as_str(), "localhost" | "127.0.0.1" | "::1")
    }

    pub fn destino(&self) -> String {
        format!("{} em {}", self.banco, self.servidor)
    }

    /// Endereço para colar no Organizalis de outro computador. Leva a senha.
    pub fn endereco(&self) -> String {
        let cifrar = |parte: &str| utf8_percent_encode(parte, NON_ALPHANUMERIC).to_string();
        format!(
            "postgresql://{}:{}@{}:{}/{}?sslmode=verify-full",
            cifrar(&self.usuario),
            cifrar(&self.senha),
            self.servidor,
            self.porta,
            cifrar(&self.banco),
        )
    }

    pub fn opcoes(&self) -> PgConnectOptions {
        let opcoes = PgConnectOptions::new_without_pgpass()
            .host(&self.servidor)
            .port(self.porta)
            .username(&self.usuario)
            .password(&self.senha)
            .database(&self.banco)
            .application_name("organizalis")
            .ssl_mode(if self.local() {
                PgSslMode::Prefer
            } else {
                PgSslMode::VerifyFull
            });
        match raiz_de_teste() {
            Some(raiz) if !self.local() => opcoes.ssl_root_cert(raiz),
            _ => opcoes,
        }
    }

    pub async fn testar(&self) -> Result<(), String> {
        let conferir = async {
            let mut conexao = PgConnection::connect_with(&self.opcoes()).await?;
            let completo: bool = sqlx::query_scalar(
                "SELECT to_regclass('public.agenda_tarefas') IS NOT NULL \
                 AND to_regclass('public.anotacoes') IS NOT NULL \
                 AND to_regclass('public.fin_lancamentos') IS NOT NULL",
            )
            .fetch_one(&mut conexao)
            .await?;
            // Só o dono das tabelas consegue atualizá-las quando o app muda de versão.
            let dono: Option<bool> = sqlx::query_scalar(
                "SELECT bool_and(pg_has_role(relowner, 'USAGE')) FROM pg_class \
                 WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'",
            )
            .fetch_one(&mut conexao)
            .await?;
            let _ = conexao.close().await;
            Ok((completo, dono == Some(true)))
        };
        match timeout(ESPERA_DO_TESTE, conferir).await {
            Err(_) => Err("O servidor demorou demais para responder. Tente de novo.".to_string()),
            Ok(Err(erro)) => {
                log::warn!("teste de conexão falhou: {erro}");
                Err(self.explicar(&erro))
            }
            Ok(Ok((false, _))) => Err(SEM_OS_DADOS.to_string()),
            Ok(Ok((true, false))) => Err(USUARIO_ERRADO.to_string()),
            Ok(Ok((true, true))) => Ok(()),
        }
    }

    pub fn explicar(&self, erro: &sqlx::Error) -> String {
        let texto = match erro {
            sqlx::Error::Database(banco) => match banco.code().as_deref() {
                Some("28P01" | "28000") => "O usuário ou a senha não conferem.",
                Some("53000") => {
                    "O limite de uso do banco na nuvem acabou. Veja o painel do serviço."
                }
                Some("3D000") => "O servidor respondeu, mas esse banco não existe nele.",
                _ => "O servidor recusou a conexão. Confira o endereço.",
            },
            sqlx::Error::Protocol(_) if self.local() => {
                "O PostgreSQL recusou a entrada. Confira a senha e se o banco existe."
            }
            _ if certificado_recusado(erro) => {
                "Não consegui confirmar a segurança do servidor, então não enviei a senha."
            }
            _ if self.local() => {
                "O PostgreSQL deste computador não respondeu. Veja se ele está ligado."
            }
            _ => "Não consegui chegar ao servidor. Confira a internet e o endereço.",
        };
        texto.to_string()
    }

    pub fn ler_do_cofre() -> Result<Option<Self>, String> {
        Self::ler_da_entrada(ENTRADA)
    }

    /// A última conexão com a nuvem, guardada mesmo depois de trocar para o banco daqui. A
    /// senha dela não aparece em nenhum outro lugar.
    pub fn nuvem_do_cofre() -> Option<Self> {
        Self::ler_da_entrada(ENTRADA_DA_NUVEM).ok().flatten()
    }

    fn ler_da_entrada(nome: &str) -> Result<Option<Self>, String> {
        let falha = |erro: &dyn std::fmt::Display| {
            log::error!("não consegui ler o cofre de credenciais: {erro}");
            "Não consegui ler a conexão guardada no Windows. Informe de novo.".to_string()
        };
        let texto = match entrada(nome).and_then(|entrada| entrada.get_password()) {
            Ok(texto) => texto,
            Err(keyring::Error::NoEntry) => return Ok(None),
            Err(erro) => return Err(falha(&erro)),
        };
        serde_json::from_str(&texto)
            .map(Some)
            .map_err(|_| falha(&"conteúdo em formato desconhecido"))
    }

    pub fn guardar_no_cofre(&self) -> Result<(), String> {
        let falha = |erro: &dyn std::fmt::Display| {
            log::error!("não consegui gravar no cofre de credenciais: {erro}");
            "Conectei, mas não consegui guardar a conexão no Windows. Tente de novo.".to_string()
        };
        let texto = serde_json::to_string(self).map_err(|erro| falha(&erro))?;
        let guardar = |nome| {
            entrada(nome)
                .and_then(|entrada| entrada.set_password(&texto))
                .map_err(|erro| falha(&erro))
        };
        if !self.local() {
            guardar(ENTRADA_DA_NUVEM)?;
        }
        guardar(ENTRADA)
    }
}

fn certificado_recusado(erro: &sqlx::Error) -> bool {
    match erro {
        sqlx::Error::Tls(_) => true,
        // O rustls recusa o certificado com um erro de leitura de dados inválidos.
        sqlx::Error::Io(erro) => erro.kind() == std::io::ErrorKind::InvalidData,
        _ => false,
    }
}

fn entrada(nome: &str) -> keyring::Result<keyring::Entry> {
    keyring::Entry::new(COFRE, &nome_da_entrada(nome))
}

/// As cópias de teste guardam a conexão delas em outra entrada, para não tocar na do usuário.
fn nome_da_entrada(nome: &str) -> String {
    match std::env::var("ORGANIZALIS_COFRE") {
        Ok(teste) if cfg!(debug_assertions) => format!("{teste}-{nome}"),
        _ => nome.to_string(),
    }
}

fn endereco_direto(servidor: String) -> String {
    if servidor.ends_with(".neon.tech") {
        servidor.replacen("-pooler.", ".", 1)
    } else {
        servidor
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_o_endereco_copiado_do_painel() {
        let conexao = Conexao::do_endereco(
            " psql 'postgresql://dono:s%40nha%2F1@ep-abc-pooler.sa-east-1.aws.neon.tech/dados?sslmode=require&channel_binding=require' ",
        )
        .unwrap();
        assert_eq!(conexao.servidor, "ep-abc.sa-east-1.aws.neon.tech");
        assert_eq!(conexao.porta, 5432);
        assert_eq!(conexao.usuario, "dono");
        assert_eq!(conexao.senha, "s@nha/1");
        assert_eq!(conexao.banco, "dados");
        assert!(!conexao.local());
        assert!(!conexao.destino().contains("s@nha"));
        assert!(matches!(
            conexao.opcoes().get_ssl_mode(),
            PgSslMode::VerifyFull
        ));
    }

    #[test]
    fn o_endereco_copiado_volta_igual() {
        let texto =
            "postgresql://organizalis:a%2Fb%40c%3Ad@ep-abc.sa-east-1.aws.neon.tech/neon%20db";
        let ida = Conexao::do_endereco(texto).unwrap();
        let volta = Conexao::do_endereco(&ida.endereco()).unwrap();
        assert_eq!(volta.senha, "a/b@c:d");
        assert_eq!(volta.banco, "neon db");
        assert_eq!(volta.servidor, ida.servidor);
        assert_eq!(volta.usuario, "organizalis");
    }

    #[test]
    fn aceita_servidor_deste_computador() {
        for servidor in ["localhost", "127.0.0.1", "[::1]"] {
            let conexao =
                Conexao::do_endereco(&format!("postgres://eu:senha@{servidor}:5433/teste"))
                    .unwrap();
            assert!(conexao.local(), "{servidor}");
            assert_eq!(conexao.porta, 5433);
        }
    }

    #[test]
    fn um_nome_parecido_nao_vira_local() {
        for servidor in ["localhost.exemplo.com", "127.0.0.1.exemplo.com"] {
            let conexao =
                Conexao::do_endereco(&format!("postgres://eu:senha@{servidor}/teste")).unwrap();
            assert!(!conexao.local(), "{servidor}");
        }
    }

    #[test]
    fn recusa_endereco_incompleto() {
        for texto in [
            "",
            "https://exemplo.com",
            "postgres",
            "postgresql://",
            "postgresql://servidor/banco",
            "postgresql://eu@servidor/banco",
            "postgresql://eu:****@servidor/banco",
            "postgresql://eu:senha@servidor",
            "postgresql://eu:senha@servidor/",
        ] {
            assert!(Conexao::do_endereco(texto).is_err(), "{texto}");
        }
    }
}
