mod api;

use std::str::FromStr;
use std::sync::Mutex;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

struct AtalhoNota(Mutex<Shortcut>);

fn atalho_padrao() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

#[cfg(desktop)]
fn registrar_atalho_nota(app: &tauri::App) -> tauri::Result<()> {
    use tauri::Emitter;
    use tauri_plugin_global_shortcut::ShortcutState;

    let atalho = atalho_padrao();
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, _apertado, evento| {
                if evento.state() == ShortcutState::Pressed {
                    let _ = app.emit("atalho-nota-rapida", ());
                }
            })
            .build(),
    )?;
    if let Err(erro) = app.global_shortcut().register(atalho) {
        eprintln!("Não consegui registrar Ctrl+Shift+Espaço (outro programa pode estar usando): {erro}");
    }
    Ok(())
}

#[tauri::command]
fn definir_atalho_nota(
    app: tauri::AppHandle,
    estado: tauri::State<'_, AtalhoNota>,
    atalho: String,
) -> Result<(), String> {
    let novo = Shortcut::from_str(&atalho).map_err(|erro| format!("Atalho inválido: {erro}"))?;
    let mut atual = estado
        .0
        .lock()
        .map_err(|_| "Não consegui ler o atalho atual.".to_string())?;
    if *atual == novo && app.global_shortcut().is_registered(novo) {
        return Ok(());
    }
    app.global_shortcut()
        .register(novo)
        .map_err(|_| "Esse atalho já está sendo usado por outro programa.".to_string())?;
    if *atual != novo {
        let _ = app.global_shortcut().unregister(*atual);
    }
    *atual = novo;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AtalhoNota(Mutex::new(atalho_padrao())))
        .invoke_handler(tauri::generate_handler![definir_atalho_nota])
        .setup(|app| {
            #[cfg(desktop)]
            registrar_atalho_nota(app)?;
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            tauri::async_runtime::spawn(async {
                let porta = std::env::var("ORGANIZALIS_API_PORTA")
                    .ok()
                    .and_then(|valor| valor.parse().ok())
                    .unwrap_or(8001);
                if let Err(erro) = api::iniciar(porta).await {
                    eprintln!("A API em Rust não subiu na porta {porta}: {erro}");
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
