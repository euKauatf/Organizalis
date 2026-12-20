mod api;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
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
