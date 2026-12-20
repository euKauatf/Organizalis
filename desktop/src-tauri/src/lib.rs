mod api;

#[cfg(desktop)]
fn registrar_atalho_nota(app: &tauri::App) -> tauri::Result<()> {
    use tauri::Emitter;
    use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

    let atalho = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, apertado, evento| {
                if apertado == &atalho && evento.state() == ShortcutState::Pressed {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
