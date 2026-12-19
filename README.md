<h1 align=center>
🪐<br>
Organizalis
</h1>

<p align=center>
<img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white">
<img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB">
<img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white">
<img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white">
<img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white">
<img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
</p>

> [!NOTE]
> Organizalis é um app pessoal para organizar o dia a dia: agenda, finanças, anotações e estudos num só lugar. O nome vem de "organiza" + "-lis", relativo a organização. A ideia é que cada pessoa tenha o seu mundo, e o app ajude a deixá-lo em ordem.

<img src="docs/home.png">

---

## 🚧 Ajustes e Melhorias

O projeto ainda está em desenvolvimento, mas há muito por vir!

- [x] Tela inicial com agenda, finanças, anotações e estudos
- [x] Tema claro e escuro, cor de destaque e fonte escolhidos nas configurações
- [x] Abertura animada ao iniciar o app
- [x] Estudos de alemão com frases, lacunas e histórias geradas por IA
- [ ] Ajustar o layout mobile de todas as telas
- [ ] Revisar o fluxo de metas, gastos fixos e regras no financeiro
- [ ] Adicionar testes automatizados para o backend

## 🚀 Guia de Páginas

- **Hoje:** o resumo do dia, com as tarefas de hoje, as próximas da semana e o saldo do mês.
- **Agenda:** tarefas organizadas por dia, com visão de mês e lista das próximas.
- **Finanças:** transações, metas, gastos fixos, resumo mensal e regras de divisão do salário.
- **Anotações:** notas com hierarquia, para organizar conteúdo dentro de outros itens.
- **Estudos:** vocabulário, gramática e a área de alemão, com exercícios gerados pela IA.
- **Configurações:** tema, cor de destaque e fonte dos títulos. Na Home, o botão "Personalizar" muda a organização dos blocos.

---

## 🛠️ Como rodar

Pré-requisitos: Python, Node.js e PostgreSQL rodando em `localhost:5432` com um banco chamado `brain_db`.

Crie o arquivo `api/.env` com as variáveis abaixo. Ele não vai para o Git.

```text
password=SENHA_DO_BANCO
GEMINI_API_KEY=SUA_CHAVE_DO_GEMINI
```

Backend, a partir de `api/`:

```powershell
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Frontend, a partir de `app/`:

```powershell
npm install
npm run dev
```

- API em `http://localhost:8000`, com documentação em `http://localhost:8000/docs`.
- App em `http://localhost:5173`.

---

## 📂 Estrutura do Projeto

```text
KaBrain/
├── api/
|   ├── routers/
|   |   ├── agenda.py
|   |   ├── anotacoes.py
|   |   ├── estudos.py
|   |   └── financas.py
|   ├── config.py
|   ├── database.py
|   ├── ia.py
|   ├── main.py
|   └── requirements.txt
├── app/
|   ├── public/
|   ├── src/
|   |   ├── components/
|   |   ├── lib/
|   |   ├── pages/
|   |   ├── App.tsx
|   |   └── main.tsx
|   ├── index.html
|   └── vite.config.ts
├── docs/
├── marca/
└── README.md
```

---

## 👤 Autor

Feito por [euKauatf](https://github.com/euKauatf).
