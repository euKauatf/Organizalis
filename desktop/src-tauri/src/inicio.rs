use std::io::{Error, ErrorKind};

use winreg::RegKey;
use winreg::enums::{HKEY_CURRENT_USER, KEY_SET_VALUE};

use crate::INSTALADO;

pub const SEGUNDO_PLANO: &str = "--segundo-plano";
const NOME: &str = "Organizalis";
const INICIO: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APROVADOS: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

fn comando() -> Result<String, Error> {
    Ok(format!(
        "\"{}\" {SEGUNDO_PLANO}",
        std::env::current_exe()?.display()
    ))
}

fn ignorar_ausente(resultado: Result<(), Error>) -> Result<(), Error> {
    match resultado {
        Err(erro) if erro.kind() == ErrorKind::NotFound => Ok(()),
        outro => outro,
    }
}

fn liberada(marca: &[u8]) -> bool {
    marca.first().is_none_or(|byte| byte % 2 == 0)
}

pub fn com_o_windows() -> bool {
    let usuario = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(gravado) = usuario
        .open_subkey(INICIO)
        .and_then(|chave| chave.get_value::<String, _>(NOME))
    else {
        return false;
    };
    let aprovada = usuario
        .open_subkey(APROVADOS)
        .and_then(|chave| chave.get_raw_value(NOME))
        .map_or(true, |valor| liberada(&valor.bytes));
    aprovada && comando().is_ok_and(|esperado| esperado == gravado)
}

fn gravar(ligado: bool) -> Result<(), Error> {
    let usuario = RegKey::predef(HKEY_CURRENT_USER);
    let (inicio, _) = usuario.create_subkey_with_flags(INICIO, KEY_SET_VALUE)?;
    if ligado {
        inicio.set_value(NOME, &comando()?)?;
    } else {
        ignorar_ausente(inicio.delete_value(NOME))?;
    }
    ignorar_ausente(
        usuario
            .open_subkey_with_flags(APROVADOS, KEY_SET_VALUE)
            .and_then(|chave| chave.delete_value(NOME)),
    )
}

#[tauri::command]
pub fn definir_inicio_com_windows(ligado: bool) -> Result<(), String> {
    if !INSTALADO {
        return Err("Essa opção só existe no app instalado.".to_string());
    }
    gravar(ligado).map_err(|erro| {
        log::error!("não consegui mudar o início com o Windows: {erro}");
        "O Windows não deixou mudar essa opção.".to_string()
    })
}

#[cfg(test)]
mod testes {
    use super::liberada;

    #[test]
    fn marca_do_gerenciador_de_tarefas() {
        assert!(liberada(&[]));
        assert!(liberada(&[2, 0, 0, 0]));
        assert!(liberada(&[6, 0, 0, 0]));
        assert!(!liberada(&[3, 0, 0, 0]));
        assert!(!liberada(&[7, 0, 0, 0]));
    }
}
