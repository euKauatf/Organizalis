import { api } from "../../lib/api";
import { comprimirImagem } from "../../lib/imagem";

function lerComoEndereco(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("Não consegui abrir essa imagem."));
    leitor.readAsDataURL(arquivo);
  });
}

export function imagensDe(lista: FileList | null | undefined): File[] {
  return Array.from(lista ?? []).filter((f) => f.type.startsWith("image/"));
}

export function nomeSemExtensao(nome: string): string {
  return nome.replace(/\.[^.]+$/, "");
}

export async function enviarImagem(arquivo: File): Promise<string> {
  const dados = arquivo.type === "image/gif" ? await lerComoEndereco(arquivo) : await comprimirImagem(arquivo, 1600);
  const { url } = await api<{ url: string }>("/api/anotacoes/imagens", { method: "POST", body: { dados } });
  return url;
}
