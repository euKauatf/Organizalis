import type { CSSProperties } from "react";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import type { ItemAnotacao } from "../../lib/types";

export function SeloItem({ item }: { item: ItemAnotacao }) {
  const src = item.tipo === "imagem" ? enderecoImagem(item.conteudo) : null;
  if (src)
    return <img src={src} alt="" style={posicaoDaImagem(item)} className="h-9 w-9 shrink-0 rounded-lg object-cover" />;
  return (
    <span
      aria-hidden="true"
      className="amostra-cor grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg"
      style={{ "--cor": item.cor } as CSSProperties}
    >
      {item.emoji}
    </span>
  );
}
