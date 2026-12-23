use std::net::IpAddr;

use axum::http::StatusCode;
use nucleo::comum::ErroApi;
use sqlx::PgPool;

use crate::codigo;

struct Limite {
    chave: String,
    livres: i32,
    espera_maxima: f64,
}

/// Tentativas de senha contadas por conta e por endereço, com espera crescente.
pub struct Tentativa {
    ip: Limite,
    conta_no_ip: Limite,
    conta: Limite,
    limites: usize,
}

impl Tentativa {
    pub fn nova(email: &str, ip: IpAddr) -> Self {
        // O texto digitado pode ser qualquer coisa, até uma senha no campo errado.
        let conta = codigo::resumo(email)[..16]
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        Self {
            ip: Limite {
                chave: format!("ip {}", rede(ip, 3)),
                livres: 20,
                espera_maxima: 900.0,
            },
            conta_no_ip: Limite {
                chave: format!("conta {conta} ip {}", rede(ip, 4)),
                livres: 5,
                espera_maxima: 900.0,
            },
            // Espera curta: um estranho não pode trancar a conta de alguém.
            conta: Limite {
                chave: format!("conta {conta}"),
                livres: 50,
                espera_maxima: 30.0,
            },
            limites: 3,
        }
    }

    /// Quem já entrou não espera por causa de estranhos tentando a mesma conta.
    pub fn com_sessao(email: &str, ip: IpAddr) -> Self {
        Self {
            limites: 2,
            ..Self::nova(email, ip)
        }
    }

    /// Conta a tentativa antes de conferir a senha, para pedidos ao mesmo tempo não escaparem.
    /// Se um limite barrar, nenhum deles conta.
    pub async fn contar(&self, pool: &PgPool) -> Result<(), ErroApi> {
        sqlx::query("DELETE FROM tentativas WHERE ultima < now() - interval '1 day'")
            .execute(pool)
            .await?;
        let mut transacao = pool.begin().await?;
        for limite in [&self.ip, &self.conta_no_ip, &self.conta]
            .into_iter()
            .take(self.limites)
        {
            let livre = sqlx::query(
                "INSERT INTO tentativas AS t (chave, falhas) VALUES ($1, 1) \
                 ON CONFLICT (chave) DO UPDATE SET \
                     falhas = LEAST(t.falhas, 1000) + 1, \
                     ultima = now(), \
                     livre_em = now() + make_interval(secs => \
                         CASE WHEN t.falhas + 1 < $2 THEN 0 \
                              ELSE LEAST($3, 5 * power(2, LEAST(t.falhas + 1 - $2, 20))) END) \
                 WHERE t.livre_em <= clock_timestamp()",
            )
            .bind(&limite.chave)
            .bind(limite.livres)
            .bind(limite.espera_maxima)
            .execute(&mut *transacao)
            .await?
            .rows_affected()
                > 0;
            if !livre {
                return Err(ErroApi::com(
                    StatusCode::TOO_MANY_REQUESTS,
                    "Foram muitas tentativas. Espere um pouco e tente de novo.",
                ));
            }
        }
        transacao.commit().await?;
        Ok(())
    }

    pub async fn acertou(&self, pool: &PgPool) -> Result<(), ErroApi> {
        sqlx::query("DELETE FROM tentativas WHERE chave IN ($1, $2)")
            .bind(&self.conta_no_ip.chave)
            .bind(&self.conta.chave)
            .execute(pool)
            .await?;
        sqlx::query(
            "UPDATE tentativas SET falhas = GREATEST(falhas - 1, 0), livre_em = now() WHERE chave = $1",
        )
        .bind(&self.ip.chave)
        .execute(pool)
        .await?;
        Ok(())
    }
}

/// Em IPv6 cada pessoa recebe uma faixa inteira, então conta a faixa: /48 com 3 grupos e
/// /64 com 4.
fn rede(ip: IpAddr, grupos: usize) -> String {
    match ip.to_canonical() {
        IpAddr::V4(ip) => ip.to_string(),
        IpAddr::V6(ip) => ip.segments()[..grupos]
            .iter()
            .map(|grupo| format!("{grupo:x}:"))
            .collect(),
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_faixa_do_ipv6_conta_como_uma_pessoa() {
        let de = |texto: &str| rede(texto.parse().unwrap(), 4);
        assert_eq!(de("2001:db8:1:2::1"), de("2001:db8:1:2:ffff::9"));
        assert_ne!(de("2001:db8:1:2::1"), de("2001:db8:1:3::1"));
        let larga = |texto: &str| rede(texto.parse().unwrap(), 3);
        assert_eq!(larga("2001:db8:1:2::1"), larga("2001:db8:1:3::1"));
        assert_eq!(de("::ffff:10.0.0.1"), de("10.0.0.1"));
    }
}
