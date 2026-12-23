use std::{collections::BTreeSet, sync::LazyLock, time::Duration};

use argon2::{
    Algorithm, Argon2, Params, Version,
    password_hash::{PasswordHasher, PasswordVerifier, phc::PasswordHash},
};
use axum::http::StatusCode;
use nucleo::comum::ErroApi;
use tokio::{sync::Semaphore, time::timeout};
use unicode_normalization::UnicodeNormalization;

// Mínimo da OWASP para argon2id: 19 MiB, 2 passagens, 1 linha.
const MEMORIA_KIB: u32 = 19 * 1024;
const PASSAGENS: u32 = 2;
const LINHAS: u32 = 1;
const MINIMO: usize = 15;
const MAXIMO: usize = 200;
const LETRAS_DIFERENTES: usize = 5;
// Cada cálculo ocupa 19 MiB, e o servidor tem pouca memória.
const AO_MESMO_TEMPO: usize = 2;
const ESPERA_NA_FILA: Duration = Duration::from_secs(10);

static VEZ: Semaphore = Semaphore::const_new(AO_MESMO_TEMPO);

// Conferida quando o e-mail não existe, para a resposta demorar o mesmo.
static NENHUMA: LazyLock<String> =
    LazyLock::new(|| cifrar_agora("nenhuma conta usa isto").unwrap_or_default());

/// O mesmo acento pode vir escrito de dois jeitos, conforme o teclado do aparelho.
fn preparar(senha: &str) -> String {
    senha.nfkc().collect()
}

pub fn conferir_regras(senha: &str, email: &str) -> Result<(), ErroApi> {
    let senha = preparar(senha);
    let tamanho = senha.chars().count();
    if tamanho < MINIMO {
        return Err(ErroApi::ruim(
            "Use uma senha com 15 caracteres ou mais. Uma frase funciona bem.",
        ));
    }
    if tamanho > MAXIMO {
        return Err(ErroApi::ruim("Use uma senha com até 200 caracteres."));
    }
    let minusculas = senha.to_lowercase();
    let diferentes: BTreeSet<char> = minusculas.chars().collect();
    if diferentes.len() < LETRAS_DIFERENTES || minusculas.trim() == email {
        return Err(ErroApi::ruim(
            "Essa senha é fácil de adivinhar. Tente uma frase só sua.",
        ));
    }
    Ok(())
}

pub async fn cifrar(senha: &str) -> Result<String, ErroApi> {
    let senha = preparar(senha);
    calcular(move || cifrar_agora(&senha))
        .await?
        .map_err(|erro| {
            log::error!("não consegui cifrar a senha: {erro}");
            defeito()
        })
}

/// Sem `guardada`, faz o mesmo trabalho e recusa.
pub async fn confere(senha: &str, guardada: Option<String>) -> Result<bool, ErroApi> {
    let senha = preparar(senha);
    if senha.chars().count() > MAXIMO {
        return Ok(false);
    }
    calcular(move || {
        let existe = guardada.is_some();
        let guardada = guardada.unwrap_or_else(|| NENHUMA.clone());
        let certa = PasswordHash::new(&guardada).is_ok_and(|guardada| {
            argon2()
                .and_then(|argon2| argon2.verify_password(senha.as_bytes(), &guardada))
                .is_ok()
        });
        existe && certa
    })
    .await
}

fn argon2() -> argon2::password_hash::Result<Argon2<'static>> {
    let medidas = Params::new(MEMORIA_KIB, PASSAGENS, LINHAS, None)?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, medidas))
}

fn cifrar_agora(senha: &str) -> argon2::password_hash::Result<String> {
    argon2()?
        .hash_password(senha.as_bytes())
        .map(|cifrada| cifrada.to_string())
}

async fn calcular<T: Send + 'static>(
    conta: impl FnOnce() -> T + Send + 'static,
) -> Result<T, ErroApi> {
    let vez = timeout(ESPERA_NA_FILA, VEZ.acquire())
        .await
        .map_err(|_| {
            ErroApi::com(
                StatusCode::TOO_MANY_REQUESTS,
                "Muita gente entrando agora. Tente de novo em alguns segundos.",
            )
        })?
        .map_err(|_| defeito())?;
    tokio::task::spawn_blocking(move || {
        // Presa ao cálculo: desistir do pedido não o interrompe.
        let _vez = vez;
        conta()
    })
    .await
    .map_err(|erro| {
        log::error!("o cálculo da senha parou: {erro}");
        defeito()
    })
}

fn defeito() -> ErroApi {
    ErroApi::interno("Algo deu errado no servidor. Tente de novo.")
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn regras_da_senha() {
        let email = "alguem.com.nome@exemplo.com";
        for ruim in [
            "",
            "curta demais",
            "aaaaaaaaaaaaaaaaaaaa",
            "abababababababababab",
            email,
            "Alguem.Com.Nome@Exemplo.com",
        ] {
            assert!(conferir_regras(ruim, email).is_err(), "{ruim}");
        }
        assert!(conferir_regras(&"abcdefgh".repeat(40), email).is_err());
        assert!(conferir_regras("o café esfriou na janela", email).is_ok());
    }

    #[tokio::test]
    async fn confere_so_a_senha_certa() {
        let guardada = cifrar("o café esfriou na janela").await.ok().unwrap();
        assert!(guardada.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"));
        let testar = async |senha: &str| confere(senha, Some(guardada.clone())).await.ok().unwrap();
        assert!(testar("o café esfriou na janela").await);
        assert!(testar("o cafe\u{301} esfriou na janela").await);
        assert!(!testar("o cafe esfriou na janela").await);
        assert!(!testar("").await);
    }

    #[tokio::test]
    async fn sem_conta_sempre_recusa() {
        assert!(NENHUMA.starts_with("$argon2id$"));
        let resposta = confere("nenhuma conta usa isto", None).await;
        assert_eq!(resposta.ok(), Some(false));
    }
}
