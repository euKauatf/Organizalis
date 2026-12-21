import { Link } from "react-router-dom";
import { FileText, Folder } from "lucide-react";
import { AcoesCartao } from "./AcoesCartao";
import { acoesComCapa } from "./acoesComCapa";
import { ComPrevia } from "./ComPrevia";
import { enderecoImagem } from "./extensoes";
import { Bloco, PreviaArquivo, PreviaPasta } from "./Previas";
import { contarPalavras, resumoDoHtml } from "./resumo";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

function detalhe(item: ItemAnotacao): string {
  if (item.tipo === "pasta") {
    const total = item.total_itens ?? 0;
    if (total === 0) return "Vazia";
    return total === 1 ? "1 item" : `${total} itens`;
  }
  const palavras = contarPalavras(item.conteudo);
  if (palavras === 0) return "Em branco";
  return palavras === 1 ? "1 palavra" : `${palavras} palavras`;
}

export function CartaoItem({ item, acoes }: { item: ItemAnotacao; acoes: AcoesItem }) {
  const ehPasta = item.tipo === "pasta";
  const capa = enderecoImagem(item.capa ?? null);
  const resumo = !ehPasta && !capa ? resumoDoHtml(item.conteudo, 8) : [];

  return (
    <ComPrevia
      className="group relative flex h-full flex-col"
      previa={() => (ehPasta ? <PreviaPasta item={item} /> : <PreviaArquivo item={item} />)}
    >
      <Link
        to={`/anotacao/${item.id}`}
        className="cartao-anotacao flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface"
      >
        {capa ? (
          <div className="relative min-h-32 flex-1 md:min-h-0">
            <img src={capa} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </div>
        ) : ehPasta ? (
          <div
            aria-hidden="true"
            className="capa-cor grid min-h-28 flex-1 place-items-center md:min-h-0"
            style={{ "--cor": item.cor } as React.CSSProperties}
          >
            <span className="text-4xl">{item.emoji}</span>
          </div>
        ) : (
          <div className="trecho-arquivo max-h-36 min-h-0 flex-1 space-y-1.5 overflow-hidden px-4 pt-3.5 text-[13px] leading-relaxed md:max-h-none">
            {resumo.length > 0 ? (
              resumo.map((bloco, i) => <Bloco key={i} bloco={bloco} />)
            ) : (
              <p className="text-ink-3">Ainda não tem nada escrito.</p>
            )}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-3 border-t border-line py-3 pl-3.5 pr-9">
          {(capa || !ehPasta) && (
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg"
              style={{ backgroundColor: item.cor }}
            >
              {item.emoji}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink">{item.titulo}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
              {ehPasta ? <Folder size={12} /> : <FileText size={12} />}
              {detalhe(item)}
            </span>
          </span>
        </div>
      </Link>
      <AcoesCartao acoes={acoesComCapa(item, acoes)} />
    </ComPrevia>
  );
}
