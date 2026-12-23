import { useCallback, useEffect, useState } from "react";

const EVENTO = "brain:armazenamento";
const SEM_ESPACO = "Não deu para salvar: o navegador está sem espaço para isso.";

export function ler<T>(chave: string, padrao: T): T {
  try {
    const bruto = localStorage.getItem(chave);
    if (bruto === null) return padrao;
    const valor = JSON.parse(bruto);
    if (Array.isArray(padrao)) return (Array.isArray(valor) ? valor : padrao) as T;
    if (padrao && typeof padrao === "object" && valor && typeof valor === "object") {
      return { ...padrao, ...valor } as T;
    }
    return valor as T;
  } catch {
    return padrao;
  }
}

export function gravar<T>(chave: string, valor: T) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    throw new Error(SEM_ESPACO);
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: chave }));
}

export interface TextoSalvo {
  chave: string;
  texto: string | null;
}

export function lerTextos(chaves: string[]): TextoSalvo[] {
  return chaves.map((chave) => ({ chave, texto: localStorage.getItem(chave) }));
}

function trocarTextos(itens: TextoSalvo[]) {
  const crescimento = ({ chave, texto }: TextoSalvo) =>
    (texto?.length ?? 0) - (localStorage.getItem(chave)?.length ?? 0);
  const doQueEncolhe = itens
    .map((item) => ({ item, cresce: crescimento(item) }))
    .sort((a, b) => a.cresce - b.cresce);
  for (const { item } of doQueEncolhe) {
    if (item.texto === null) localStorage.removeItem(item.chave);
    else localStorage.setItem(item.chave, item.texto);
  }
}

export function gravarTextos(itens: TextoSalvo[]) {
  const antes = lerTextos(itens.map((item) => item.chave));
  try {
    trocarTextos(itens);
  } catch {
    trocarTextos(antes);
    throw new Error(SEM_ESPACO);
  }
  itens.forEach(({ chave }) => window.dispatchEvent(new CustomEvent(EVENTO, { detail: chave })));
}

export function useSalvo<T>(chave: string, padrao: T): [T, (novo: T | ((atual: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => ler(chave, padrao));

  useEffect(() => {
    const ouvir = (e: Event) => {
      if ((e as CustomEvent<string>).detail === chave) setValor(ler(chave, padrao));
    };
    const deOutraJanela = (e: StorageEvent) => {
      if (e.key === chave) setValor(ler(chave, padrao));
    };
    window.addEventListener(EVENTO, ouvir);
    window.addEventListener("storage", deOutraJanela);
    return () => {
      window.removeEventListener(EVENTO, ouvir);
      window.removeEventListener("storage", deOutraJanela);
    };
  }, [chave, padrao]);

  const definir = useCallback(
    (novo: T | ((atual: T) => T)) => {
      const atual = ler(chave, padrao);
      const proximo = typeof novo === "function" ? (novo as (a: T) => T)(atual) : novo;
      gravar(chave, proximo);
    },
    [chave, padrao],
  );

  return [valor, definir];
}
