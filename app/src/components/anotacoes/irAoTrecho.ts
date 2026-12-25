import type { Editor } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { semAcento, termosDe } from "./achar";

const chave = new PluginKey<DecorationSet>("achadosDaBusca");
const CLASSE = "achado-da-busca";
const MAXIMO = 300;
const ACOMPANHAR_MS = 4_000;
const GESTOS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

interface Achado {
  de: number;
  ate: number;
  formula: boolean;
}

function acharNaNota(nota: Node, termo: string): Achado[] {
  const achados: Achado[] = [];
  nota.descendants((no, pos) => {
    if (typeof no.attrs.latex === "string") {
      if (semAcento(no.attrs.latex).includes(termo)) achados.push({ de: pos, ate: pos + no.nodeSize, formula: true });
      return false;
    }
    if (!no.isTextblock) return true;
    const texto = semAcento(no.textBetween(0, no.content.size, undefined, "\ufffc")).replace(/\s/g, " ");
    for (let i = texto.indexOf(termo); i >= 0; i = texto.indexOf(termo, i + termo.length)) {
      const de = pos + 1 + i;
      achados.push({ de, ate: de + termo.length, formula: false });
    }
    return true;
  });
  return achados;
}

function marcar(editor: Editor, achados: Achado[]) {
  const marcas = achados.map(({ de, ate, formula }) =>
    formula ? Decoration.node(de, ate, { class: CLASSE }) : Decoration.inline(de, ate, { class: CLASSE }),
  );
  editor.unregisterPlugin(chave);
  editor.registerPlugin(
    new Plugin<DecorationSet>({
      key: chave,
      state: {
        init: (_, { doc }) => DecorationSet.create(doc, marcas),
        apply: (mudanca, antes) => (mudanca.docChanged || mudanca.selectionSet ? DecorationSet.empty : antes),
      },
      props: { decorations: (estado) => chave.getState(estado) },
    }),
  );
}

/** Marca o que foi procurado e rola até o primeiro. As marcas somem ao clicar no texto ou escrever. */
export function irAoTrecho(editor: Editor, busca: string) {
  if (editor.isDestroyed) return;
  const { doc } = editor.state;
  const termos = termosDe(busca);
  const frase = acharNaNota(doc, termos.join(" "));
  const achados = frase.length > 0 ? frase : termos.flatMap((termo) => acharNaNota(doc, termo));
  if (achados.length === 0) return;
  achados.sort((a, b) => a.de - b.de);
  marcar(editor, achados.slice(0, MAXIMO));

  const texto = editor.view.dom;
  const centralizar = () =>
    texto.querySelector(`.${CLASSE}`)?.scrollIntoView({ block: "center", behavior: "instant" });
  const observador = new ResizeObserver(centralizar);
  const parar = () => {
    clearTimeout(limite);
    observador.disconnect();
    GESTOS.forEach((gesto) => window.removeEventListener(gesto, parar));
  };
  const limite = setTimeout(parar, ACOMPANHAR_MS);
  GESTOS.forEach((gesto) => window.addEventListener(gesto, parar, { passive: true }));
  centralizar();
  observador.observe(texto);
}
