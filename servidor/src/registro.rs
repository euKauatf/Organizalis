use log::{LevelFilter, Log, Metadata, Record};

struct Registro;

static REGISTRO: Registro = Registro;

impl Log for Registro {
    fn enabled(&self, _: &Metadata) -> bool {
        true
    }

    fn log(&self, item: &Record) {
        // As consultas e os dados que elas levam não podem ir para o registro.
        if !item.target().starts_with("sqlx::query") {
            eprintln!("{} {}: {}", item.level(), item.target(), item.args());
        }
    }

    fn flush(&self) {}
}

pub fn iniciar() {
    if log::set_logger(&REGISTRO).is_ok() {
        log::set_max_level(LevelFilter::Info);
    }
}
