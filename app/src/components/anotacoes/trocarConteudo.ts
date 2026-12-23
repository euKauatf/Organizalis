import { createNodeFromContent, type Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { Fragment, type Node } from "@tiptap/pm/model";

function acharCursor(antes: Node, depois: Node, posicao: number): number | null {
  const { node: bloco, index, offset } = antes.childAfter(posicao);
  if (!bloco) return null;
  let menor = Infinity;
  let cursor: number | null = null;
  let mesmoLugar: number | null = null;
  depois.forEach((outro, inicio, i) => {
    const distancia = Math.abs(i - index);
    if (i === index) mesmoLugar = inicio + Math.min(posicao - offset, outro.nodeSize - 1);
    if (!outro.eq(bloco) || distancia >= menor) return;
    menor = distancia;
    cursor = inicio + posicao - offset;
  });
  return cursor ?? mesmoLugar;
}

export function trocarConteudo(editor: Editor, html: string) {
  const { state, view, schema } = editor;
  const antes = state.doc;
  const novo = createNodeFromContent(html, schema, { slice: false, parseOptions: { preserveWhitespace: "full" } }) as Node;
  if (antes.eq(novo)) return;

  const menor = Math.min(antes.childCount, novo.childCount);
  let comeco = 0;
  while (comeco < menor && antes.child(comeco).eq(novo.child(comeco))) comeco++;
  let fim = 0;
  while (fim < menor - comeco && antes.child(antes.childCount - 1 - fim).eq(novo.child(novo.childCount - 1 - fim))) fim++;

  const tamanho = (blocos: readonly Node[]) => blocos.reduce((soma, bloco) => soma + bloco.nodeSize, 0);
  const deAntes = antes.content.content;
  const troca = state.tr
    .replaceWith(
      tamanho(deAntes.slice(0, comeco)),
      tamanho(deAntes.slice(0, antes.childCount - fim)),
      Fragment.from(novo.content.content.slice(comeco, novo.childCount - fim)),
    )
    .setMeta("addToHistory", false)
    .setMeta("preventUpdate", true);
  const cursor = acharCursor(antes, troca.doc, state.selection.from);
  if (cursor !== null) troca.setSelection(TextSelection.near(troca.doc.resolve(cursor)));
  view.dispatch(troca);
}
