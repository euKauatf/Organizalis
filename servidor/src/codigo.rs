use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use nucleo::comum::ErroApi;
use sha2::{Digest, Sha256};

const BYTES: usize = 32;

/// Código sorteado de 256 bits, para sessões e links. O banco guarda só o `resumo`.
pub fn sortear() -> Result<String, ErroApi> {
    let mut bytes = [0u8; BYTES];
    getrandom::fill(&mut bytes).map_err(|erro| {
        log::error!("não consegui sortear um código: {erro}");
        ErroApi::interno("Algo deu errado no servidor. Tente de novo.")
    })?;
    Ok(BASE64_URL_SAFE_NO_PAD.encode(bytes))
}

pub type Resumo = [u8; 32];

pub fn resumo(codigo: &str) -> Resumo {
    Sha256::digest(codigo.as_bytes()).into()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn cada_codigo_e_unico_e_cabe_num_link() {
        let (um, outro) = (sortear().ok().unwrap(), sortear().ok().unwrap());
        assert_ne!(um, outro);
        assert_eq!(um.len(), 43);
        assert!(
            um.bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        );
        assert_ne!(resumo(&um), resumo(&outro));
    }
}
