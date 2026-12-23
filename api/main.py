from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from routers import financas, estudos, agenda, anotacoes

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://tauri.localhost"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"mensagem": "API do Organizalis está online! ☕"}

app.include_router(financas.router)
app.include_router(estudos.router)
app.include_router(agenda.router)
app.include_router(anotacoes.router)

anotacoes.PASTA_ENVIOS.mkdir(exist_ok=True)
app.mount("/arquivos", StaticFiles(directory=anotacoes.PASTA_ENVIOS), name="arquivos")