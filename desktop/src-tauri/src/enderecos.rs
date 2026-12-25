use std::{path::PathBuf, process::Command};

use tauri::Url;

use crate::{Banco, api::backup::pasta_dos_backups};

const ACEITOS: [&str; 4] = ["http", "https", "mailto", "tel"];
const FALHOU: &str = "Não consegui abrir esse endereço.";

fn conferir(endereco: &str) -> Option<Url> {
    Url::parse(endereco)
        .ok()
        .filter(|url| ACEITOS.contains(&url.scheme()))
        .filter(|url| !url.as_str().contains(['"', ' ']))
}

/// Abre no programa padrão do Windows. O webview descarta links que abririam outra janela.
#[tauri::command]
pub fn abrir_endereco(endereco: &str) -> Result<(), String> {
    let url = conferir(endereco).ok_or("Esse endereço não pode ser aberto.")?;
    Command::new(pasta_do_windows().join(r"System32\rundll32.exe"))
        .arg("url.dll,FileProtocolHandler")
        .arg(url.as_str())
        .spawn()
        .map(drop)
        .map_err(|erro| {
            log::error!("não consegui abrir um endereço: {erro}");
            FALHOU.to_string()
        })
}

#[tauri::command]
pub fn abrir_pasta_dos_backups(banco: tauri::State<'_, Banco>) -> Result<(), String> {
    let pasta = pasta_dos_backups(banco.api.documentos());
    if !pasta.is_dir() {
        return Err("A pasta não está mais lá. O próximo backup cria outra.".to_string());
    }
    Command::new(pasta_do_windows().join("explorer.exe"))
        .arg(&pasta)
        .spawn()
        .map(drop)
        .map_err(|erro| {
            log::error!("não consegui abrir a pasta dos backups: {erro}");
            "Não consegui abrir a pasta dos backups.".to_string()
        })
}

fn pasta_do_windows() -> PathBuf {
    std::env::var_os("SystemRoot").map_or_else(|| r"C:\Windows".into(), PathBuf::from)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_aceita_endereco_da_internet() {
        for aceito in [
            "https://exemplo.com/a?b=1&c=2",
            "http://localhost:8001/arquivos/anotacoes/x.png",
            "mailto:alguem@exemplo.com",
        ] {
            assert!(conferir(aceito).is_some(), "{aceito}");
        }
        for recusado in [
            "file:///C:/Windows/System32/calc.exe",
            r"C:\Windows\System32\calc.exe",
            "javascript:alert(1)",
            "calc.exe",
            "",
        ] {
            assert!(conferir(recusado).is_none(), "{recusado}");
        }
    }

    #[test]
    fn espacos_e_aspas_nao_viram_outro_argumento() {
        let url = conferir("https://exemplo.com/a b\"c?d e").expect("endereço válido");
        assert!(!url.as_str().contains(['"', ' ']));
    }
}
