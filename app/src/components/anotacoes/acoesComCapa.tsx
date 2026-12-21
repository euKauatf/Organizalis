import { FolderInput, ImageOff, ImagePlus, Trash2 } from "lucide-react";
import type { Acao } from "./AcoesCartao";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function acoesComCapa(item: ItemAnotacao, acoes: AcoesItem): Acao[] {
  return [
    {
      rotulo: item.capa ? "Trocar a capa" : "Pôr uma imagem de capa",
      icone: <ImagePlus size={15} />,
      aoClicar: () => acoes.escolherCapa(item),
    },
    ...(item.capa
      ? [{ rotulo: "Tirar a capa", icone: <ImageOff size={15} />, aoClicar: () => acoes.tirarCapa(item) }]
      : []),
    { rotulo: "Mover para outra pasta", icone: <FolderInput size={15} />, aoClicar: () => acoes.levar(item) },
    { rotulo: "Apagar", icone: <Trash2 size={15} />, aoClicar: () => acoes.apagar(item), perigo: true },
  ];
}
