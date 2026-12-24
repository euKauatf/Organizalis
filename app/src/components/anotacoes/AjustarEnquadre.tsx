import { useId, useState } from "react";
import { Botao, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { posicaoDaImagem, type Enquadre } from "./enquadre";
import { enderecoImagem } from "./endereco";
import { PontoDaImagem } from "./PontoDaImagem";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

export function AjustarEnquadre({
  item,
  proporcao,
  aoFechar,
  aoSalvar,
}: {
  item: ItemAnotacao;
  proporcao: number | null;
  aoFechar: () => void;
  aoSalvar: (enquadre: Enquadre) => void;
}) {
  const toast = useToast();
  const dica = useId();
  const [x, setX] = useState(item.enquadre_x ?? 50);
  const [y, setY] = useState(item.enquadre_y ?? 50);
  const [salvando, setSalvando] = useState(false);
  const src = enderecoImagem(item.tipo === "imagem" ? item.conteudo : (item.capa ?? null)) ?? "";

  const quadro = proporcao ?? 16 / 9;

  const salvar = async () => {
    setSalvando(true);
    const enquadre = { enquadre_x: x, enquadre_y: y };
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: enquadre });
      aoSalvar(enquadre);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      setSalvando(false);
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Ajustar o enquadramento" largura="max-w-lg">
      <p id={dica} className="mb-3 text-sm text-ink-2">
        Marque a parte da imagem que deve aparecer sempre. Arraste o ponto ou use as setas do teclado.
      </p>
      <PontoDaImagem
        src={src}
        alt={item.titulo}
        x={x}
        y={y}
        descritoPor={dica}
        aoMudar={(novoX, novoY) => {
          setX(novoX);
          setY(novoY);
        }}
      />
      <div className="mt-4 flex items-center gap-4">
        <div
          className="shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2"
          style={{ aspectRatio: quadro, width: `min(10rem, ${8 * quadro}rem)` }}
        >
          <img src={src} alt="" style={posicaoDaImagem({ enquadre_x: x, enquadre_y: y })} className="h-full w-full object-cover" />
        </div>
        <p className="text-sm text-ink-2">{proporcao ? "É assim que ela fica no cartão." : "Exemplo de como ela fica no cartão."}</p>
      </div>
      <RodapeModal>
        <Botao
          variante="fantasma"
          className="mr-auto"
          disabled={x === 50 && y === 50}
          onClick={() => {
            setX(50);
            setY(50);
          }}
        >
          Centralizar
        </Botao>
        <Botao variante="fantasma" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao carregando={salvando} onClick={salvar}>
          Salvar
        </Botao>
      </RodapeModal>
    </Modal>
  );
}
