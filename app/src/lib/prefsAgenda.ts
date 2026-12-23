import { useSalvo } from "./armazenamento";
import { DIAS_SEMANA_CURTO, somarDias } from "./format";

export type VisaoAgenda = "mes" | "semana";
export type ComecoSemana = "domingo" | "segunda";

export interface PrefsAgenda {
  visao: VisaoAgenda;
  comecoSemana: ComecoSemana;
}

export const PREFS_AGENDA_CHAVE = "agenda:preferencias";
export const PREFS_AGENDA_PADRAO: PrefsAgenda = { visao: "mes", comecoSemana: "domingo" };

export const VISOES_AGENDA: { id: VisaoAgenda; rotulo: string }[] = [
  { id: "mes", rotulo: "Mês" },
  { id: "semana", rotulo: "Semana" },
];

export const COMECOS_SEMANA: { id: ComecoSemana; rotulo: string }[] = [
  { id: "domingo", rotulo: "Domingo" },
  { id: "segunda", rotulo: "Segunda" },
];

export function lerVisaoAgenda(valor: unknown): VisaoAgenda | undefined {
  return VISOES_AGENDA.find((v) => v.id === valor)?.id;
}

export function lerComecoSemana(valor: unknown): ComecoSemana | undefined {
  return COMECOS_SEMANA.find((c) => c.id === valor)?.id;
}

export function normalizarPrefsAgenda(p: PrefsAgenda): PrefsAgenda {
  return {
    visao: lerVisaoAgenda(p.visao) ?? PREFS_AGENDA_PADRAO.visao,
    comecoSemana: lerComecoSemana(p.comecoSemana) ?? PREFS_AGENDA_PADRAO.comecoSemana,
  };
}

export function usePrefsAgenda(): [PrefsAgenda, (parcial: Partial<PrefsAgenda>) => void] {
  const [prefs, setPrefs] = useSalvo<PrefsAgenda>(PREFS_AGENDA_CHAVE, PREFS_AGENDA_PADRAO);
  return [normalizarPrefsAgenda(prefs), (parcial) => setPrefs((p) => ({ ...normalizarPrefsAgenda(p), ...parcial }))];
}

export function posicaoNaSemana(dia: Date, comeco: ComecoSemana): number {
  return comeco === "segunda" ? (dia.getDay() + 6) % 7 : dia.getDay();
}

export function inicioDaSemana(dia: Date, comeco: ComecoSemana): Date {
  return somarDias(dia, -posicaoNaSemana(dia, comeco));
}

export function diasDaSemana(comeco: ComecoSemana): string[] {
  return comeco === "segunda" ? [...DIAS_SEMANA_CURTO.slice(1), DIAS_SEMANA_CURTO[0]] : DIAS_SEMANA_CURTO;
}
