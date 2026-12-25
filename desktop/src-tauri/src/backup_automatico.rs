use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::api::backup::{Backup, Tipo, ler_todos, pasta_dos_backups};
use crate::ferramentas::Ferramentas;
use crate::{Banco, backup_contas, banco_de_teste, opcoes};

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
    daqui: Falha,
    contas: Falha,
}

/// Por que a última tentativa não deu certo.
#[derive(Default)]
struct Falha(Mutex<Option<String>>);

impl Falha {
    /// Anota o resultado de uma tentativa. Devolve se é para seguir no ritmo normal.
    fn anotar(&self, app: &AppHandle, resultado: Result<bool, String>) -> bool {
        let falha = match resultado {
            Ok(false) => return true,
            Ok(true) => None,
            Err(falha) => Some(falha),
        };
        let deu_certo = falha.is_none();
        *self.0.lock().unwrap_or_else(|t| t.into_inner()) = falha;
        let _ = app.emit("backup-mudou", ());
        deu_certo
    }

    fn ler(&self) -> Option<String> {
        self.0.lock().unwrap_or_else(|t| t.into_inner()).clone()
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

#[derive(Serialize)]
pub struct SituacaoDasContas {
    configurado: bool,
    destino: Option<String>,
    pasta: String,
    ultimo: Option<Backup>,
    guardados: usize,
    #[serde(flatten)]
    situacao: Situacao,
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
    let estado = app.state::<BackupAutomatico>();
    // Com login também: os dados da ligação direta continuam sendo da pessoa.
    let conexao = banco.ligacao().conexao.clone();
    let daqui = match conexao {
        Some(conexao) => banco.api.backup_da_semana(&conexao, INTERVALO_DIAS).await,
        None => Ok(false),
    };
    let contas = match backup_contas::leitor_guardado() {
        Ok(Some(leitor)) => {
            backup_contas::fazer_se_passou(banco.api.documentos(), &leitor, INTERVALO_DIAS)
                .await
                .map_err(|erro| erro.mensagem())
        }
        Ok(None) => Ok(false),
        Err(falha) => Err(falha),
    };
    let daqui = estado.daqui.anotar(app, daqui);
    estado.contas.anotar(app, contas) && daqui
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
        estado.daqui.ler(),
    ))
}

#[tauri::command]
pub async fn situacao_backup_contas(
    app: AppHandle,
    banco: tauri::State<'_, Banco>,
    estado: tauri::State<'_, BackupAutomatico>,
) -> Result<SituacaoDasContas, String> {
    let leitor = backup_contas::leitor_guardado();
    let falha = leitor.as_ref().err().cloned().or(estado.contas.ler());
    let leitor = leitor.ok().flatten();
    let pasta = pasta_dos_backups(banco.api.documentos());
    let backups = ler_todos(pasta.clone(), Tipo::Contas)
        .await
        .map_err(|erro| erro.mensagem())?;
    let dias = banco.api.dias_sem_backup_das_contas().await?;
    // Sem o endereço, não há o que atrasar.
    let possivel = Ferramentas::instaladas();
    let mut situacao = Situacao::nova(
        opcoes::ler::<Salvas>(&app, ARQUIVO).automatico,
        possivel && leitor.is_some(),
        dias,
        falha,
    );
    situacao.possivel = possivel;
    Ok(SituacaoDasContas {
        configurado: leitor.is_some(),
        destino: leitor.map(|leitor| leitor.servidor),
        pasta: pasta.display().to_string(),
        guardados: backups.len(),
        ultimo: backups.into_iter().next(),
        situacao,
    })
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
