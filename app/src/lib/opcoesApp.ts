import { chamar } from "./conexao";

export interface OpcoesApp {
  instalado: boolean;
  versao: string;
  bandeja: boolean;
  com_o_windows: boolean;
}

export function lerOpcoesApp(): Promise<OpcoesApp> {
  return chamar<OpcoesApp>("opcoes_app");
}

export function definirBandeja(ligada: boolean): Promise<void> {
  return chamar<void>("definir_bandeja", { ligada });
}

export function definirInicioComWindows(ligado: boolean): Promise<void> {
  return chamar<void>("definir_inicio_com_windows", { ligado });
}
