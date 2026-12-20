import { useCallback, useEffect, useState } from "react";

const EVENTO = "brain:armazenamento";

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
    throw new Error("Não deu para salvar: o navegador está sem espaço para isso.");
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: chave }));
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
