import type { ReactNode } from "react";
import type { ItemAnotacao } from "../../lib/types";

export interface Acao {
  rotulo: string;
  icone: ReactNode;
  aoClicar: () => void;
  perigo?: boolean;
}

export interface PontoMenu {
  x: number;
  y: number;
  alinharFim?: boolean;
}

export interface AcoesItem {
  menuAberto: number | null;
  alternarMenu: (item: ItemAnotacao, ponto: PontoMenu, origem: HTMLElement | null) => void;
  personalizar?: (item: ItemAnotacao) => void;
  fixar: (item: ItemAnotacao) => void;
  apagar: (item: ItemAnotacao) => void;
  levar: (item: ItemAnotacao) => void;
  escolherCapa: (item: ItemAnotacao) => void;
  tirarCapa: (item: ItemAnotacao) => void;
  enquadrar: (item: ItemAnotacao) => void;
  historico: (item: ItemAnotacao) => void;
  arrumar?: (item: ItemAnotacao) => void;
}

export function nomeCurto(item: ItemAnotacao, limite = 40): string {
  return item.titulo.length > limite ? `${item.titulo.slice(0, limite).trimEnd()}…` : item.titulo;
}
