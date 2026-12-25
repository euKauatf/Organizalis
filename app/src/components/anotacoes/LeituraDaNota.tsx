import { EditorContent, useEditor } from "@tiptap/react";
import "katex/dist/katex.min.css";
import { useToast } from "../ui/Toast";
import { criarExtensoes } from "./extensoes";
import { abrirEndereco } from "../../lib/abrirEndereco";
import { mensagemDeErro } from "../../lib/api";

const SEM_MENU = { acoes: { pedirImagem: () => {}, pedirFormula: () => {} }, aoMudar: () => {} };

export function LeituraDaNota({ html, rotulo }: { html: string; rotulo: string }) {
  const toast = useToast();
  const editor = useEditor({
    editable: false,
    extensions: criarExtensoes({ menu: SEM_MENU, aoClicarFormula: () => {} }),
    content: html,
    editorProps: { attributes: { class: "focus:outline-none", "aria-label": rotulo } },
  });

  return (
    <EditorContent
      editor={editor}
      className="editor-anotacao [&_.ProseMirror]:min-h-0! [&_.ProseMirror>:first-child]:mt-0!"
      onClickCapture={(e) => {
        const link = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
        if (!link) return;
        e.preventDefault();
        abrirEndereco(link.href).catch((erro) => toast(mensagemDeErro(erro), "erro"));
      }}
    />
  );
}
