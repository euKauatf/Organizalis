import { DIAS_SEMANA_CURTO, inicioDoDia, MESES } from "../../lib/format";

function diasAtras(data: Date, agora: Date): number {
  return Math.round((inicioDoDia(agora).getTime() - inicioDoDia(data).getTime()) / 86_400_000);
}

function diaEMes(data: Date, agora: Date): string {
  const dia = `${data.getDate()} ${MESES[data.getMonth()].slice(0, 3)}`;
  return data.getFullYear() === agora.getFullYear() ? dia : `${dia} ${data.getFullYear()}`;
}

export function horaDe(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function diaDaVersao(iso: string, agora: Date): string {
  const data = new Date(iso);
  const dias = diasAtras(data, agora);
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return `${DIAS_SEMANA_CURTO[data.getDay()]}, ${diaEMes(data, agora)}`;
}

export function quandoEditou(iso: string, agora: Date): string {
  const data = new Date(iso);
  const dias = diasAtras(data, agora);
  if (dias <= 0) return `hoje, ${horaDe(iso)}`;
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  return diaEMes(data, agora);
}
