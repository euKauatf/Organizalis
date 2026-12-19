export const API_URL: string =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000";

type Metodo = "GET" | "POST" | "PUT" | "DELETE";

export class ApiError extends Error {}

export async function api<T = unknown>(
  caminho: string,
  opcoes: { method?: Metodo; body?: unknown } = {},
): Promise<T> {
  const { method = "GET", body } = opcoes;
  let res: Response;
  try {
    res = await fetch(API_URL + caminho, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      `Sem conexão com a API em ${API_URL}. Confira se o servidor Python está rodando.`,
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
