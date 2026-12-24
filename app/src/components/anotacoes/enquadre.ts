import type { CSSProperties } from "react";
import type { ItemAnotacao } from "../../lib/types";

export type Enquadre = Pick<ItemAnotacao, "enquadre_x" | "enquadre_y">;

export function posicaoDaImagem({ enquadre_x, enquadre_y }: Enquadre): CSSProperties {
  return { objectPosition: `${enquadre_x ?? 50}% ${enquadre_y ?? 50}%` };
}

export function proporcaoNaTela(id: number | string): number | null {
  const imagem = document.querySelector(`[data-moldura="${CSS.escape(String(id))}"] [data-enquadre]`);
  const { width, height } = imagem?.getBoundingClientRect() ?? { width: 0, height: 0 };
  return width > 0 && height > 0 ? width / height : null;
}
