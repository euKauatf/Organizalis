use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

const TAMANHO_TRECHO: usize = 140;
const ANTES_DO_ACHADO: usize = 40;
const MARCAS_NO_MEIO_DA_PALAVRA: &[&str] = &[
    "a", "b", "code", "em", "i", "mark", "s", "strong", "sub", "sup", "u",
];

pub fn normalizar(texto: &str) -> Vec<char> {
    let junto = texto.split_whitespace().collect::<Vec<_>>().join(" ");
    junto.nfc().collect()
}

pub fn sem_acento(texto: &[char]) -> Vec<char> {
    texto.iter().map(|letra| letra_sem_acento(*letra)).collect()
}

fn letra_sem_acento(letra: char) -> char {
    let mut partes = std::iter::once(letra).nfd();
    let primeira = partes.next().unwrap_or(letra);
    let sinais: Vec<char> = partes.collect();
    let acentuada =
        !sinais.is_empty() && letra.is_alphabetic() && sinais.into_iter().all(is_combining_mark);
    let base = if acentuada { primeira } else { letra };
    base.to_lowercase().next().unwrap_or(base)
}

pub fn achar(texto: &[char], trecho: &[char]) -> Option<usize> {
    texto
        .windows(trecho.len().max(1))
        .position(|janela| janela == trecho)
}

pub fn recortar(texto: &[char], inicio: usize) -> String {
    let mut comeco = inicio.saturating_sub(ANTES_DO_ACHADO);
    if comeco > 0 {
        comeco = texto[comeco..inicio]
            .iter()
            .position(|letra| *letra == ' ')
            .map_or(inicio, |espaco| comeco + espaco + 1);
    }
    let fim = (comeco + TAMANHO_TRECHO).min(texto.len());
    let pedaco: String = texto[comeco..fim].iter().collect();
    format!(
        "{}{}{}",
        if comeco > 0 { "…" } else { "" },
        pedaco.trim(),
        if fim < texto.len() { "…" } else { "" }
    )
}

pub fn texto_do_html(html: &str) -> Vec<char> {
    let mut texto = String::with_capacity(html.len());
    let mut resto = html;
    while let Some(posicao) = resto.find('<') {
        texto.push_str(&decodificar(&resto[..posicao]));
        resto = &resto[posicao..];
        let Some(tamanho) = tamanho_da_marca(resto) else {
            texto.push('<');
            resto = &resto[1..];
            continue;
        };
        ler_marca(&resto[..tamanho], &mut texto);
        resto = &resto[tamanho..];
    }
    texto.push_str(&decodificar(resto));
    normalizar(&texto)
}

fn tamanho_da_marca(html: &str) -> Option<usize> {
    if html.starts_with("<!--") {
        return Some(html.find("-->").map_or(html.len(), |fim| fim + 3));
    }
    let depois = html[1..].trim_start_matches('/');
    let barras = html.len() - 1 - depois.len();
    let parece_marca = depois
        .starts_with(|letra: char| letra.is_ascii_alphabetic() || (barras == 0 && letra == '!'));
    if barras > 1 || !parece_marca {
        return None;
    }
    let mut aspas = None;
    for (posicao, letra) in html.char_indices() {
        match (aspas, letra) {
            (None, '>') => return Some(posicao + 1),
            (None, '"' | '\'') => aspas = Some(letra),
            (Some(aberta), _) if aberta == letra => aspas = None,
            _ => {}
        }
    }
    Some(html.len())
}

fn ler_marca(marca: &str, texto: &mut String) {
    if marca.starts_with("<!") {
        return;
    }
    let miolo = marca.trim_start_matches(['<', '/']).trim_end_matches('>');
    let fim_do_nome = miolo
        .find(|letra: char| letra.is_whitespace() || letra == '/')
        .unwrap_or(miolo.len());
    let nome = miolo[..fim_do_nome].to_ascii_lowercase();
    if !MARCAS_NO_MEIO_DA_PALAVRA.contains(&nome.as_str()) {
        texto.push(' ');
    }
    if !marca.starts_with("</")
        && let Some(formula) = atributo(&miolo[fim_do_nome..], "data-latex")
    {
        texto.push_str(&formula);
    }
}

fn atributo(atributos: &str, procurado: &str) -> Option<String> {
    let mut resto = atributos;
    loop {
        resto = resto.trim_start_matches(|letra: char| letra.is_whitespace() || letra == '/');
        if resto.is_empty() {
            return None;
        }
        let fim = resto
            .find(|letra: char| letra.is_whitespace() || letra == '=')
            .unwrap_or(resto.len());
        let nome = &resto[..fim];
        resto = resto[fim..].trim_start();
        let mut valor = "";
        if let Some(depois) = resto.strip_prefix('=') {
            let depois = depois.trim_start();
            (valor, resto) = match depois.chars().next() {
                Some(aspas @ ('"' | '\'')) => {
                    depois[1..].split_once(aspas).unwrap_or((&depois[1..], ""))
                }
                _ => depois.split_at(depois.find(char::is_whitespace).unwrap_or(depois.len())),
            };
        }
        if nome.eq_ignore_ascii_case(procurado) {
            return Some(decodificar(valor));
        }
    }
}

fn decodificar(texto: &str) -> String {
    let mut saida = String::with_capacity(texto.len());
    let mut resto = texto;
    while let Some(posicao) = resto.find('&') {
        saida.push_str(&resto[..posicao]);
        resto = &resto[posicao..];
        let achado = resto[1..]
            .find(';')
            .filter(|fim| *fim <= 10)
            .and_then(|fim| Some((entidade(&resto[1..=fim])?, fim + 2)));
        match achado {
            Some((letra, tamanho)) => {
                saida.push(letra);
                resto = &resto[tamanho..];
            }
            None => {
                saida.push('&');
                resto = &resto[1..];
            }
        }
    }
    saida.push_str(resto);
    saida
}

fn entidade(nome: &str) -> Option<char> {
    if let Some(numero) = nome.strip_prefix('#') {
        let codigo = match numero.strip_prefix(['x', 'X']) {
            Some(hexadecimal) => u32::from_str_radix(hexadecimal, 16).ok()?,
            None => numero.parse().ok()?,
        };
        return char::from_u32(codigo);
    }
    match nome {
        "amp" => Some('&'),
        "lt" => Some('<'),
        "gt" => Some('>'),
        "quot" => Some('"'),
        "apos" => Some('\''),
        "nbsp" => Some('\u{a0}'),
        _ => None,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn texto(html: &str) -> String {
        texto_do_html(html).into_iter().collect()
    }

    #[test]
    fn separa_blocos_e_mantem_a_palavra_com_negrito() {
        assert_eq!(
            texto("<p>Olá</p><p>mun<strong>do</strong></p>"),
            "Olá mundo"
        );
        assert_eq!(texto("<ul><li><p>um</p></li><li>dois</li></ul>"), "um dois");
        assert_eq!(texto("a<br>b<!-- nota --> c"), "a b c");
    }

    #[test]
    fn le_formula_e_entidades() {
        assert_eq!(
            texto(r#"<p>x</p><div data-latex="a &lt; b > c" data-type='block-math'></div>"#),
            "x a < b > c"
        );
        assert_eq!(
            texto("<p>A &amp;amp; B&nbsp;&#233; 1 < 2 & 3</p>"),
            "A &amp; B é 1 < 2 & 3"
        );
    }

    #[test]
    fn tira_acento_sem_mudar_o_tamanho() {
        let original: Vec<char> = "Ação ÉÑ ß 한 ™".chars().collect();
        let limpo = sem_acento(&original);
        assert_eq!(limpo.len(), original.len());
        assert_eq!(limpo.into_iter().collect::<String>(), "acao en ß 한 ™");
    }

    #[test]
    fn acha_e_recorta_em_volta() {
        let texto: Vec<char> = "abc def".chars().collect();
        assert_eq!(achar(&texto, &['d', 'e']), Some(4));
        assert_eq!(
            achar(
                &texto,
                &"texto maior que o outro".chars().collect::<Vec<_>>()
            ),
            None
        );
        let longo: Vec<char> = "palavra ".repeat(40).chars().collect();
        let trecho = recortar(&longo, 160);
        assert!(trecho.starts_with("…palavra") && trecho.ends_with('…'));
    }
}
