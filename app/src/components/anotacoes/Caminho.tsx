import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { CaminhoAnotacao } from "../../lib/types";

export function Caminho({ passos }: { passos: CaminhoAnotacao[] }) {
  return (
    <nav aria-label="Onde você está" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-ink-3">
      <Link to="/anotacao" className="hover:text-ink transition-colors">
        Anotações
      </Link>
      {passos.map((passo) => (
        <span key={passo.id} className="flex min-w-0 items-center gap-1.5">
          <ChevronRight size={14} className="shrink-0" />
          <Link to={`/anotacao/${passo.id}`} className="truncate hover:text-ink transition-colors">
            {passo.emoji} {passo.titulo}
          </Link>
        </span>
      ))}
    </nav>
  );
}
