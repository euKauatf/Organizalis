import { Link } from "react-router-dom";
import { Folder, Pin } from "lucide-react";
import { AcoesCartao } from "./AcoesCartao";
import { EMOJI_PASTA } from "./aparencia";
import { ComPrevia } from "./ComPrevia";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { PreviaPasta } from "./Previas";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoPasta({ item, acoes }: { item: ItemAnotacao; acoes: AcoesItem }) {
  const capa = enderecoImagem(item.capa ?? null);
  const total = item.total_itens ?? 0;

  return (
    <ComPrevia className="group relative flex h-full flex-col" previa={() => <PreviaPasta item={item} />}>
      <Link
        to={`/anotacao/${item.id}`}
        className="cartao-pasta flex h-full min-h-0 flex-col"
        style={{ "--cor": item.cor } as React.CSSProperties}
      >
        <span aria-hidden="true" className="pasta-aba" />
        <span className="pasta-fundo flex min-h-0 flex-1 flex-col">
          {capa ? (
            <span className="pasta-foto relative min-h-24 sm:min-h-32 flex-1 lg:min-h-0">
              <img
                data-enquadre
                src={capa}
                alt=""
                style={posicaoDaImagem(item)}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </span>
          ) : (
            total > 0 && (
              <span aria-hidden="true" className="pasta-papeis">
                {total > 1 && <span className="pasta-papel pasta-papel-atras" />}
                <span className="pasta-papel" />
              </span>
            )
          )}
          <span className={`pasta-frente flex flex-col ${capa ? "shrink-0" : "min-h-0 flex-1"}`}>
            {!capa && (
              <span
                aria-hidden="true"
                className="grid min-h-16 flex-1 sm:min-h-20 place-items-center overflow-hidden text-4xl leading-none lg:min-h-0"
              >
                {item.emoji !== EMOJI_PASTA && item.emoji}
              </span>
            )}
            <span className="flex shrink-0 items-center gap-3 py-3 pl-3.5 pr-3.5 lg:pr-9">
              {capa && item.emoji !== EMOJI_PASTA && (
                <span aria-hidden="true" className="shrink-0 text-2xl leading-none max-sm:hidden">
                  {item.emoji}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words font-semibold sm:line-clamp-1 text-ink">{item.titulo}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-2">
                  {item.fixado_em ? (
                    <Pin size={12} fill="currentColor" aria-label="Fixada" />
                  ) : (
                    <Folder size={12} />
                  )}
                  {total === 0 ? "Vazia" : `${total} ${total === 1 ? "item" : "itens"}`}
                </span>
              </span>
            </span>
          </span>
        </span>
      </Link>
      <AcoesCartao
        item={item}
        acoes={acoes}
        className="acoes-cartao absolute right-3 top-5 z-10 border border-line bg-surface/90 shadow-soft backdrop-blur"
      />
    </ComPrevia>
  );
}
