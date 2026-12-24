use chrono::{Datelike, Duration, NaiveDate};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Frequencia {
    Diaria,
    Semanal,
    Mensal,
    Anual,
}

impl Frequencia {
    pub fn como_texto(self) -> &'static str {
        match self {
            Self::Diaria => "diaria",
            Self::Semanal => "semanal",
            Self::Mensal => "mensal",
            Self::Anual => "anual",
        }
    }

    pub fn do_texto(texto: &str) -> Self {
        match texto {
            "diaria" => Self::Diaria,
            "semanal" => Self::Semanal,
            "mensal" => Self::Mensal,
            _ => Self::Anual,
        }
    }

    /// Diária e semanal pulam o que passou. Mensal e anual vêm uma a uma, para uma conta não sumir.
    pub fn pula_perdidas(self) -> bool {
        matches!(self, Self::Diaria | Self::Semanal)
    }

    pub fn pelo_dia_do_mes(self) -> bool {
        !self.pula_perdidas()
    }
}

/// Quando uma série cai. As datas saem sempre daqui, nunca do compromisso anterior.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Regra {
    pub frequencia: Frequencia,
    pub intervalo: i16,
    /// Domingo é 0. Só vale na semanal.
    pub dias_semana: Vec<i16>,
    /// O dia pedido na mensal e na anual: 31 continua 31 mesmo depois de fevereiro.
    pub dia_mes: i16,
    pub inicio: NaiveDate,
    pub fim: Option<NaiveDate>,
}

pub fn dia_da_semana(data: NaiveDate) -> i16 {
    data.weekday().num_days_from_sunday() as i16
}

/// A semana do intervalo vai de domingo a sábado, como o calendário mostra por padrão.
fn domingo(data: NaiveDate) -> NaiveDate {
    data - Duration::days(i64::from(dia_da_semana(data)))
}

fn mes_corrido(data: NaiveDate) -> i32 {
    data.year() * 12 + data.month0() as i32
}

/// O dia pedido naquele mês, ou o último dia quando o mês é mais curto.
fn dia_no_mes(mes: i32, dia: i16) -> Option<NaiveDate> {
    let primeiro = NaiveDate::from_ymd_opt(mes.div_euclid(12), mes.rem_euclid(12) as u32 + 1, 1)?;
    (1..=dia.clamp(1, 31) as u32)
        .rev()
        .find_map(|dia| primeiro.with_day(dia))
}

impl Regra {
    /// A primeira data da série no dia pedido ou depois dele.
    pub fn a_partir_de(&self, alvo: NaiveDate) -> Option<NaiveDate> {
        let alvo = alvo.max(self.inicio);
        let passo = i64::from(self.intervalo.max(1));
        let data = match self.frequencia {
            Frequencia::Diaria => {
                let vezes = ((alvo - self.inicio).num_days() + passo - 1) / passo;
                self.inicio
                    .checked_add_signed(Duration::days(vezes * passo))?
            }
            Frequencia::Semanal => {
                let base = domingo(self.inicio);
                (0..7 * (passo + 1))
                    .filter_map(|dias| alvo.checked_add_signed(Duration::days(dias)))
                    .find(|data| {
                        let semanas = (domingo(*data) - base).num_days() / 7;
                        semanas % passo == 0 && self.dias_semana.contains(&dia_da_semana(*data))
                    })?
            }
            Frequencia::Mensal => self.por_meses(alvo, passo as i32)?,
            Frequencia::Anual => self.por_meses(alvo, passo as i32 * 12)?,
        };
        self.fim.is_none_or(|fim| data <= fim).then_some(data)
    }

    fn por_meses(&self, alvo: NaiveDate, passo: i32) -> Option<NaiveDate> {
        let base = mes_corrido(self.inicio);
        let vezes = (mes_corrido(alvo) - base) / passo;
        (vezes..=vezes + 1)
            .filter_map(|vez| dia_no_mes(base + vez * passo, self.dia_mes))
            .find(|data| *data >= alvo)
    }

    pub fn mesmo_padrao(&self, outra: &Self) -> bool {
        self.frequencia == outra.frequencia
            && self.intervalo == outra.intervalo
            && self.dias_semana == outra.dias_semana
    }

    pub fn contem(&self, data: NaiveDate) -> bool {
        data >= self.inicio && self.a_partir_de(data) == Some(data)
    }

    pub fn entre(&self, de: NaiveDate, ate: NaiveDate) -> impl Iterator<Item = NaiveDate> + '_ {
        std::iter::successors(self.a_partir_de(de), |data| {
            self.a_partir_de(data.succ_opt()?)
        })
        .take_while(move |data| *data <= ate)
    }

    /// A mesma repetição quando a data que caía em `antes` passa a cair em `depois`.
    pub fn deslocada(&self, antes: NaiveDate, depois: NaiveDate) -> Self {
        let mut dias: Vec<i16> = self
            .dias_semana
            .iter()
            .map(|dia| {
                if *dia == dia_da_semana(antes) {
                    dia_da_semana(depois)
                } else {
                    *dia
                }
            })
            .collect();
        dias.sort_unstable();
        dias.dedup();
        Self {
            dias_semana: dias,
            dia_mes: depois.day() as i16,
            inicio: depois,
            ..self.clone()
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn data(texto: &str) -> NaiveDate {
        texto.parse().unwrap()
    }

    fn regra(frequencia: Frequencia, inicio: &str) -> Regra {
        let inicio = data(inicio);
        Regra {
            frequencia,
            intervalo: 1,
            dias_semana: vec![dia_da_semana(inicio)],
            dia_mes: inicio.day() as i16,
            inicio,
            fim: None,
        }
    }

    fn primeiras(regra: &Regra, quantas: usize) -> Vec<String> {
        regra
            .entre(regra.inicio, data("2100-01-01"))
            .take(quantas)
            .map(|data| data.to_string())
            .collect()
    }

    #[test]
    fn o_dia_31_volta_depois_de_um_mes_curto() {
        assert_eq!(
            primeiras(&regra(Frequencia::Mensal, "2026-12-31"), 6),
            [
                "2026-12-31",
                "2027-01-31",
                "2027-02-28",
                "2027-03-31",
                "2027-04-30",
                "2027-05-31"
            ]
        );
    }

    #[test]
    fn serie_que_comeca_no_mes_curto_guarda_o_dia_pedido() {
        let mut mensal = regra(Frequencia::Mensal, "2027-02-28");
        mensal.dia_mes = 31;
        assert_eq!(
            primeiras(&mensal, 3),
            ["2027-02-28", "2027-03-31", "2027-04-30"]
        );
    }

    #[test]
    fn o_29_de_fevereiro_volta_no_ano_bissexto() {
        assert_eq!(
            primeiras(&regra(Frequencia::Anual, "2028-02-29"), 5),
            [
                "2028-02-29",
                "2029-02-28",
                "2030-02-28",
                "2031-02-28",
                "2032-02-29"
            ]
        );
    }

    #[test]
    fn diaria_e_semanal_viram_o_ano() {
        assert_eq!(
            primeiras(&regra(Frequencia::Diaria, "2026-12-31"), 2),
            ["2026-12-31", "2027-01-01"]
        );
        assert_eq!(
            primeiras(&regra(Frequencia::Semanal, "2026-12-28"), 2),
            ["2026-12-28", "2027-01-04"]
        );
    }

    #[test]
    fn depois_de_um_atraso_cai_na_proxima_data_da_regra() {
        let semanal = regra(Frequencia::Semanal, "2026-11-30");
        assert_eq!(
            semanal.a_partir_de(data("2026-12-24")),
            Some(data("2026-12-28"))
        );
        assert_eq!(
            semanal.a_partir_de(data("2026-12-28")),
            Some(data("2026-12-28"))
        );
        let mut a_cada_tres = regra(Frequencia::Diaria, "2026-12-01");
        a_cada_tres.intervalo = 3;
        assert_eq!(
            a_cada_tres.a_partir_de(data("2026-12-24")),
            Some(data("2026-12-25"))
        );
    }

    #[test]
    fn intervalo_dias_e_fim() {
        let mut quinzenal = regra(Frequencia::Semanal, "2026-12-23");
        quinzenal.intervalo = 2;
        quinzenal.dias_semana = vec![1, 3];
        quinzenal.fim = Some(data("2027-01-20"));
        assert_eq!(
            primeiras(&quinzenal, 9),
            [
                "2026-12-23",
                "2027-01-04",
                "2027-01-06",
                "2027-01-18",
                "2027-01-20"
            ]
        );
        assert!(quinzenal.contem(data("2027-01-04")));
        assert!(!quinzenal.contem(data("2026-12-21")));
        assert!(!quinzenal.contem(data("2026-12-28")));
        assert!(!quinzenal.contem(data("2027-02-01")));
    }

    #[test]
    fn de_duas_em_duas_semanas_o_domingo_abre_a_semana() {
        let mut quinzenal = regra(Frequencia::Semanal, "2026-12-27");
        quinzenal.intervalo = 2;
        quinzenal.dias_semana = vec![0, 3];
        assert_eq!(
            primeiras(&quinzenal, 4),
            ["2026-12-27", "2026-12-30", "2027-01-10", "2027-01-13"]
        );
    }

    #[test]
    fn deslocar_troca_so_o_dia_que_mudou() {
        let mut semanal = regra(Frequencia::Semanal, "2026-12-21");
        semanal.dias_semana = vec![1, 3];
        let nova = semanal.deslocada(data("2026-12-28"), data("2026-12-29"));
        assert_eq!(
            primeiras(&nova, 3),
            ["2026-12-29", "2026-12-30", "2027-01-05"]
        );
        let mensal = regra(Frequencia::Mensal, "2026-12-10")
            .deslocada(data("2027-01-10"), data("2027-01-31"));
        assert_eq!(primeiras(&mensal, 2), ["2027-01-31", "2027-02-28"]);
    }
}
