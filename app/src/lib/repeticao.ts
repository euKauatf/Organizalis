import { isoDia, lerData, MESES, somarDias } from "./format";
import type { Frequencia, RepeticaoPedida, Tarefa } from "./types";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DIAS_UTEIS = [1, 2, 3, 4, 5];

export type ModoRepeticao = Frequencia | "uteis" | "personalizar";

export const MODOS_REPETICAO: { id: ModoRepeticao; rotulo: string }[] = [
  { id: "diaria", rotulo: "Todo dia" },
  { id: "uteis", rotulo: "Dias úteis" },
  { id: "semanal", rotulo: "Toda semana" },
  { id: "mensal", rotulo: "Todo mês" },
  { id: "anual", rotulo: "Todo ano" },
  { id: "personalizar", rotulo: "Personalizar" },
];

/** [um, vários], como em "a cada 2 semanas". */
export const UNIDADES: Record<Frequencia, [string, string]> = {
  diaria: ["dia", "dias"],
  semanal: ["semana", "semanas"],
  mensal: ["mês", "meses"],
  anual: ["ano", "anos"],
};

export function repetir(frequencia: Frequencia, dias_semana: number[] = [], intervalo = 1): RepeticaoPedida {
  return { frequencia, intervalo, dias_semana, fim: null };
}

function mesmosDias(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((d) => b.includes(d));
}

function ehDiasUteis(r: RepeticaoPedida): boolean {
  return r.frequencia === "semanal" && mesmosDias(r.dias_semana, DIAS_UTEIS);
}

export function quaseTodoDia(r: RepeticaoPedida): boolean {
  return r.intervalo === 1 && (r.frequencia === "diaria" || r.dias_semana.length >= 5);
}

export function modoDe(r: RepeticaoPedida): ModoRepeticao {
  if (r.intervalo !== 1 || r.fim !== null) return "personalizar";
  if (ehDiasUteis(r)) return "uteis";
  return r.dias_semana.length > 1 ? "personalizar" : r.frequencia;
}

/** Os dias da semana quando o que caía em `de` passa a cair em `para`. */
export function trocarDia(dias: number[], de: number, para: number): number[] {
  return [...new Set(dias.map((d) => (d === de ? para : d)))].sort();
}

/** O primeiro dia marcado a partir de `data`, onde a API começa a série. */
export function primeiroDia(r: RepeticaoPedida, data: Date): Date {
  if (r.frequencia !== "semanal" || r.dias_semana.length === 0) return data;
  const falta = Math.min(...r.dias_semana.map((d) => (d - data.getDay() + 7) % 7));
  return somarDias(data, falta);
}

/**
 * O que o formulário mudou na repetição de um compromisso. Mudar só a data não conta:
 * os dias da semana acompanham a data sozinhos.
 */
export function mudancaDaRepeticao(
  t: Tarefa,
  data: string,
  nova: RepeticaoPedida | null,
): "nada" | "fim" | "outra" {
  const antes = t.repeticao;
  if (!antes || !nova) return antes || nova ? "outra" : "nada";
  const dias = trocarDia(antes.dias_semana, lerData(t.serie_data ?? t.data_tarefa).getDay(), lerData(data).getDay());
  if (
    nova.frequencia !== antes.frequencia ||
    nova.intervalo !== antes.intervalo ||
    (nova.frequencia === "semanal" && !mesmosDias(nova.dias_semana, dias))
  )
    return "outra";
  return nova.fim === antes.fim ? "nada" : "fim";
}

/** Se dá para levar os próximos junto quando este vai para `data`. */
export function levaOsProximos(t: Tarefa, data: string): boolean {
  const r = t.repeticao;
  if (!r || !t.serie_data || t.concluida || t.serie_data === data) return false;
  if (r.frequencia === "diaria" || ehDiasUteis(r)) return false;
  const [de, para] = [lerData(t.serie_data).getDay(), lerData(data).getDay()];
  return r.frequencia !== "semanal" || de === para || !r.dias_semana.includes(para);
}

function lista(dias: number[]): string {
  const nomes = [...dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DIAS[d]);
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : (nomes[0] ?? "");
}

function semFim(r: RepeticaoPedida): string {
  const varios = r.frequencia === "semanal" && r.dias_semana.length > 1;
  if (r.intervalo > 1) {
    return `A cada ${r.intervalo} ${UNIDADES[r.frequencia][1]}${varios ? `, ${lista(r.dias_semana)}` : ""}`;
  }
  if (varios && r.dias_semana.length === 7) return "Todo dia";
  if (varios && !ehDiasUteis(r)) {
    const dias = lista(r.dias_semana);
    return `${/^(sábado|domingo)/.test(dias) ? "Todo" : "Toda"} ${dias}`;
  }
  const modo = ehDiasUteis(r) ? "uteis" : r.frequencia;
  return MODOS_REPETICAO.find((m) => m.id === modo)?.rotulo ?? "";
}

/** "A cada 2 semanas, segunda e quarta, até 30 de junho". */
export function textoRepeticao(r: RepeticaoPedida): string {
  if (!r.fim) return semFim(r);
  const fim = lerData(r.fim);
  const ano = r.fim.slice(0, 4) === isoDia(new Date()).slice(0, 4) ? "" : ` de ${fim.getFullYear()}`;
  return `${semFim(r)}, até ${fim.getDate()} de ${MESES[fim.getMonth()]}${ano}`;
}
