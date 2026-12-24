import { useEffect, useState } from "react";
import type { Tarefa } from "../../lib/types";

const DURACAO_SEM_TERMINO = 60;

export function chaveDe(t: Tarefa): string {
  return t.serie_id !== null && t.serie_data ? `${t.serie_id}:${t.serie_data}` : String(t.id);
}

export function juntar(...listas: Tarefa[][]): Tarefa[] {
  const vistos = new Set<string>();
  return listas.flat().filter((t) => {
    const chave = chaveDe(t);
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

const minutoAtual = () => {
  const agora = new Date();
  return agora.getHours() * 60 + agora.getMinutes();
};

const lerMinuto = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
};

export function useMinutoDoDia(): number {
  const [minuto, setMinuto] = useState(minutoAtual);
  useEffect(() => {
    const conferir = () => setMinuto(minutoAtual());
    const relogio = setInterval(conferir, 10_000);
    window.addEventListener("focus", conferir);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("focus", conferir);
    };
  }, []);
  return minuto;
}

export type Momento = { tipo: "passou" } | { tipo: "agora" } | { tipo: "proximo"; faltam: number };

export function momentosDoDia(deHoje: Tarefa[], minuto: number): Map<string, Momento> {
  const momentos = new Map<string, Momento>();
  const comHora = deHoje.flatMap((t) => {
    if (t.concluida || !t.hora_inicio) return [];
    const inicio = lerMinuto(t.hora_inicio);
    return [{ chave: chaveDe(t), inicio, fim: t.hora_fim ? lerMinuto(t.hora_fim) : inicio + DURACAO_SEM_TERMINO }];
  });
  const proximo = Math.min(...comHora.map((t) => t.inicio).filter((inicio) => inicio > minuto));
  for (const { chave, inicio, fim } of comHora) {
    if (fim <= minuto) momentos.set(chave, { tipo: "passou" });
    else if (inicio <= minuto) momentos.set(chave, { tipo: "agora" });
    else if (inicio === proximo) momentos.set(chave, { tipo: "proximo", faltam: inicio - minuto });
  }
  return momentos;
}

export function duracao(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
