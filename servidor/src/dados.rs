use std::{
    collections::HashMap,
    convert::Infallible,
    pin::Pin,
    sync::{Arc, Mutex, PoisonError},
    task::{Context, Poll},
    time::Duration,
};

use axum::{
    Router,
    body::{Body, Bytes, HttpBody},
    extract::{Request, State},
    http::{HeaderMap, HeaderValue, Method, StatusCode, header},
    response::{IntoResponse, Response},
};
use http_body::{Frame, SizeHint};
use http_body_util::{BodyExt, Limited};
use nucleo::{Ligada, comum::ErroApi, conexao::Conexao};
use sqlx::PgPool;
use tokio::{
    sync::{OwnedSemaphorePermit, Semaphore, SemaphorePermit},
    time::timeout,
};

use crate::{acesso::Sessao, app::App};

const CONEXOES_POR_CONTA: u32 = 2;
const KB: u64 = 1024;
const MB: u64 = 1024 * KB;
// Uma imagem de 8 MB em base64 passa de 10,6 MB.
const LIMITE_DAS_IMAGENS: u64 = 12 * MB;
const LIMITE_DAS_NOTAS: u64 = 4 * MB;
const LIMITE_DO_RESTO: u64 = 256 * KB;
// Os pedidos menores passam direto, para dar para apagar coisas com a cota cheia.
const PEQUENO: u64 = 16 * KB;
const MAXIMO_ESCOADO: u64 = 32 * MB;
const IMAGENS_CHEGANDO: usize = 2;
const NOTAS_CHEGANDO: usize = 4;
// Por conta: uma conexão parada segura só as imagens da própria pessoa.
const IMAGENS_SAINDO: usize = 4;
const PEDACO: usize = 64 * 1024;
const ESPERA_DOS_GRANDES: Duration = Duration::from_secs(20);

/// A ligação de cada conta com o próprio banco.
pub struct Dados {
    servidor: Conexao,
    cota: u64,
    ligadas: Mutex<HashMap<i32, DaConta>>,
    imagens: Semaphore,
    notas: Semaphore,
}

#[derive(Clone)]
struct DaConta {
    ligada: Ligada,
    saindo: Arc<Semaphore>,
}

impl Dados {
    pub fn novo(servidor: Conexao, cota: u64) -> Self {
        Self {
            servidor,
            cota,
            ligadas: Mutex::default(),
            imagens: Semaphore::new(IMAGENS_CHEGANDO),
            notas: Semaphore::new(NOTAS_CHEGANDO),
        }
    }

    pub fn conexao(&self, banco: &str) -> Conexao {
        Conexao {
            banco: banco.to_string(),
            ..self.servidor.clone()
        }
    }

    fn da_conta(&self, sessao: &Sessao) -> DaConta {
        self.ligadas
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .entry(sessao.conta_id)
            .or_insert_with(|| DaConta {
                ligada: Ligada::nova(
                    &self.conexao(&sessao.banco),
                    CONEXOES_POR_CONTA,
                    Router::new(),
                ),
                saindo: Arc::new(Semaphore::new(IMAGENS_SAINDO)),
            })
            .clone()
    }
}

pub async fn atender(
    State(app): State<App>,
    sessao: Sessao,
    pedido: Request,
) -> Result<Response, ErroApi> {
    let DaConta { ligada, saindo } = app.dados().da_conta(&sessao);
    let caminho = pedido.uri().path();
    let limite = limite(caminho);
    if pedido.method() == Method::GET && mostra_imagem(caminho) {
        let etiqueta = etiqueta(sessao.conta_id, caminho);
        if ja_tem(pedido.headers(), &etiqueta) {
            return Ok(conferida(
                StatusCode::NOT_MODIFIED.into_response(),
                &etiqueta,
            ));
        }
        let vaga = timeout(ESPERA_DOS_GRANDES, saindo.acquire_owned())
            .await
            .ok()
            .and_then(Result::ok)
            .ok_or_else(ocupado)?;
        let resposta = aos_pedacos(ligada.atender(pedido).await, vaga).await;
        return Ok(if resposta.status() == StatusCode::OK {
            conferida(resposta, &etiqueta)
        } else {
            resposta
        });
    }
    if pedido.method() != Method::GET {
        sessao.conferir_gravacao(pedido.headers())?;
    }
    let tamanho = pedido.body().size_hint();
    let metodo = pedido.method().clone();
    let _vez = match admitir(app.dados(), &ligada, &metodo, &tamanho, limite).await {
        Ok(vez) => vez,
        Err(erro) => {
            escoar(pedido.into_body()).await;
            return Err(erro);
        }
    };
    let (partes, corpo) = pedido.into_parts();
    let corpo = Body::new(Limited::new(corpo, limite as usize));
    Ok(ligada.atender(Request::from_parts(partes, corpo)).await)
}

async fn admitir<'a>(
    dados: &'a Dados,
    ligada: &Ligada,
    metodo: &Method,
    tamanho: &SizeHint,
    limite: u64,
) -> Result<Option<SemaphorePermit<'a>>, ErroApi> {
    if tamanho.lower() > limite {
        return Err(ErroApi::grande_demais(
            "Isso é grande demais para salvar de uma vez.",
        ));
    }
    if tamanho.upper().is_some_and(|tamanho| tamanho <= PEQUENO) {
        return Ok(None);
    }
    let fila = if limite == LIMITE_DAS_IMAGENS {
        &dados.imagens
    } else {
        &dados.notas
    };
    let vez = timeout(ESPERA_DOS_GRANDES, fila.acquire())
        .await
        .ok()
        .and_then(Result::ok)
        .ok_or_else(ocupado)?;
    conferir_cota(ligada.pool(), metodo, dados.cota).await?;
    Ok(Some(vez))
}

fn ocupado() -> ErroApi {
    ErroApi::com(
        StatusCode::TOO_MANY_REQUESTS,
        "O servidor está cuidando de outros arquivos. Tente de novo em instantes.",
    )
}

fn mostra_imagem(caminho: &str) -> bool {
    caminho.starts_with("/arquivos/") || caminho.starts_with("/api/imagens-home/")
}

/// O nome da imagem nunca muda de conteúdo, então ele já diz se a cópia do navegador serve. A
/// conta entra junto para a cópia de uma pessoa não valer para outra.
fn etiqueta(conta_id: i32, caminho: &str) -> String {
    let nome = caminho.rsplit('/').next().unwrap_or_default();
    format!("\"{conta_id}-{nome}\"")
}

fn ja_tem(cabecalhos: &HeaderMap, etiqueta: &str) -> bool {
    cabecalhos
        .get(header::IF_NONE_MATCH)
        .and_then(|valor| valor.to_str().ok())
        .is_some_and(|valor| {
            valor
                .split(',')
                .any(|uma| uma.trim().trim_start_matches("W/") == etiqueta)
        })
}

/// O navegador guarda a imagem, mas pergunta antes de cada uso. Assim, depois de sair, ela não
/// aparece mais nem com o endereço na mão.
fn conferida(mut resposta: Response, etiqueta: &str) -> Response {
    let cabecalhos = resposta.headers_mut();
    cabecalhos.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, no-cache"),
    );
    if let Ok(valor) = HeaderValue::from_str(etiqueta) {
        cabecalhos.insert(header::ETAG, valor);
    }
    resposta
}

/// Entrega a resposta em partes e só libera a vaga no fim. Assim as imagens que esperam um
/// celular lento não se juntam na memória.
async fn aos_pedacos(resposta: Response, vaga: OwnedSemaphorePermit) -> Response {
    let (partes, corpo) = resposta.into_parts();
    match corpo.collect().await {
        Ok(tudo) => Response::from_parts(
            partes,
            Body::new(Pedacos {
                resto: tudo.to_bytes(),
                _vaga: vaga,
            }),
        ),
        Err(erro) => {
            log::error!("não consegui ler a imagem: {erro}");
            ErroApi::interno("Não consegui mostrar essa imagem.").into_response()
        }
    }
}

struct Pedacos {
    resto: Bytes,
    _vaga: OwnedSemaphorePermit,
}

impl HttpBody for Pedacos {
    type Data = Bytes;
    type Error = Infallible;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        _: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, Infallible>>> {
        if self.resto.is_empty() {
            return Poll::Ready(None);
        }
        let tamanho = self.resto.len().min(PEDACO);
        Poll::Ready(Some(Ok(Frame::data(self.resto.split_to(tamanho)))))
    }

    fn is_end_stream(&self) -> bool {
        self.resto.is_empty()
    }

    fn size_hint(&self) -> SizeHint {
        SizeHint::with_exact(self.resto.len() as u64)
    }
}

/// Lê e joga fora o que falta chegar. Sem isso a conexão cai, e a pessoa vê um erro de
/// internet no lugar do aviso.
async fn escoar(mut corpo: Body) {
    let ler = async {
        let mut lido = 0;
        while let Some(Ok(parte)) = corpo.frame().await {
            lido += parte.data_ref().map_or(0, |dados| dados.len() as u64);
            if lido > MAXIMO_ESCOADO {
                break;
            }
        }
    };
    let _ = timeout(ESPERA_DOS_GRANDES, ler).await;
}

fn limite(caminho: &str) -> u64 {
    match caminho {
        "/api/anotacoes/imagens" | "/api/imagens-home" => LIMITE_DAS_IMAGENS,
        _ if caminho.starts_with("/api/anotacoes") => LIMITE_DAS_NOTAS,
        _ => LIMITE_DO_RESTO,
    }
}

/// Com a cota cheia não entra nada novo, mas o texto das notas que já existem continua sendo
/// salvo até o dobro dela.
async fn conferir_cota(pool: &PgPool, metodo: &Method, cota: u64) -> Result<(), ErroApi> {
    let (usado, no_disco): (i64, i64) = sqlx::query_as(
        "SELECT (SELECT coalesce(sum(octet_length(dados)), 0) FROM anotacoes_imagens)::bigint \
             + (SELECT coalesce(sum(octet_length(dados)), 0) FROM imagens_home)::bigint \
             + (SELECT coalesce(sum(octet_length(conteudo)), 0) FROM anotacoes)::bigint, \
             pg_database_size(current_database())",
    )
    .fetch_one(pool)
    .await?;
    let cheia =
        metodo == Method::POST && usado as u64 >= cota && em_uso(pool).await? as u64 >= cota;
    if cheia || no_disco as u64 >= 2 * cota {
        return Err(ErroApi::com(
            StatusCode::INSUFFICIENT_STORAGE,
            "Seu espaço acabou. Apague imagens ou notas grandes e esvazie a lixeira.",
        ));
    }
    Ok(())
}

/// Sem as imagens que nenhuma nota ou ajuste usa, que ficam guardadas por mais um tempo. Mais
/// demorada, então só entra quando a soma de tudo já passou da cota.
async fn em_uso(pool: &PgPool) -> Result<i64, ErroApi> {
    let usado = sqlx::query_scalar(
        "SELECT (SELECT coalesce(sum(octet_length(i.dados)), 0) FROM anotacoes_imagens i \
                 WHERE EXISTS (SELECT 1 FROM anotacoes a \
                     WHERE strpos(a.conteudo, i.nome) > 0 OR strpos(a.capa, i.nome) > 0))::bigint \
             + (SELECT coalesce(sum(octet_length(h.dados)), 0) FROM imagens_home h \
                 WHERE EXISTS (SELECT 1 FROM ajustes j WHERE strpos(j.valor, h.nome) > 0))::bigint \
             + (SELECT coalesce(sum(octet_length(conteudo)), 0) FROM anotacoes)::bigint",
    )
    .fetch_one(pool)
    .await?;
    Ok(usado)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_copia_so_vale_para_a_mesma_conta() {
        let minha = etiqueta(7, "/arquivos/anotacoes/abc.png");
        let com = |valor: &str| {
            let mut cabecalhos = HeaderMap::new();
            cabecalhos.insert(header::IF_NONE_MATCH, HeaderValue::from_str(valor).unwrap());
            ja_tem(&cabecalhos, &minha)
        };
        assert!(com("\"7-abc.png\""));
        assert!(com("\"x\", W/\"7-abc.png\""));
        assert!(!com("\"8-abc.png\""));
        assert!(!com("\"17-abc.png\""));
        assert!(!com("*"));
        assert!(!ja_tem(&HeaderMap::new(), &minha));
    }

    #[test]
    fn cada_rota_tem_seu_limite() {
        assert_eq!(limite("/api/anotacoes/imagens"), LIMITE_DAS_IMAGENS);
        assert_eq!(limite("/api/imagens-home"), LIMITE_DAS_IMAGENS);
        assert_eq!(limite("/api/imagens-home/faltam"), LIMITE_DO_RESTO);
        assert_eq!(limite("/api/anotacoes/7"), LIMITE_DAS_NOTAS);
        assert_eq!(limite("/api/financas/lancamentos"), LIMITE_DO_RESTO);
    }
}
