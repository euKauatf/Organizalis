use std::{
    net::{IpAddr, Ipv4Addr},
    path::PathBuf,
};

use nucleo::conexao::Conexao;
use url::Url;

const PORTA_PADRAO: u16 = 8080;
const COTA_PADRAO_MB: u64 = 150;

pub struct Config {
    /// Banco das contas. O usuário dele também cria e acessa o banco de cada conta.
    pub banco: Conexao,
    /// Endereço público, como `https://exemplo.fly.dev`, sem barra no fim.
    pub site: String,
    pub escutar: IpAddr,
    pub porta: u16,
    /// Cabeçalho em que a hospedagem põe o IP de quem pediu. Só vale atrás dela.
    pub cabecalho_do_ip: Option<String>,
    pub cota: u64,
    /// Pasta com as páginas, feita por `npm run build:site`. Sem ela, só a API responde.
    pub paginas: Option<PathBuf>,
}

impl Config {
    pub fn do_ambiente() -> Result<Self, String> {
        let ler = |nome: &str| std::env::var(nome).ok().filter(|valor| !valor.is_empty());
        let banco = ler("ORGANIZALIS_CONTAS").ok_or("Falta ORGANIZALIS_CONTAS.")?;
        // O Render informa o endereço que deu ao servidor.
        let site = ler("ORGANIZALIS_SITE")
            .or_else(|| ler("RENDER_EXTERNAL_URL"))
            .ok_or("Falta ORGANIZALIS_SITE.")?;
        Ok(Self {
            banco: Conexao::do_endereco(&banco)?,
            site: origem(&site)
                .ok_or("ORGANIZALIS_SITE precisa ser https://, ou http://localhost.")?,
            escutar: numero(ler("ORGANIZALIS_ESCUTAR"), "ORGANIZALIS_ESCUTAR")?
                .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST)),
            porta: numero(ler("PORT"), "PORT")?.unwrap_or(PORTA_PADRAO),
            cabecalho_do_ip: ler("ORGANIZALIS_CABECALHO_IP"),
            cota: numero(ler("ORGANIZALIS_COTA_MB"), "ORGANIZALIS_COTA_MB")?
                .unwrap_or(COTA_PADRAO_MB)
                * 1024
                * 1024,
            paginas: ler("ORGANIZALIS_PAGINAS").map(PathBuf::from),
        })
    }
}

fn numero<T: std::str::FromStr>(valor: Option<String>, nome: &str) -> Result<Option<T>, String> {
    valor
        .map(|texto| {
            texto
                .parse()
                .map_err(|_| format!("{nome} não tem um valor válido."))
        })
        .transpose()
}

fn origem(texto: &str) -> Option<String> {
    let url = Url::parse(texto).ok()?;
    let seguro = url.scheme() == "https"
        || (url.scheme() == "http" && matches!(url.host_str(), Some("localhost" | "127.0.0.1")));
    seguro.then(|| url.origin().ascii_serialization())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_site_precisa_de_https() {
        assert_eq!(
            origem("https://exemplo.fly.dev/x?y").as_deref(),
            Some("https://exemplo.fly.dev")
        );
        assert_eq!(
            origem("http://localhost:8080/").as_deref(),
            Some("http://localhost:8080")
        );
        assert_eq!(origem("http://exemplo.com"), None);
        assert_eq!(origem("http://localhost.exemplo.com"), None);
        assert_eq!(origem("exemplo.com"), None);
    }
}
