import { useEffect, useState } from "react";
import { EditorContent } from "@tiptap/react";
import { useToast } from "../ui/Toast";
import { BarraFerramentas } from "./BarraFerramentas";
import { avisoSoImagens } from "./imagens";
import { useEditorRico } from "./useEditorRico";

export function EditorEmbutido({
  conteudo,
  versao,
  leitura,
  acompanhar,
  rotulo,
  className = "",
  comBarra = false,
  focar = false,
  textoVazio,
  aoMudar,
  aoEntrarNoTexto,
  aoSairDoTexto,
}: {
  textoVazio?: string;
  conteudo: string;
  versao?: number;
  leitura?: unknown;
  acompanhar?: (versao: number | undefined) => boolean;
  rotulo: string;
  className?: string;
  comBarra?: boolean;
  focar?: boolean;
  aoMudar: (html: string) => void;
  aoEntrarNoTexto?: () => void;
  aoSairDoTexto?: () => void;
}) {
  const toast = useToast();
  const [ativo, setAtivo] = useState(false);
  const rico = useEditorRico({
    conteudo,
    versao,
    leitura,
    acompanhar,
    rotulo,
    textoVazio,
    aoAtualizar: (e) => aoMudar(e.isEmpty ? "" : e.getHTML()),
    aoRecusar: (arquivos) => toast(avisoSoImagens(arquivos), "erro"),
  });
  const { editor } = rico;

  useEffect(() => {
    if (!focar || !editor) return;
    const espera = setTimeout(() => {
      if (editor.isDestroyed) return;
      try {
        editor.commands.focus("end");
      } catch {
        return;
      }
    }, 30);
    return () => clearTimeout(espera);
  }, [focar, editor]);

  return (
    <div
      onKeyDown={rico.aoTeclar}
      onFocus={() => {
        setAtivo(true);
        aoEntrarNoTexto?.();
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setAtivo(false);
        aoSairDoTexto?.();
      }}
    >
      {comBarra && editor && ativo && (
        <div className="anim-fade mb-2">
          <BarraFerramentas
            compacta
            editor={editor}
            aoImagem={rico.pedirImagem}
            aoFormula={rico.pedirFormula}
            aoLink={rico.abrirLink}
          />
        </div>
      )}
      <EditorContent editor={editor} className={`editor-anotacao ${className}`} />
      {rico.enviandoImagens > 0 && <p className="mt-1 text-xs text-ink-3">Enviando imagem…</p>}
      <div onPointerDown={(e) => e.stopPropagation()}>{rico.elementos}</div>
    </div>
  );
}
