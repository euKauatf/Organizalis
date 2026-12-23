"""Copia as imagens de api/envios/anotacoes/ para a tabela anotacoes_imagens.

Uso, a partir de api\\ com o venv ativado, depois de abrir o Organizalis uma vez:  python levar_imagens.py

Pode rodar mais de uma vez: o que já está no banco não muda, e os arquivos continuam na pasta.
"""
import re
from pathlib import Path

from database import get_db_connection

TIPOS = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}
NOME_VALIDO = re.compile(r"[0-9a-f]{32}\.(jpg|png|webp|gif)")


def main():
    pasta = Path(__file__).with_name("envios") / "anotacoes"
    conn = get_db_connection()
    cursor = conn.cursor()
    levadas = 0
    for arquivo in sorted(pasta.glob("*")):
        achado = NOME_VALIDO.fullmatch(arquivo.name)
        if not achado:
            print(f"Pulei {arquivo.name}: não é uma imagem das anotações.")
            continue
        dados = arquivo.read_bytes()
        cursor.execute(
            "INSERT INTO anotacoes_imagens (nome, tipo, dados) VALUES (%s, %s, %s) ON CONFLICT (nome) DO NOTHING;",
            (arquivo.name, TIPOS[achado.group(1)], dados),
        )
        levadas += cursor.rowcount
        cursor.execute("SELECT dados FROM anotacoes_imagens WHERE nome = %s;", (arquivo.name,))
        if bytes(cursor.fetchone()[0]) != dados:
            raise SystemExit(f"{arquivo.name} está diferente no banco. Nada foi gravado.")
    conn.commit()
    cursor.close()
    conn.close()
    print(f"Imagens novas no banco: {levadas}.")


if __name__ == "__main__":
    main()
