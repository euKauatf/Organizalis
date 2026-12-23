use chrono::{DateTime, FixedOffset, NaiveDate, NaiveDateTime, TimeZone, Utc};

const HORAS_DE_BRASILIA: i32 = -3;

/// O servidor fica em UTC, onde das 21h à meia-noite já seria amanhã.
pub fn de_brasilia() -> FixedOffset {
    FixedOffset::east_opt(HORAS_DE_BRASILIA * 3600).expect("fuso válido")
}

pub fn em_brasilia<F: TimeZone>(momento: &DateTime<F>) -> DateTime<FixedOffset> {
    momento.with_timezone(&de_brasilia())
}

pub fn agora() -> NaiveDateTime {
    em_brasilia(&Utc::now()).naive_local()
}

pub fn hoje() -> NaiveDate {
    agora().date()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_noite_de_brasilia_ainda_e_hoje() {
        let noite = Utc.with_ymd_and_hms(2026, 12, 24, 2, 59, 0).unwrap();
        let virou = Utc.with_ymd_and_hms(2026, 12, 24, 3, 0, 0).unwrap();
        let dia = |momento| em_brasilia(&momento).date_naive().to_string();
        assert_eq!(dia(noite), "2026-12-23");
        assert_eq!(dia(virou), "2026-12-24");
    }

    #[test]
    fn ninguem_usa_a_hora_do_computador() {
        fn conferir(pasta: &std::path::Path) {
            for item in std::fs::read_dir(pasta).unwrap() {
                let caminho = item.unwrap().path();
                if caminho.is_dir() {
                    conferir(&caminho);
                } else {
                    let texto = std::fs::read_to_string(&caminho).unwrap();
                    let proibido = concat!("Local", "::now");
                    assert!(!texto.contains(proibido), "{}", caminho.display());
                }
            }
        }
        conferir(std::path::Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/src")));
    }
}
