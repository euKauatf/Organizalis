import { invoke, isTauri } from "@tauri-apps/api/core";

const ACEITOS = ["http:", "https:", "mailto:", "tel:"];

/** O app desktop ignora links que abririam outra janela, por isso pede ao Rust. */
export async function abrirEndereco(texto: string): Promise<void> {
  const endereco = URL.canParse(texto) ? new URL(texto) : null;
  if (!endereco || !ACEITOS.includes(endereco.protocol)) throw new Error("Esse endereço não pode ser aberto.");
  if (!isTauri()) {
    window.open(endereco.href, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    await invoke("abrir_endereco", { endereco: endereco.href });
  } catch (erro) {
    throw new Error("Não consegui abrir esse endereço.", { cause: erro });
  }
}
