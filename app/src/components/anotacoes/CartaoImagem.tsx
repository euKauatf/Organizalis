import { useState } from "react";
import { ExternalLink, FolderInput, Trash2 } from "lucide-react";
import { Botao, Modal } from "../ui";
import { AcoesCartao } from "./AcoesCartao";
import { enderecoImagem } from "./extensoes";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoImagem({ item, acoes }: { item: ItemAnotacao; acoes: AcoesItem }) {
  const [ampliada, setAmpliada] = useState(false);
  const src = enderecoImagem(item.conteudo) ?? "";

  return (
    <figure className="group relative m-0 h-full overflow-hidden rounded-2xl border border-line bg-surface-2">
      <button
        type="button"
        onClick={() => setAmpliada(true)}
        aria-label={`Abrir a imagem "${item.titulo}"`}
        className="block h-full w-full cursor-zoom-in"
      >
        <img src={src} alt={item.titulo} loading="lazy" className="block h-auto w-full md:h-full md:object-cover" />
      </button>
      <figcaption className="legenda-imagem pointer-events-none absolute inset-x-0 bottom-0 truncate px-3 pb-2 pt-8 text-xs font-medium">
        {item.titulo}
      </figcaption>
      <AcoesCartao
        acoes={[
          {
            rotulo: "Levar para uma pasta ou arquivo",
            icone: <FolderInput size={15} />,
            aoClicar: () => acoes.levar(item),
          },
          { rotulo: "Apagar", icone: <Trash2 size={15} />, aoClicar: () => acoes.apagar(item), perigo: true },
        ]}
      />
      <Modal aberto={ampliada} aoFechar={() => setAmpliada(false)} titulo={item.titulo} largura="max-w-4xl">
        <img src={src} alt={item.titulo} className="mx-auto max-h-[65vh] w-auto rounded-xl" />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline"
          >
            <ExternalLink size={15} />
            Abrir em tamanho real
          </a>
          <Botao
            onClick={() => {
              setAmpliada(false);
              acoes.levar(item);
            }}
          >
            <FolderInput size={17} />
            Levar para uma pasta ou arquivo
          </Botao>
        </div>
      </Modal>
    </figure>
  );
}
