mod acesso;
mod app;
mod codigo;
mod config;
mod contas;
mod dados;
mod dono;
mod leitor;
mod nova;
mod registro;
mod senha;
mod site;
mod tentativas;

use std::process::ExitCode;

use nucleo::comum::ErroApi;
use tokio::net::TcpListener;

use app::App;
use config::Config;

const AJUDA: &str = "Uso:
  servidor                      atende os pedidos
  servidor convidar-dono EMAIL  mostra um link para criar a conta de quem cuida do servidor
  servidor redefinir EMAIL      mostra um link para trocar a senha de uma conta
  servidor criar-leitor         cria o usuário que só lê, para o backup, e mostra o endereço dele, com a senha";

#[tokio::main]
async fn main() -> ExitCode {
    registro::iniciar();
    match rodar().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(erro) => {
            eprintln!("{erro}");
            ExitCode::FAILURE
        }
    }
}

async fn rodar() -> Result<(), String> {
    let pedido: Vec<String> = std::env::args().skip(1).collect();
    let pedido: Vec<&str> = pedido.iter().map(String::as_str).collect();
    let app = || Config::do_ambiente().and_then(App::novo);
    let resposta = match pedido[..] {
        [] => return servir(app()?).await,
        ["convidar-dono", email] => dono::link_de_convite(&app()?, email, true).await,
        ["redefinir", email] => dono::link_de_redefinicao(&app()?, email).await,
        ["criar-leitor"] => leitor::criar(&app()?).await,
        _ => return Err(AJUDA.to_string()),
    };
    println!("{}", resposta.map_err(ErroApi::mensagem)?);
    Ok(())
}

async fn servir(app: App) -> Result<(), String> {
    let endereco = (app.config().escutar, app.config().porta);
    let ouvinte = TcpListener::bind(endereco)
        .await
        .map_err(|erro| format!("Não consegui usar a porta {}: {erro}", endereco.1))?;
    log::info!("atendendo em {}:{}", endereco.0, endereco.1);
    app.servir(ouvinte).await.map_err(|erro| erro.to_string())
}
