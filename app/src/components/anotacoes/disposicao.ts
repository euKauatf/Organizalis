import { api } from "../../lib/api";
import type { ItemAnotacao, TipoAnotacao } from "../../lib/types";

const TAMANHO_PADRAO: Record<TipoAnotacao, [number, number]> = {
  pasta: [4, 3],
  arquivo: [4, 4],
  texto: [4, 3],
  imagem: [4, 4],
};

export function tamanho(item: ItemAnotacao): [number, number] {
  const [cs, rs] = TAMANHO_PADRAO[item.tipo];
  return [item.largura ?? cs, item.altura ?? rs];
}

export function ordenar(itens: ItemAnotacao[]): ItemAnotacao[] {
  const fim = Number.MAX_SAFE_INTEGER;
  return [...itens].sort((a, b) => (a.ordem ?? fim) - (b.ordem ?? fim) || a.id - b.id);
}

export function numerar(lista: ItemAnotacao[]): ItemAnotacao[] {
  return lista.map((item, ordem) => {
    const [largura, altura] = tamanho(item);
    return { ...item, ordem, largura, altura };
  });
}

let fila: Promise<boolean> = Promise.resolve(true);
const pedidos = new Map<number | null, number>();

export function gravarDisposicao(pasta: number | null, itens: ItemAnotacao[]): Promise<boolean> {
  const meu = (pedidos.get(pasta) ?? 0) + 1;
  pedidos.set(pasta, meu);
  const enviar = async () => {
    const superado = () => pedidos.get(pasta) !== meu;
    if (superado()) return false;
    try {
      await api("/api/anotacoes/disposicao", {
        method: "PUT",
        body: { itens: itens.map(({ id, ordem, largura, altura }) => ({ id, ordem, largura, altura })) },
      });
      return true;
    } catch (erro) {
      if (superado()) return false;
      throw erro;
    }
  };
  fila = fila.then(enviar, enviar);
  return fila;
}

export async function devolverAoLugar(item: ItemAnotacao, seguintes: number[]): Promise<void> {
  await api(`/api/anotacoes/${item.id}`);
  await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { parent_id: item.parent_id } });
  const endereco = item.parent_id ? `/api/anotacoes?parent_id=${item.parent_id}` : "/api/anotacoes";
  const irmaos = ordenar(await api<ItemAnotacao[]>(endereco)).filter((i) => i.id !== item.id);
  const seguinte = seguintes.find((id) => irmaos.some((i) => i.id === id));
  const lugar = seguinte
    ? irmaos.findIndex((i) => i.id === seguinte)
    : irmaos.findIndex((i) => item.ordem != null && (i.ordem ?? Infinity) > item.ordem);
  irmaos.splice(lugar < 0 ? irmaos.length : lugar, 0, item);
  await gravarDisposicao(item.parent_id, numerar(irmaos));
}
