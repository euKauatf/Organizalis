import { useState } from "react";
import { ExternalLink, FolderInput } from "lucide-react";
import { Botao, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { AcoesCartao } from "./AcoesCartao";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { abrirEndereco } from "../../lib/abrirEndereco";
import { mensagemDeErro } from "../../lib/api";
import type { AcoesItem } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoImagem({ item, acoes }: { item: ItemAnotacao; acoes: AcoesItem }) {
  const toast = useToast();
  const [ampliada, setAmpliada] = useState(false);
  const src = enderecoImagem(item.conteudo) ?? "";

  return (
    <figure className="group relative m-0 h-full overflow-hidden rounded-2xl border border-line bg-surface-2">
      <button
        type="button"
        data-arrastavel
        onClick={() => setAmpliada(true)}
        aria-label={`Abrir a imagem "${item.titulo}"`}
        className="block h-full w-full cursor-zoom-in"
      >
        <img
          data-enquadre
          src={src}
          alt={item.titulo}
          loading="lazy"
          style={posicaoDaImagem(item)}
          className="block h-auto max-h-80 w-full object-cover lg:h-full lg:max-h-none"
        />
      </button>
      <figcaption className="legenda-imagem pointer-events-none absolute inset-x-0 bottom-0 truncate px-3 pb-2 pt-8 text-xs font-medium">
        {item.titulo}
      </figcaption>
      <AcoesCartao item={item} acoes={acoes} />
      <div onPointerDown={(e) => e.stopPropagation()}>
        <Modal aberto={ampliada} aoFechar={() => setAmpliada(false)} titulo={item.titulo} largura="max-w-4xl">
          <img src={src} alt={item.titulo} className="mx-auto max-h-[65vh] w-auto rounded-xl" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                e.preventDefault();
                abrirEndereco(e.currentTarget.href).catch((erro) => toast(mensagemDeErro(erro), "erro"));
              }}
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
      </div>
    </figure>
  );
}
