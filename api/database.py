import os

import psycopg2

import config


def get_db_connection():
    try:
        conn = psycopg2.connect(
            host="localhost",
            database="brain_db",
            user="postgres",
            password=os.environ.get("password"),
            port="5432"
        )
    except UnicodeDecodeError as e:
        # No Windows em português o PostgreSQL manda o erro em cp1252 e o psycopg2
        # quebra ao ler. Decodifica aqui para aparecer a mensagem real (ex.: senha errada).
        raise psycopg2.OperationalError(e.object.decode("cp1252", "replace")) from None
    return conn
