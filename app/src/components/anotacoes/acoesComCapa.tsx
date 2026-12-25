import { Focus, FolderInput, History, ImageOff, ImagePlus, Move, Palette, PenLine, Pin, PinOff, Trash2 } from "lucide-react";
import type { Acao, AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

function personalizacao(item: ItemAnotacao): Pick<Acao, "rotulo" | "icone"> {
  if (item.tipo === "texto") return { rotulo: "Trocar a cor", icone: <Palette size={16} /> };
  if (item.tipo === "imagem") return { rotulo: "Renomear", icone: <PenLine size={16} /> };
  return { rotulo: "Renomear e personalizar", icone: <PenLine size={16} /> };
}

export function acoesComCapa(item: ItemAnotacao, acoes: AcoesItem): Acao[] {
  const lista: Acao[] = [];
  const { personalizar } = acoes;
  if (personalizar) lista.push({ ...personalizacao(item), aoClicar: () => personalizar(item) });
  lista.push({
    rotulo: item.fixado_em ? "Desafixar" : "Fixar no início",
    icone: item.fixado_em ? <PinOff size={16} /> : <Pin size={16} />,
    aoClicar: () => acoes.fixar(item),
  });
  if (item.tipo !== "imagem") {
    lista.push({
      rotulo: item.capa ? "Trocar a capa" : "Pôr uma capa",
      icone: <ImagePlus size={16} />,
      aoClicar: () => acoes.escolherCapa(item),
    });
  }
  if (item.capa || item.tipo === "imagem") {
    lista.push({
      rotulo: "Ajustar o enquadramento",
      icone: <Focus size={16} />,
      aoClicar: () => acoes.enquadrar(item),
    });
  }
  if (item.capa) {
    lista.push({ rotulo: "Tirar a capa", icone: <ImageOff size={16} />, aoClicar: () => acoes.tirarCapa(item) });
  }
  if (item.tipo !== "imagem") {
    lista.push({
      rotulo: item.tipo === "pasta" ? "Histórico do texto" : "Histórico",
      icone: <History size={16} />,
      aoClicar: () => acoes.historico(item),
    });
  }
  const { arrumar } = acoes;
  if (arrumar) {
    lista.push({
      rotulo: "Arrumar na página",
      icone: <Move size={16} />,
      aoClicar: () => arrumar(item),
    });
  }
  lista.push(
    {
      rotulo: item.tipo === "imagem" ? "Levar para uma pasta ou arquivo" : "Mover para outra pasta",
      icone: <FolderInput size={16} />,
      aoClicar: () => acoes.levar(item),
    },
    { rotulo: "Mandar para a lixeira", icone: <Trash2 size={16} />, aoClicar: () => acoes.apagar(item), perigo: true },
  );
  return lista;
}
