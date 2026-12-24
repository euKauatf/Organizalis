import { useCallback, useEffect, useState } from "react";
import { contaTrocou, noAparelho } from "./conta";

const EVENTO = "brain:armazenamento";
const SEM_ESPACO = "Não deu para salvar: o navegador está sem espaço para isso.";

/** Ajustes que acompanham a pessoa. As mesmas chaves de `nucleo/src/ajustes.rs`. */
export const AJUSTES_DO_BANCO = [
  "brain-prefs",
  "organizalis-temas",
  "brain-layout",
  "brain-verso",
  "brain-verso-orientacao",
  "financas:modo",
  "agenda:preferencias",
];
export const EVENTO_PENDENCIA = "organizalis:pendencia";

const local = {
  ler: (chave: string) => localStorage.getItem(noAparelho(chave)),
  gravar: (chave: string, texto: string | null) => {
    if (texto === null) localStorage.removeItem(noAparelho(chave));
    else localStorage.setItem(noAparelho(chave), texto);
  },
};

function avisar(chave: string) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: chave }));
}

export function ler<T>(chave: string, padrao: T): T {
  try {
    const bruto = local.ler(chave);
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
  gravarTextos([{ chave, texto: JSON.stringify(valor) }]);
}

export interface TextoSalvo {
  chave: string;
  texto: string | null;
}

export function lerTextos(chaves: string[]): TextoSalvo[] {
  return chaves.map((chave) => ({ chave, texto: local.ler(chave) }));
}

function trocarTextos(itens: TextoSalvo[]) {
  const crescimento = ({ chave, texto }: TextoSalvo) => (texto?.length ?? 0) - (local.ler(chave)?.length ?? 0);
  const doQueEncolhe = itens
    .map((item) => ({ item, cresce: crescimento(item) }))
    .sort((a, b) => a.cresce - b.cresce);
  for (const { item } of doQueEncolhe) local.gravar(item.chave, item.texto);
}

function trocarOuVoltar(itens: TextoSalvo[]) {
  const antes = lerTextos(itens.map((item) => item.chave));
  try {
    trocarTextos(itens);
  } catch {
    trocarTextos(antes);
    throw new Error(SEM_ESPACO);
  }
}

export function gravarTextos(itens: TextoSalvo[]) {
  if (contaTrocou()) return;
  const mudaram = itens.filter(({ chave, texto }) => AJUSTES_DO_BANCO.includes(chave) && local.ler(chave) !== texto);
  const pendencias = mudaram.map(({ chave }) => ({
    chave: chavePendente(chave),
    texto: String(horaNova(chave)),
  }));
  trocarOuVoltar([...itens, ...pendencias]);
  itens.forEach(({ chave }) => avisar(chave));
  if (pendencias.length) window.dispatchEvent(new Event(EVENTO_PENDENCIA));
}

const chavePendente = (chave: string) => `organizalis-pendente:${chave}`;
const chaveVista = (chave: string) => `organizalis-visto:${chave}`;

function lerHora(chave: string): number {
  return Number(local.ler(chave)) || 0;
}

/** Hora da última mudança que ainda não chegou ao banco, ou 0. */
export function pendenteDesde(chave: string): number {
  return lerHora(chavePendente(chave));
}

/** Com o relógio atrasado, cada mudança ainda precisa ser mais nova que a anterior. */
function horaNova(chave: string): number {
  return Math.max(Date.now(), lerHora(chaveVista(chave)) + 1, pendenteDesde(chave) + 1);
}

/** Grava como mudança daqui, sempre mais nova que `depoisDe`. */
export function gravarPendente(chave: string, texto: string, depoisDe: number) {
  if (contaTrocou()) return;
  trocarOuVoltar([
    { chave, texto },
    { chave: chavePendente(chave), texto: String(Math.max(horaNova(chave), depoisDe + 1)) },
  ]);
  avisar(chave);
}

/** Outro banco: as horas do anterior não valem mais nada. */
export function esquecerHoras() {
  AJUSTES_DO_BANCO.forEach((chave) => {
    local.gravar(chavePendente(chave), null);
    local.gravar(chaveVista(chave), null);
  });
}

/** Grava o que veio do banco. Não vira pendência, para um aparelho não reenviar ao outro. */
export function receberDoBanco(chave: string, texto: string, mudadoEm: number) {
  if (contaTrocou()) return;
  const mudou = local.ler(chave) !== texto;
  const havia = pendenteDesde(chave) > 0;
  trocarOuVoltar([
    { chave, texto },
    { chave: chaveVista(chave), texto: String(mudadoEm) },
    { chave: chavePendente(chave), texto: null },
  ]);
  if (mudou) avisar(chave);
  if (havia) window.dispatchEvent(new Event(EVENTO_PENDENCIA));
}

/** Itens avulsos deste aparelho, fora do `useSalvo`. */
export function guardarNoAparelho(chave: string, texto: string | null): boolean {
  if (contaTrocou()) return false;
  try {
    local.gravar(chave, texto);
    return true;
  } catch {
    return false;
  }
}

export function lerDoAparelho(comeco: string): TextoSalvo[] {
  const inicio = noAparelho(comeco);
  return Object.keys(localStorage)
    .filter((chave) => chave.startsWith(inicio))
    .map((chave) => ({
      chave: comeco + chave.slice(inicio.length),
      texto: localStorage.getItem(chave),
    }));
}

export function useSalvo<T>(chave: string, padrao: T): [T, (novo: T | ((atual: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => ler(chave, padrao));

  useEffect(() => {
    const ouvir = (e: Event) => {
      if ((e as CustomEvent<string>).detail === chave) setValor(ler(chave, padrao));
    };
    const deOutraJanela = (e: StorageEvent) => {
      if (e.key === noAparelho(chave)) setValor(ler(chave, padrao));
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
