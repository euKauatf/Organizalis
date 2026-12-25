import { MoreHorizontal } from "lucide-react";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function AcoesCartao({
  item,
  acoes,
  className = "acoes-cartao absolute right-2 top-2 z-10 border border-line bg-surface/90 shadow-soft backdrop-blur",
}: {
  item: ItemAnotacao;
  acoes: AcoesItem;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={`Ações de ${item.titulo}`}
      title="Mais ações"
      aria-haspopup="menu"
      aria-expanded={acoes.menuAberto === item.id}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        acoes.alternarMenu(item, { x: r.right, y: r.bottom + 6, alinharFim: true }, e.currentTarget);
      }}
      className={`grid h-10 w-10 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink mouse:h-8 mouse:w-8 md:rounded-lg ${className}`}
    >
      <MoreHorizontal size={17} />
    </button>
  );
}
