use nucleo::{comum::ErroApi, criar_pool, estrutura::criar_conta};
use sqlx::{Executor, FromRow, PgPool};

use crate::{app::App, codigo::Resumo, contas::LINK_VENCIDO, leitor};

const FALHOU: &str = "Não consegui criar a conta. Tente de novo em alguns minutos.";

pub struct Criada {
    pub id: i32,
    pub dono: bool,
}

#[derive(FromRow)]
struct Convite {
    id: i32,
    dono: bool,
    banco: Option<String>,
}

struct Pessoa<'a> {
    email: &'a str,
    nome: &'a str,
    senha: &'a str,
}

/// Usa o convite e cria a conta com um banco só dela.
pub async fn criar(
    app: &App,
    codigo: Resumo,
    email: &str,
    nome: &str,
    senha: &str,
) -> Result<Criada, ErroApi> {
    let pool = app.contas().await?;
    let banco = sortear_nome()?;
    // Reservado por 10 minutos, para dois envios ao mesmo tempo não criarem duas contas. Um
    // banco de uma tentativa que caiu no meio fica anotado e é apagado na seguinte.
    let mut transacao = pool.begin().await?;
    let convite: Convite = sqlx::query_as(
        "SELECT id, dono, banco FROM convites \
         WHERE codigo = $1 AND usado_em IS NULL AND vence_em > now() \
             AND (em_uso_desde IS NULL OR em_uso_desde < now() - interval '10 minutes') \
         FOR UPDATE",
    )
    .bind(codigo)
    .fetch_optional(&mut *transacao)
    .await?
    .ok_or_else(|| ErroApi::conflito("Este convite já está sendo usado. Espere um pouco."))?;
    sqlx::query("UPDATE convites SET em_uso_desde = now(), banco = $1 WHERE id = $2")
        .bind(&banco)
        .bind(convite.id)
        .execute(&mut *transacao)
        .await?;
    transacao.commit().await?;

    if let Some(sobra) = &convite.banco {
        apagar_banco(pool, sobra).await;
    }
    let pessoa = Pessoa { email, nome, senha };
    match montar(app, pool, &convite, &banco, pessoa).await {
        Ok(id) => Ok(Criada {
            id,
            dono: convite.dono,
        }),
        Err(erro) => {
            if apagar_banco(pool, &banco).await {
                sqlx::query(
                    "UPDATE convites SET em_uso_desde = NULL, banco = NULL \
                     WHERE id = $1 AND banco = $2",
                )
                .bind(convite.id)
                .bind(&banco)
                .execute(pool)
                .await?;
            }
            Err(erro)
        }
    }
}

async fn montar(
    app: &App,
    pool: &PgPool,
    convite: &Convite,
    banco: &str,
    pessoa: Pessoa<'_>,
) -> Result<i32, ErroApi> {
    let falhou = |erro: sqlx::Error| {
        log::error!("não consegui criar o banco da conta: {erro}");
        ErroApi::interno(FALHOU)
    };
    pool.execute(format!("CREATE DATABASE {banco} TEMPLATE template0 ENCODING 'UTF8'").as_str())
        .await
        .map_err(falhou)?;
    pool.execute(format!("REVOKE ALL ON DATABASE {banco} FROM PUBLIC").as_str())
        .await
        .map_err(falhou)?;
    let dela = criar_pool(&app.dados().conexao(banco), 1);
    let pronta = async {
        criar_conta(&dela).await?;
        leitor::liberar_se_existe(&mut *dela.acquire().await?).await
    }
    .await;
    dela.close().await;
    pronta?;

    let mut transacao = pool.begin().await?;
    let usado = sqlx::query(
        "UPDATE convites SET usado_em = now() \
         WHERE id = $1 AND banco = $2 AND vence_em > now()",
    )
    .bind(convite.id)
    .bind(banco)
    .execute(&mut *transacao)
    .await?
    .rows_affected();
    if usado == 0 {
        return Err(ErroApi::ruim(LINK_VENCIDO));
    }
    let id: Option<i32> = sqlx::query_scalar(
        "INSERT INTO contas (email, nome, senha, banco, dono) VALUES ($1, $2, $3, $4, $5) \
         ON CONFLICT (email) DO NOTHING RETURNING id",
    )
    .bind(pessoa.email)
    .bind(pessoa.nome)
    .bind(pessoa.senha)
    .bind(banco)
    .bind(convite.dono)
    .fetch_optional(&mut *transacao)
    .await?;
    let id = id.ok_or_else(|| ErroApi::conflito("Já existe uma conta com esse e-mail."))?;
    transacao.commit().await?;
    Ok(id)
}

fn sortear_nome() -> Result<String, ErroApi> {
    let mut bytes = [0u8; 8];
    getrandom::fill(&mut bytes).map_err(|_| ErroApi::interno(FALHOU))?;
    Ok(format!("conta_{:016x}", u64::from_be_bytes(bytes)))
}

/// Só apaga banco que nenhuma conta usa.
async fn apagar_banco(pool: &PgPool, banco: &str) -> bool {
    let apagar = async {
        let em_uso: bool =
            sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM contas WHERE banco = $1)")
                .bind(banco)
                .fetch_one(pool)
                .await?;
        if !em_uso {
            pool.execute(format!("DROP DATABASE IF EXISTS {banco} WITH (FORCE)").as_str())
                .await?;
        }
        Ok::<_, sqlx::Error>(())
    };
    apagar
        .await
        .inspect_err(|erro| log::error!("não consegui apagar o banco {banco}: {erro}"))
        .is_ok()
}
