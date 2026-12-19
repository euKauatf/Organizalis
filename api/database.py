import os

import psycopg2

import config


def get_db_connection():
    conn = psycopg2.connect(
        host="localhost",
        database="brain_db",
        user="postgres",
        password=os.environ.get("password"),
        port="5432"
    )
    return conn
