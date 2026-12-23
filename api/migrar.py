"""As migrações agora são aplicadas pelo próprio Organizalis.

Ao abrir, o app aplica o que falta de api/migracoes/ e registra na tabela `migracoes`
(desktop/src-tauri/src/api/estrutura.rs). Este script só avisa, para ninguém aplicar por fora
do registro.
"""

if __name__ == "__main__":
    print("Nada foi feito. Abra o Organizalis: ele aplica sozinho as migrações que faltam.")
