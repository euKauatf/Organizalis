import type { ItemAnotacao } from "../../lib/types";

export interface AcoesItem {
  apagar: (item: ItemAnotacao) => void;
  levar: (item: ItemAnotacao) => void;
  escolherCapa: (item: ItemAnotacao) => void;
  tirarCapa: (item: ItemAnotacao) => void;
}
