import { Link } from "react-router-dom";
import { FileText, Folder, Trash2 } from "lucide-react";
import { BotaoIcone } from "../ui";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoItem({
  item,
  aoApagar,
}: {
  item: ItemAnotacao;
  aoApagar: (item: ItemAnotacao) => void;
}) {
  const ehPasta = item.tipo === "pasta";
  return (
    <article className="group relative rounded-2xl border border-line bg-surface transition-colors hover:border-accent/50">
      <Link
        to={`/anotacao/${item.id}`}
        className="flex items-center gap-4 rounded-2xl p-4 pr-14 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span
          aria-hidden="true"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl"
          style={{ backgroundColor: item.cor }}
        >
          {item.emoji}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{item.titulo}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
            {ehPasta ? <Folder size={13} /> : <FileText size={13} />}
            {ehPasta ? "Pasta" : "Arquivo"}
          </span>
        </span>
      </Link>
      <BotaoIcone
        rotulo={`Apagar "${item.titulo}"`}
        onClick={() => aoApagar(item)}
        className="absolute right-2 top-1/2 -translate-y-1/2 hover:text-bad hover:bg-bad-soft"
      >
        <Trash2 size={17} />
      </BotaoIcone>
    </article>
  );
}
