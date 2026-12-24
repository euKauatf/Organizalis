import { useEffect, useRef } from "react";
import { EditorContent } from "@tiptap/react";
import { BarraFerramentas } from "../anotacoes/BarraFerramentas";
import { useEditorRico } from "../anotacoes/useEditorRico";
import type { NotaRapida } from "./notas";

export function EditorNota({
  nota,
  aoMudar,
  aoSalvar,
  pedidoSalvar,
}: {
  nota: NotaRapida;
  pedidoSalvar: number;
  aoMudar: (html: string) => void;
  aoSalvar: (html: string) => void;
}) {
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendente = useRef<string | null>(null);
  const mudarRef = useRef(aoMudar);

  const rico = useEditorRico({
    conteudo: nota.html,
    rotulo: "Texto da nota rápida",
    aoAtualizar: (editor) => {
      pendente.current = editor.getHTML();
      clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => {
        if (pendente.current !== null) mudarRef.current(pendente.current);
        pendente.current = null;
      }, 400);
    },
  });
  const editor = rico.editor;

  useEffect(() => {
    mudarRef.current = aoMudar;
  });

  const salvarAgora = () => {
    if (!editor) return;
    const html = editor.getHTML();
    clearTimeout(temporizador.current);
    pendente.current = null;
    mudarRef.current(html);
    aoSalvar(html);
  };

  const salvarRef = useRef(salvarAgora);
  useEffect(() => {
    salvarRef.current = salvarAgora;
  });

  const pedidoVisto = useRef(pedidoSalvar);
  useEffect(() => {
    if (pedidoSalvar === pedidoVisto.current) return;
    pedidoVisto.current = pedidoSalvar;
    salvarRef.current();
  }, [pedidoSalvar]);

  useEffect(() => {
    if (!editor) return;
    const espera = setTimeout(() => {
      if (editor.isDestroyed) return;
      try {
        editor.commands.focus("end");
      } catch {
        return;
      }
    }, 0);
    return () => clearTimeout(espera);
  }, [editor]);

  useEffect(() => {
    return () => {
      clearTimeout(temporizador.current);
      if (pendente.current !== null) mudarRef.current(pendente.current);
    };
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={rico.aoTeclar}>
      {editor && (
        <BarraFerramentas
          compacta
          editor={editor}
          aoImagem={rico.pedirImagem}
          aoFormula={rico.pedirFormula}
          aoLink={rico.abrirLink}
        />
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" onClick={() => editor?.commands.focus()}>
        <EditorContent editor={editor} className="editor-anotacao editor-nota" />
      </div>
      <p className="shrink-0 border-t border-line/60 px-3 py-1.5 text-micro text-ink-2">
        {rico.enviandoImagens > 0 ? (
          "Enviando imagem…"
        ) : (
          <>
            Fica guardada aqui até você salvar.
            <span className="pointer-coarse:hidden"> Ctrl+S salva, / insere blocos.</span>
          </>
        )}
      </p>
      {rico.elementos}
    </div>
  );
}
