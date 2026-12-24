use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::ferramentas::Ferramentas;
use crate::{Banco, banco_de_teste, opcoes};

const ARQUIVO: &str = "backup.json";
const DEPOIS_DE_ABRIR: Duration = Duration::from_secs(60);
const ENTRE_OLHADAS: Duration = Duration::from_secs(60 * 60);
const DEPOIS_DE_FALHAR: Duration = Duration::from_secs(6 * 60 * 60);
const INTERVALO_DIAS: i64 = 7;
const ATRASO_DIAS: i64 = 14;

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(default)]
struct Salvas {
    automatico: bool,
}

impl Default for Salvas {
    fn default() -> Self {
        Self { automatico: true }
    }
}

#[derive(Default)]
pub struct BackupAutomatico {
    falha: Mutex<Option<String>>,
}

impl BackupAutomatico {
    fn anotar(&self, falha: Option<String>) {
        *self.falha.lock().unwrap_or_else(|t| t.into_inner()) = falha;
    }

    fn falha(&self) -> Option<String> {
        self.falha.lock().unwrap_or_else(|t| t.into_inner()).clone()
    }
}

#[derive(Serialize)]
pub struct Situacao {
    automatico: bool,
    possivel: bool,
    atrasado: bool,
    dias: Option<i64>,
    falha: Option<String>,
}

impl Situacao {
    fn nova(automatico: bool, possivel: bool, dias: Option<i64>, falha: Option<String>) -> Self {
        // Um backup feito à mão depois da falha resolve o problema dela.
        let falha = falha.filter(|_| passou_de(dias, INTERVALO_DIAS));
        Self {
            automatico,
            possivel,
            atrasado: possivel && passou_de(dias, ATRASO_DIAS) && (!automatico || falha.is_some()),
            dias,
            falha,
        }
    }
}

fn passou_de(dias: Option<i64>, limite: i64) -> bool {
    dias.is_none_or(|dias| dias >= limite)
}

/// Cópia de teste só faz backup sozinha quando recebe uma pasta própria.
fn vale_aqui() -> bool {
    !banco_de_teste() || std::env::var_os("ORGANIZALIS_BACKUPS").is_some()
}

pub fn iniciar(app: &AppHandle) {
    if !vale_aqui() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(DEPOIS_DE_ABRIR).await;
        loop {
            let espera = if olhar(&app).await {
                ENTRE_OLHADAS
            } else {
                DEPOIS_DE_FALHAR
            };
            tokio::time::sleep(espera).await;
        }
    });
}

async fn olhar(app: &AppHandle) -> bool {
    if !opcoes::ler::<Salvas>(app, ARQUIVO).automatico || !Ferramentas::instaladas() {
        return true;
    }
    let banco = app.state::<Banco>();
    if banco.api.conta().is_some() {
        return true;
    }
    let Some(conexao) = banco.ligacao().conexao.clone() else {
        return true;
    };
    let falha = match banco.api.backup_da_semana(&conexao, INTERVALO_DIAS).await {
        Ok(false) => return true,
        Ok(true) => None,
        Err(falha) => Some(falha),
    };
    let deu_certo = falha.is_none();
    app.state::<BackupAutomatico>().anotar(falha);
    let _ = app.emit("backup-mudou", ());
    deu_certo
}

#[tauri::command]
pub async fn situacao_backup(
    app: AppHandle,
    banco: tauri::State<'_, Banco>,
    estado: tauri::State<'_, BackupAutomatico>,
) -> Result<Situacao, String> {
    let dias = banco.api.dias_sem_backup().await?;
    Ok(Situacao::nova(
        opcoes::ler::<Salvas>(&app, ARQUIVO).automatico,
        Ferramentas::instaladas(),
        dias,
        estado.falha(),
    ))
}

#[tauri::command]
pub fn definir_backup_automatico(app: AppHandle, ligado: bool) -> Result<(), String> {
    opcoes::salvar(&app, ARQUIVO, &Salvas { automatico: ligado })
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn comeca_ligado_e_respeita_quem_desligou() {
        let ler = |texto| {
            serde_json::from_str::<Salvas>(texto)
                .unwrap_or_default()
                .automatico
        };
        assert!(ler("{}"));
        assert!(ler("lixo"));
        assert!(!ler(r#"{"automatico":false}"#));
    }

    #[test]
    fn so_avisa_quando_o_automatico_nao_resolve() {
        let falhou = || Some("sem internet".to_string());
        let atrasado = |automatico, possivel, dias, falha| {
            Situacao::nova(automatico, possivel, dias, falha).atrasado
        };
        assert!(!atrasado(true, true, Some(30), None));
        assert!(!atrasado(true, true, Some(13), falhou()));
        assert!(atrasado(true, true, Some(14), falhou()));
        assert!(atrasado(true, true, None, falhou()));
        assert!(atrasado(false, true, Some(14), None));
        assert!(!atrasado(false, true, Some(13), None));
        assert!(!atrasado(false, false, None, None));
        assert!(
            Situacao::nova(true, true, Some(0), falhou())
                .falha
                .is_none()
        );
    }
}
