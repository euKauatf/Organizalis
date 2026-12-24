use std::path::PathBuf;

use serde::{Serialize, de::DeserializeOwned};
use tauri::{AppHandle, Manager};

const NAO_SALVOU: &str = "Não consegui salvar essa opção.";

fn caminho(app: &AppHandle, arquivo: &str) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|pasta| pasta.join(arquivo))
        .map_err(|_| "Não achei a pasta de ajustes do app.".to_string())
}

/// Opções que o Rust precisa antes do front. Arquivo ausente ou estragado vale o padrão.
pub fn ler<T: DeserializeOwned + Default>(app: &AppHandle, arquivo: &str) -> T {
    caminho(app, arquivo)
        .ok()
        .and_then(|arquivo| std::fs::read_to_string(arquivo).ok())
        .and_then(|texto| serde_json::from_str(&texto).ok())
        .unwrap_or_default()
}

pub fn salvar<T: Serialize>(app: &AppHandle, arquivo: &str, opcoes: &T) -> Result<(), String> {
    let caminho = caminho(app, arquivo)?;
    if let Some(pasta) = caminho.parent() {
        std::fs::create_dir_all(pasta).map_err(|_| NAO_SALVOU.to_string())?;
    }
    let texto = serde_json::to_string(opcoes).map_err(|_| NAO_SALVOU.to_string())?;
    std::fs::write(caminho, texto).map_err(|_| NAO_SALVOU.to_string())
}
