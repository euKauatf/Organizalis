import { useLayoutEffect, useRef, useState } from "react";
import { AcoesCartao } from "./AcoesCartao";
import { EditorEmbutido } from "./EditorEmbutido";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { textoPuro } from "../../lib/format";
import { useTextoDaNota } from "./useTextoDaNota";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

const ALTURA_PARA_RECOLHER = 300;

export function CartaoTexto({
  item,
  focar,
  acoes,
  aoMudar,
  aoSeparar,
}: {
  item: ItemAnotacao;
  focar: boolean;
  acoes: AcoesItem;
  aoMudar: (mudanca: Partial<ItemAnotacao>) => void;
  aoSeparar: (verCopia?: number) => void;
}) {
  const capa = enderecoImagem(item.capa ?? null);
  const cartao = useRef<HTMLElement>(null);
  const corpo = useRef<HTMLDivElement>(null);
  const [longo, setLongo] = useState(false);
  const [aberto, setAberto] = useState(false);

  useLayoutEffect(() => {
    const el = corpo.current;
    if (!el) return;
    const medir = () => setLongo(el.offsetHeight > ALTURA_PARA_RECOLHER);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el, { box: "border-box" });
    return () => observador.disconnect();
  }, []);

  const alternar = () => {
    setAberto(!aberto);
    if (aberto) requestAnimationFrame(() => cartao.current?.scrollIntoView({ block: "nearest" }));
  };

  const { agendar, acompanhar, aoEntrarNoTexto, aoSairDoTexto } = useTextoDaNota({
    item,
    camposDe: (conteudo) => ({ conteudo, titulo: textoPuro(conteudo).slice(0, 80) || "Texto" }),
    aoSalvar: aoMudar,
    aoSeparar,
  });

  return (
    <article
      ref={cartao}
      className={`cartao-texto group relative scroll-mt-20 flex h-full flex-col overflow-hidden rounded-2xl border -outline-offset-2 outline-accent has-[.ProseMirror:focus-visible]:outline-2 ${capa ? "com-capa max-[1023px]:min-h-44" : ""}`}
      style={{ "--cor": item.cor } as React.CSSProperties}
    >
      {capa && (
        <img
          data-enquadre
          src={capa}
          alt=""
          style={posicaoDaImagem(item)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div
        className={`rolagem-texto relative min-h-0 flex-1 overflow-y-auto ${longo && !aberto ? "texto-recolhido" : ""}`}
        onFocus={() => setAberto(true)}
      >
        <div ref={corpo} className={`pl-4 pr-12 pt-4 ${capa ? "veu-capa pb-10" : "pb-4"}`}>
          <EditorEmbutido
            conteudo={item.conteudo ?? ""}
            versao={item.versao}
            leitura={item}
            acompanhar={acompanhar}
            rotulo="Texto do cartão"
            textoVazio="Escreva algo…"
            className="editor-cartao"
            focar={focar}
            aoMudar={agendar}
            aoEntrarNoTexto={aoEntrarNoTexto}
            aoSairDoTexto={aoSairDoTexto}
          />
        </div>
      </div>
      {longo && (
        <button
          type="button"
          aria-expanded={aberto}
          onClick={alternar}
          className={`relative min-h-11 shrink-0 text-sm font-semibold text-ink focus-visible:-outline-offset-4! min-[1024px]:hidden ${capa ? "bg-surface/85" : ""}`}
        >
          {aberto ? "Mostrar menos" : "Mostrar tudo"}
        </button>
      )}
      <AcoesCartao item={item} acoes={acoes} />
    </article>
  );
}
