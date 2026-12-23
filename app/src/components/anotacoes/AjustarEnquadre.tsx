import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Botao, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { posicaoDaImagem, type Enquadre } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

const SETAS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const limitar = (valor: number) => Math.round(Math.min(100, Math.max(0, valor)));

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
  const ponto = useRef<HTMLButtonElement>(null);
  const [x, setX] = useState(item.enquadre_x ?? 50);
  const [y, setY] = useState(item.enquadre_y ?? 50);
  const [salvando, setSalvando] = useState(false);
  const src = enderecoImagem(item.tipo === "imagem" ? item.conteudo : (item.capa ?? null)) ?? "";

  const quadro = proporcao ?? 16 / 9;

  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setX(limitar(((e.clientX - r.left) / r.width) * 100));
    setY(limitar(((e.clientY - r.top) / r.height) * 100));
  };

  const aoTeclar = (e: KeyboardEvent) => {
    const seta = SETAS[e.key];
    if (!seta) return;
    e.preventDefault();
    const passo = e.shiftKey ? 10 : 2;
    setX((v) => limitar(v + seta[0] * passo));
    setY((v) => limitar(v + seta[1] * passo));
  };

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
      <div className="flex justify-center rounded-xl bg-surface-2 p-3">
        <div
          className="relative cursor-crosshair touch-none select-none"
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            ponto.current?.focus({ preventScroll: true });
            mover(e);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && mover(e)}
        >
          <img src={src} alt={item.titulo} draggable={false} className="block max-h-[38dvh] w-auto max-w-full rounded-lg" />
          <button
            ref={ponto}
            type="button"
            role="slider"
            aria-label="Ponto principal"
            aria-describedby={dica}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={x}
            aria-valuetext={`${x}% a partir da esquerda, ${y}% a partir do topo`}
            onKeyDown={aoTeclar}
            style={{ left: `${x}%`, top: `${y}%` }}
            className="ponto-enquadre absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full"
          />
        </div>
      </div>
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
            ponto.current?.focus();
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
