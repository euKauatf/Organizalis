use std::{
    fs, io,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

use tokio::{process::Command, time::timeout};
use uuid::Uuid;

use crate::conexao::Conexao;

// Lista de certificados da Mozilla (pacote certifi). As ferramentas do PostgreSQL não
// conseguem usar a do Windows.
const RAIZES: &[u8] = include_bytes!("../certificados/raizes.pem");
const LIMITE: Duration = Duration::from_secs(300);
#[cfg(windows)]
const SEM_JANELA: u32 = 0x0800_0000;

pub enum FalhaDaFerramenta {
    NaoEncontrada(io::Error),
    Demorou,
    Recusou(String),
}

impl std::fmt::Display for FalhaDaFerramenta {
    fn fmt(&self, saida: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NaoEncontrada(erro) => write!(saida, "{erro}"),
            Self::Demorou => write!(saida, "passou do tempo limite"),
            Self::Recusou(texto) => write!(saida, "{texto}"),
        }
    }
}

/// Programas do PostgreSQL mais novo instalado: o pg_dump não lê um servidor mais novo que ele.
pub struct Ferramentas {
    pasta: Option<PathBuf>,
}

impl Ferramentas {
    pub fn achar() -> Self {
        Self {
            pasta: pasta_mais_nova(),
        }
    }

    pub fn comando(&self, nome: &str) -> Command {
        let programa = match &self.pasta {
            Some(pasta) => pasta.join(format!("{nome}{}", std::env::consts::EXE_SUFFIX)),
            None => PathBuf::from(nome),
        };
        let mut comando = Command::new(programa);
        comando.stdin(Stdio::null()).kill_on_drop(true);
        #[cfg(windows)]
        comando.creation_flags(SEM_JANELA);
        comando
    }

    /// Roda o programa ligado ao banco. A senha vai pelo ambiente, para não aparecer na
    /// lista de processos.
    pub async fn rodar_no_banco(
        &self,
        mut comando: Command,
        conexao: &Conexao,
    ) -> Result<String, FalhaDaFerramenta> {
        comando
            .arg("--no-password")
            .args(["--host", &conexao.servidor])
            .args(["--port", &conexao.porta.to_string()])
            .args(["--username", &conexao.usuario])
            .env("PGPASSWORD", &conexao.senha)
            .env("PGCONNECT_TIMEOUT", "20");
        if conexao.local() {
            return rodar(comando).await;
        }
        let raizes = Raizes::gravar().map_err(FalhaDaFerramenta::NaoEncontrada)?;
        comando
            .env("PGSSLMODE", "verify-full")
            .env("PGSSLROOTCERT", &raizes.0);
        rodar(comando).await
    }
}

pub async fn rodar(mut comando: Command) -> Result<String, FalhaDaFerramenta> {
    let saida = timeout(LIMITE, comando.output())
        .await
        .map_err(|_| FalhaDaFerramenta::Demorou)?
        .map_err(FalhaDaFerramenta::NaoEncontrada)?;
    if !saida.status.success() {
        return Err(FalhaDaFerramenta::Recusou(
            String::from_utf8_lossy(&saida.stderr).into_owned(),
        ));
    }
    Ok(String::from_utf8_lossy(&saida.stdout).into_owned())
}

struct Raizes(PathBuf);

impl Raizes {
    fn gravar() -> io::Result<Self> {
        let caminho = std::env::temp_dir().join(format!("organizalis-{}.pem", Uuid::new_v4()));
        let raizes = Self(caminho);
        let mut conteudo = RAIZES.to_vec();
        if let Some(extra) = raiz_de_teste() {
            conteudo.extend(fs::read(extra)?);
        }
        fs::write(&raizes.0, conteudo)?;
        Ok(raizes)
    }
}

impl Drop for Raizes {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// Certificado extra aceito só no desenvolvimento, para testar com um servidor próprio.
pub fn raiz_de_teste() -> Option<PathBuf> {
    if cfg!(debug_assertions) {
        std::env::var_os("ORGANIZALIS_RAIZ").map(PathBuf::from)
    } else {
        None
    }
}

fn pasta_mais_nova() -> Option<PathBuf> {
    let raiz = PathBuf::from(std::env::var_os("ProgramFiles")?).join("PostgreSQL");
    fs::read_dir(raiz)
        .ok()?
        .flatten()
        .filter_map(|item| {
            let versao: u32 = item.file_name().to_str()?.parse().ok()?;
            let bin = item.path().join("bin");
            completa(&bin).then_some((versao, bin))
        })
        .max_by_key(|(versao, _)| *versao)
        .map(|(_, bin)| bin)
}

fn completa(bin: &Path) -> bool {
    ["pg_dump.exe", "pg_restore.exe"]
        .iter()
        .all(|programa| bin.join(programa).is_file())
}
