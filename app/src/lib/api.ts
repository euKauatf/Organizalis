export const API_URL: string =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000";

// Agenda e Finanças já rodam na API em Rust (desktop/). Enquanto as outras áreas estão na
// API Python, essas rotas vão para esta URL.
export const API_AGENDA_URL: string =
  import.meta.env.VITE_API_AGENDA_URL ?? "http://localhost:8001";

const ROTAS_RUST = ["/api/agenda", "/api/financas"];

function urlDaRota(caminho: string): string {
  return (ROTAS_RUST.some((r) => caminho.startsWith(r)) ? API_AGENDA_URL : API_URL) + caminho;
}

type Metodo = "GET" | "POST" | "PUT" | "DELETE";

export class ApiError extends Error {}

export async function api<T = unknown>(
  caminho: string,
  opcoes: { method?: Metodo; body?: unknown } = {},
): Promise<T> {
  const { method = "GET", body } = opcoes;
  let res: Response;
  try {
    res = await fetch(urlDaRota(caminho), {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Não consegui conectar ao servidor. Confira se ele está ligado e tente de novo.",
    );
  }

  let dados: unknown = null;
  try {
    dados = await res.json();
  } catch {
  }

  if (!res.ok) {
    const d = dados as { detail?: unknown; erro?: string } | null;
    const msg =
      (typeof d?.detail === "string" && d.detail) || d?.erro || `A API respondeu com erro ${res.status}.`;
    throw new ApiError(msg);
  }

  if (dados && typeof dados === "object" && !Array.isArray(dados) && "erro" in dados) {
    throw new ApiError(String((dados as { erro: unknown }).erro));
  }
  return dados as T;
}

export function mensagemDeErro(e: unknown): string {
  return e instanceof Error ? e.message : "Algo deu errado.";
}
