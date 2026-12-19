import os

from google import genai

import config

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
MODELO_IA = os.environ.get("GEMINI_MODELO", "gemini-3.5-flash-lite")
