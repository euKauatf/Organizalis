use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use chrono::{Local, NaiveDate};
use serde::{Deserialize, Serialize};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

use crate::{INSTALADO, mostrar_janela_principal};

const ICONE: &str = "principal";
const ARQUIVO: &str = "janela.json";
const ESPERA_PARA_SALVAR: Duration = Duration::from_millis(1500);
const RECARREGAR: &str = "if (!document.querySelector('[role=dialog]')) window.location.reload()";

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(default)]
struct Salvas {
    bandeja: bool,
}

#[derive(Default)]
pub struct Bandeja {
    ligada: Mutex<bool>,
    escondida_em: Mutex<Option<NaiveDate>>,
}

impl Bandeja {
    pub fn ligada(&self) -> bool {
        *self.ligada.lock().unwrap_or_else(|t| t.into_inner())
    }

    fn mudar(&self, ligada: bool) {
        *self.ligada.lock().unwrap_or_else(|t| t.into_inner()) = ligada;
    }

    pub fn escondeu_agora(&self) {
        *self.escondida_em.lock().unwrap_or_else(|t| t.into_inner()) =
            Some(Local::now().date_naive());
    }

    pub fn voltou_em_outro_dia(&self) -> bool {
        self.escondida_em
            .lock()
            .unwrap_or_else(|t| t.into_inner())
            .take()
            .is_some_and(|dia| dia != Local::now().date_naive())
    }
}

fn caminho(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|pasta| pasta.join(ARQUIVO))
        .map_err(|_| "Não achei a pasta de ajustes do app.".to_string())
}

fn ler_salvas(app: &AppHandle) -> Salvas {
    caminho(app)
        .ok()
        .and_then(|arquivo| std::fs::read_to_string(arquivo).ok())
        .and_then(|texto| serde_json::from_str(&texto).ok())
        .unwrap_or_default()
}

fn salvar(app: &AppHandle, salvas: Salvas) -> Result<(), String> {
    let falha = |_| "Não consegui salvar essa opção.".to_string();
    let arquivo = caminho(app)?;
    if let Some(pasta) = arquivo.parent() {
        std::fs::create_dir_all(pasta).map_err(falha)?;
    }
    let texto = serde_json::to_string(&salvas)
        .map_err(|_| "Não consegui salvar essa opção.".to_string())?;
    std::fs::write(arquivo, texto).map_err(falha)
}

pub fn recarregar_se_virou_o_dia(app: &AppHandle, janela: &tauri::WebviewWindow) {
    if app.state::<Bandeja>().voltou_em_outro_dia() {
        let _ = janela.eval(RECARREGAR);
    }
}

fn sair(app: &AppHandle) {
    for janela in app.webview_windows().into_values() {
        let _ = janela.hide();
        let pagina: &tauri::Webview = janela.as_ref();
        let _ = pagina.hide();
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(ESPERA_PARA_SALVAR);
        app.exit(0);
    });
}

fn criar_icone(app: &AppHandle) -> tauri::Result<()> {
    let abrir = MenuItem::with_id(app, "abrir", "Abrir o Organizalis", true, None::<&str>)?;
    let notas = MenuItem::with_id(app, "notas", "Notas rápidas", true, None::<&str>)?;
    let fim = MenuItem::with_id(app, "sair", "Sair", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[&abrir, &notas, &PredefinedMenuItem::separator(app)?, &fim],
    )?;
    let nome = if INSTALADO {
        "Organizalis"
    } else {
        "Organizalis (desenvolvimento)"
    };
    let mut construtor = TrayIconBuilder::with_id(ICONE)
        .tooltip(nome)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, evento| match evento.id().as_ref() {
            "abrir" => mostrar_janela_principal(app),
            "notas" => {
                let _ = app.emit("atalho-nota-rapida", ());
            }
            "sair" => sair(app),
            _ => {}
        })
        .on_tray_icon_event(|icone, evento| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = evento
            {
                mostrar_janela_principal(icone.app_handle());
            }
        });
    if let Some(imagem) = app.default_window_icon() {
        construtor = construtor.icon(imagem.clone());
    }
    construtor.build(app)?;
    Ok(())
}

fn mostrar_icone(app: &AppHandle, visivel: bool) -> tauri::Result<()> {
    match app.tray_by_id(ICONE) {
        Some(icone) => icone.set_visible(visivel),
        None if visivel => criar_icone(app),
        None => Ok(()),
    }
}

pub fn iniciar(app: &AppHandle) {
    if !ler_salvas(app).bandeja {
        return;
    }
    match mostrar_icone(app, true) {
        Ok(()) => app.state::<Bandeja>().mudar(true),
        Err(erro) => log::error!("não consegui criar o ícone da bandeja: {erro}"),
    }
}

#[tauri::command]
pub fn definir_bandeja(app: AppHandle, ligada: bool) -> Result<(), String> {
    mostrar_icone(&app, ligada)
        .map_err(|_| "Não consegui mudar o ícone perto do relógio.".to_string())?;
    if let Err(erro) = salvar(&app, Salvas { bandeja: ligada }) {
        let _ = mostrar_icone(&app, !ligada);
        return Err(erro);
    }
    app.state::<Bandeja>().mudar(ligada);
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_recarrega_ao_voltar_em_outro_dia() {
        let bandeja = Bandeja::default();
        assert!(!bandeja.voltou_em_outro_dia());
        bandeja.escondeu_agora();
        assert!(!bandeja.voltou_em_outro_dia());
        *bandeja.escondida_em.lock().unwrap() = Local::now().date_naive().pred_opt();
        assert!(bandeja.voltou_em_outro_dia());
        assert!(!bandeja.voltou_em_outro_dia());
    }

    #[test]
    fn arquivo_estragado_nao_liga_a_bandeja() {
        let ler = |texto| {
            serde_json::from_str::<Salvas>(texto)
                .unwrap_or_default()
                .bandeja
        };
        assert!(ler(r#"{"bandeja":true}"#));
        assert!(!ler("{}"));
        assert!(!ler("lixo"));
        assert!(!ler(r#"{"bandeja":"sim"}"#));
    }
}
