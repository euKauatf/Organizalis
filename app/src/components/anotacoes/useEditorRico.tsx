import { useEffect, useId, useRef, useState } from "react";
import { useEditor, type Editor } from "@tiptap/react";
import "katex/dist/katex.min.css";
import { useToast } from "../ui/Toast";
import { BalaoLink } from "./BalaoLink";
import { MenuComandos } from "./MenuComandos";
import { ModalFormula, type PedidoFormula } from "./ModalFormula";
import { ModalLink } from "./ModalLink";
import { criarExtensoes } from "./extensoes";
import { trocarConteudo } from "./trocarConteudo";
import type { EstadoMenu } from "./menuBarra";
import { abrirEndereco } from "../../lib/abrirEndereco";
import { API_AGENDA_URL, mensagemDeErro } from "../../lib/api";
import { enviarImagem, imagensDe, nomeSemExtensao, outrosArquivos } from "./imagens";

export function useEditorRico({
  conteudo,
  versao,
  leitura,
  acompanhar,
  rotulo,
  textoVazio,
  aoAtualizar,
  aoRecusar,
}: {
  conteudo: string;
  versao?: number;
  /** Muda a cada releitura, para tentar de novo o que foi recusado enquanto se escrevia. */
  leitura?: unknown;
  acompanhar?: (versao: number | undefined) => boolean;
  rotulo: string;
  textoVazio?: string;
  aoAtualizar: (editor: Editor) => void;
  aoRecusar?: (arquivos: File[]) => void;
}) {
  const toast = useToast();
  const [menu, setMenu] = useState<EstadoMenu | null>(null);
  const [formula, setFormula] = useState<PedidoFormula | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [linkClicado, setLinkClicado] = useState<{ ancora: HTMLAnchorElement; pos: number } | null>(null);
  const [enviandoImagens, setEnviandoImagens] = useState(0);
  const idArquivo = useId();
  const abrir = (endereco: string) =>
    abrirEndereco(endereco).catch((erro) => toast(mensagemDeErro(erro), "erro"));
  const abrirRef = useRef(abrir);
  const enviarRef = useRef<(arquivos: File[], pos?: number) => void>(() => {});
  const atualizarRef = useRef(aoAtualizar);
  const acompanharRef = useRef(acompanhar);
  const recusarRef = useRef(aoRecusar);

  const recusar = (lista: FileList | null | undefined): boolean => {
    const outros = outrosArquivos(lista);
    if (outros.length === 0 || !recusarRef.current) return false;
    recusarRef.current(outros);
    return true;
  };

  const pedirImagem = () => document.getElementById(idArquivo)?.click();
  const pedirFormula = () => setFormula({ tipo: "bloco", latex: "" });

  const editor = useEditor({
    extensions: criarExtensoes({
      menu: {
        acoes: {
          pedirImagem: () => document.getElementById(idArquivo)?.click(),
          pedirFormula: (tipo) => setFormula({ tipo, latex: "" }),
        },
        aoMudar: setMenu,
      },
      aoClicarFormula: (tipo, latex, pos) => setFormula({ tipo, latex, pos }),
      textoVazio,
    }),
    content: conteudo,
    editorProps: {
      attributes: { class: "focus:outline-none", "aria-label": rotulo },
      handleClick: (view, _pos, evento) => {
        const ancora = (evento.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
        if (!ancora || evento.button !== 0) return false;
        if (evento.ctrlKey || evento.metaKey) {
          evento.preventDefault();
          void abrirRef.current(ancora.href);
          return true;
        }
        setLinkClicado({ ancora, pos: view.posAtDOM(ancora, 0) });
        return false;
      },
      handlePaste: (_view, evento) => {
        const dados = evento.clipboardData;
        const arquivos = imagensDe(dados?.files);
        const temTexto = Boolean(dados?.getData("text/plain").trim() || dados?.getData("text/html").trim());
        if (temTexto) return false;
        const recusou = recusar(dados?.files);
        if (arquivos.length === 0) return recusou;
        enviarRef.current(arquivos);
        return true;
      },
      handleDrop: (view, evento, _fatia, movido) => {
        const arquivos = imagensDe(evento.dataTransfer?.files);
        if (movido) return false;
        const recusou = recusar(evento.dataTransfer?.files);
        if (arquivos.length === 0 && !recusou) return false;
        evento.preventDefault();
        if (arquivos.length === 0) return true;
        const pos = view.posAtCoords({ left: evento.clientX, top: evento.clientY })?.pos;
        enviarRef.current(arquivos, pos);
        return true;
      },
    },
    onUpdate: ({ editor: atualizado }) => {
      setLinkClicado(null);
      atualizarRef.current(atualizado);
    },
  });

  const enviarImagens = async (arquivos: File[], pos?: number) => {
    if (!editor) return;
    setEnviandoImagens((n) => n + arquivos.length);
    for (const arquivo of arquivos) {
      try {
        const url = await enviarImagem(arquivo);
        const imagem = { type: "image", attrs: { src: API_AGENDA_URL + url, alt: nomeSemExtensao(arquivo.name) } };
        if (pos !== undefined) editor.chain().focus().insertContentAt(pos, imagem).run();
        else editor.chain().focus().insertContent(imagem).run();
      } catch (erro) {
        toast(mensagemDeErro(erro), "erro");
      } finally {
        setEnviandoImagens((n) => n - 1);
      }
    }
  };

  useEffect(() => {
    enviarRef.current = enviarImagens;
    abrirRef.current = abrir;
    atualizarRef.current = aoAtualizar;
    acompanharRef.current = acompanhar;
    recusarRef.current = aoRecusar;
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || !acompanharRef.current?.(versao)) return;
    trocarConteudo(editor, conteudo);
  }, [editor, conteudo, versao, leitura]);

  const abrirLink = () => {
    if (editor) setLink(String(editor.getAttributes("link").href ?? ""));
  };

  const editarLinkClicado = () => {
    if (!editor || !linkClicado) return;
    editor.chain().focus().setTextSelection(linkClicado.pos + 1).run();
    setLinkClicado(null);
    abrirLink();
  };

  const salvarFormula = (latex: string) => {
    if (!editor || !formula) return;
    const c = editor.chain().focus();
    if (formula.pos !== undefined) {
      if (formula.tipo === "bloco") c.updateBlockMath({ latex, pos: formula.pos }).run();
      else c.updateInlineMath({ latex, pos: formula.pos }).run();
    } else if (formula.tipo === "bloco") c.insertBlockMath({ latex }).run();
    else c.insertInlineMath({ latex }).run();
    setFormula(null);
  };

  const removerFormula = () => {
    if (!editor || formula?.pos === undefined) return;
    const c = editor.chain().focus();
    if (formula.tipo === "bloco") c.deleteBlockMath({ pos: formula.pos }).run();
    else c.deleteInlineMath({ pos: formula.pos }).run();
    setFormula(null);
  };

  const salvarLink = (url: string) => {
    if (!editor) return;
    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLink(null);
  };

  const elementos = (
    <>
      <input
        id={idArquivo}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          const arquivos = imagensDe(e.target.files);
          recusar(e.target.files);
          e.target.value = "";
          if (arquivos.length) enviarImagens(arquivos);
        }}
      />
      <MenuComandos estado={menu} />
      {linkClicado && (
        <BalaoLink
          key={linkClicado.pos}
          ancora={linkClicado.ancora}
          aoAbrir={() => {
            setLinkClicado(null);
            void abrir(linkClicado.ancora.href);
          }}
          aoEditar={editarLinkClicado}
          aoFechar={() => setLinkClicado(null)}
        />
      )}
      {formula && (
        <ModalFormula
          key={`${formula.tipo}-${formula.pos ?? "novo"}`}
          pedido={formula}
          aoSalvar={salvarFormula}
          aoRemover={removerFormula}
          aoFechar={() => setFormula(null)}
        />
      )}
      {link !== null && (
        <ModalLink
          inicial={link}
          aoAbrir={abrir}
          aoSalvar={salvarLink}
          aoRemover={() => {
            editor?.chain().focus().extendMarkRange("link").unsetLink().run();
            setLink(null);
          }}
          aoFechar={() => setLink(null)}
        />
      )}
    </>
  );

  const aoTeclar = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      abrirLink();
    }
  };

  return { editor, enviandoImagens, pedirImagem, pedirFormula, abrirLink, aoTeclar, elementos };
}
