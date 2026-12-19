"""Aplica os arquivos .sql de api/migracoes/ em ordem alfabética.

Uso, a partir de api\\ com o venv ativado:  python migrar.py

Cada arquivo precisa poder rodar mais de uma vez (use IF NOT EXISTS),
porque o script sempre aplica todos.
"""
from pathlib import Path

from database import get_db_connection


def main():
    pasta = Path(__file__).with_name("migracoes")
    conn = get_db_connection()
    cursor = conn.cursor()
    for arquivo in sorted(pasta.glob("*.sql")):
        print(f"Aplicando {arquivo.name}...")
        cursor.execute(arquivo.read_text(encoding="utf-8"))
    conn.commit()
    cursor.close()
    conn.close()
    print("Pronto.")


if __name__ == "__main__":
    main()
