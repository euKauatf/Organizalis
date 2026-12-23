import { inicioDoDia, MESES } from "../../lib/format";

export function quandoEditou(iso: string, agora: Date): string {
  const data = new Date(iso);
  const dias = Math.round((inicioDoDia(agora).getTime() - inicioDoDia(data).getTime()) / 86_400_000);
  if (dias <= 0) return `hoje, ${data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  const dia = `${data.getDate()} ${MESES[data.getMonth()].slice(0, 3)}`;
  return data.getFullYear() === agora.getFullYear() ? dia : `${dia} ${data.getFullYear()}`;
}
