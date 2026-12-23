import { Link } from "react-router-dom";
import { FileText, Pin } from "lucide-react";
import { AcoesCartao } from "./AcoesCartao";
import { ComPrevia } from "./ComPrevia";
import { quandoEditou } from "./datas";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { Bloco, PreviaArquivo } from "./Previas";
import { descreverConteudo, resumoDoHtml } from "./resumo";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoItem({ item, acoes, agora }: { item: ItemAnotacao; acoes: AcoesItem; agora: Date }) {
  const capa = enderecoImagem(item.capa ?? null);
  const resumo = capa ? [] : resumoDoHtml(item.conteudo, 8);

  return (
    <ComPrevia className="group relative flex h-full flex-col" previa={() => <PreviaArquivo item={item} />}>
      <Link
        to={`/anotacao/${item.id}`}
        className="cartao-anotacao flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface"
      >
        {capa ? (
          <div className="relative min-h-32 flex-1 lg:min-h-0">
            <img
              data-enquadre
              src={capa}
              alt=""
              style={posicaoDaImagem(item)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        ) : (
          <div className="trecho-arquivo max-h-36 max-sm:max-h-28 min-h-0 flex-1 space-y-1.5 overflow-hidden px-4 pt-3.5 text-sm leading-relaxed max-lg:min-h-16 max-lg:pr-14 lg:max-h-none">
            {resumo.length > 0 ? (
              resumo.map((bloco, i) => <Bloco key={i} bloco={bloco} />)
            ) : (
              <p className="text-ink-3">Ainda não tem nada escrito.</p>
            )}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-3 border-t border-line py-3 pl-3.5 pr-9">
          <span
            aria-hidden="true"
            className="amostra-cor grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg"
            style={{ "--cor": item.cor } as React.CSSProperties}
          >
            {item.emoji}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink">{item.titulo}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
              {item.fixado_em ? (
                <Pin size={12} fill="currentColor" aria-label="Fixado" className="shrink-0" />
              ) : (
                <FileText size={12} className="shrink-0" />
              )}
              <span className="truncate">
                {descreverConteudo(item.conteudo)}
                {item.editado_em && ` · ${quandoEditou(item.editado_em, agora)}`}
              </span>
            </span>
          </span>
        </div>
      </Link>
      <AcoesCartao item={item} acoes={acoes} />
    </ComPrevia>
  );
}
