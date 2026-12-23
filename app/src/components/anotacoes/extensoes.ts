import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Mathematics from "@tiptap/extension-mathematics";
import { common, createLowlight } from "lowlight";
import { API_AGENDA_URL } from "../../lib/api";
import { MenuBarra, type OpcoesMenu, type TipoFormula } from "./menuBarra";

const lowlight = createLowlight(common);

export const LINGUAGENS: [string, string][] = [
  ["", "Automático"],
  ["plaintext", "Texto puro"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["python", "Python"],
  ["java", "Java"],
  ["c", "C"],
  ["cpp", "C++"],
  ["csharp", "C#"],
  ["rust", "Rust"],
  ["go", "Go"],
  ["sql", "SQL"],
  ["bash", "Terminal"],
  ["json", "JSON"],
  ["xml", "HTML / XML"],
  ["css", "CSS"],
  ["yaml", "YAML"],
  ["markdown", "Markdown"],
];

export function enderecoImagem(src: string | null): string | null {
  if (!src) return src;
  const achado = src.match(/\/arquivos\/[^?#]+$/);
  return achado ? API_AGENDA_URL + achado[0] : src;
}

const Imagem = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: (elemento: HTMLElement) => enderecoImagem(elemento.getAttribute("src")),
      },
    };
  },
});

export function criarExtensoes({
  menu,
  aoClicarFormula,
  textoVazio,
}: {
  menu: OpcoesMenu;
  aoClicarFormula: (tipo: TipoFormula, latex: string, pos: number) => void;
  textoVazio?: string;
}) {
  return [
    StarterKit.configure({
      codeBlock: false,
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading" ? "Título" : (textoVazio ?? "Escreva algo ou digite / para escolher um bloco"),
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: true } }),
    Highlight,
    Imagem.configure({
      resize: {
        enabled: true,
        directions: ["bottom-right", "bottom-left"],
        minWidth: 80,
        minHeight: 40,
        alwaysPreserveAspectRatio: true,
      },
    }),
    CodeBlockLowlight.configure({ lowlight }),
    Mathematics.configure({
      katexOptions: { throwOnError: false },
      blockOptions: { onClick: (node, pos) => aoClicarFormula("bloco", String(node.attrs.latex ?? ""), pos) },
      inlineOptions: { onClick: (node, pos) => aoClicarFormula("linha", String(node.attrs.latex ?? ""), pos) },
    }),
    MenuBarra.configure(menu),
  ];
}
