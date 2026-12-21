import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion, type SuggestionProps } from "@tiptap/suggestion";
import {
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Sigma,
  Table,
  Variable,
  type LucideIcon,
} from "lucide-react";

export type TipoFormula = "bloco" | "linha";

export interface Comando {
  id: string;
  rotulo: string;
  descricao: string;
  icone: LucideIcon;
  termos: string;
  executar: (editor: Editor, range: Range) => void;
}

export interface AcoesMenu {
  pedirImagem: () => void;
  pedirFormula: (tipo: TipoFormula) => void;
}

export interface EstadoMenu {
  itens: Comando[];
  indice: number;
  retangulo: () => DOMRect | null;
  escolher: (comando: Comando) => void;
  destacar: (indice: number) => void;
}

export interface OpcoesMenu {
  acoes: AcoesMenu;
  aoMudar: (estado: EstadoMenu | null) => void;
}

const chave = new PluginKey("menuBarra");

function semAcento(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function listarComandos(acoes: AcoesMenu): Comando[] {
  const base = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range);
  return [
    {
      id: "texto",
      rotulo: "Texto",
      descricao: "Parágrafo comum",
      icone: Pilcrow,
      termos: "paragrafo",
      executar: (e, r) => base(e, r).setParagraph().run(),
    },
    {
      id: "h1",
      rotulo: "Título 1",
      descricao: "Título grande de seção",
      icone: Heading1,
      termos: "h1 titulo cabecalho",
      executar: (e, r) => base(e, r).setNode("heading", { level: 1 }).run(),
    },
    {
      id: "h2",
      rotulo: "Título 2",
      descricao: "Título médio",
      icone: Heading2,
      termos: "h2 subtitulo",
      executar: (e, r) => base(e, r).setNode("heading", { level: 2 }).run(),
    },
    {
      id: "h3",
      rotulo: "Título 3",
      descricao: "Título pequeno",
      icone: Heading3,
      termos: "h3",
      executar: (e, r) => base(e, r).setNode("heading", { level: 3 }).run(),
    },
    {
      id: "lista",
      rotulo: "Lista",
      descricao: "Lista com marcadores",
      icone: List,
      termos: "marcadores bullet",
      executar: (e, r) => base(e, r).toggleBulletList().run(),
    },
    {
      id: "numerada",
      rotulo: "Lista numerada",
      descricao: "Lista com 1, 2, 3",
      icone: ListOrdered,
      termos: "numeros ordenada",
      executar: (e, r) => base(e, r).toggleOrderedList().run(),
    },
    {
      id: "tarefas",
      rotulo: "Lista de tarefas",
      descricao: "Itens com caixa de marcar",
      icone: CheckSquare,
      termos: "checklist todo afazeres caixa",
      executar: (e, r) => base(e, r).toggleTaskList().run(),
    },
    {
      id: "citacao",
      rotulo: "Citação",
      descricao: "Trecho destacado",
      icone: Quote,
      termos: "quote",
      executar: (e, r) => base(e, r).toggleBlockquote().run(),
    },
    {
      id: "codigo",
      rotulo: "Código",
      descricao: "Bloco de código com cores",
      icone: Code2,
      termos: "code programacao",
      executar: (e, r) => base(e, r).toggleCodeBlock().run(),
    },
    {
      id: "formula",
      rotulo: "Fórmula",
      descricao: "Equação em LaTeX, em destaque",
      icone: Sigma,
      termos: "latex equacao matematica math katex",
      executar: (e, r) => {
        base(e, r).run();
        acoes.pedirFormula("bloco");
      },
    },
    {
      id: "formula-linha",
      rotulo: "Fórmula na linha",
      descricao: "Equação em LaTeX no meio do texto",
      icone: Variable,
      termos: "latex equacao matematica math inline",
      executar: (e, r) => {
        base(e, r).run();
        acoes.pedirFormula("linha");
      },
    },
    {
      id: "imagem",
      rotulo: "Imagem",
      descricao: "Enviar uma imagem do computador",
      icone: ImageIcon,
      termos: "foto figura upload",
      executar: (e, r) => {
        base(e, r).run();
        acoes.pedirImagem();
      },
    },
    {
      id: "tabela",
      rotulo: "Tabela",
      descricao: "Tabela de 3 por 3",
      icone: Table,
      termos: "table grade",
      executar: (e, r) => base(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      id: "divisoria",
      rotulo: "Divisória",
      descricao: "Linha para separar partes",
      icone: Minus,
      termos: "linha separador hr",
      executar: (e, r) => base(e, r).setHorizontalRule().run(),
    },
  ];
}

function filtrar(comandos: Comando[], busca: string) {
  const termo = semAcento(busca.trim());
  if (!termo) return comandos;
  return comandos.filter((c) => semAcento(`${c.rotulo} ${c.termos}`).includes(termo));
}

export const MenuBarra = Extension.create<OpcoesMenu>({
  name: "menuBarra",

  addOptions() {
    return {
      acoes: { pedirImagem: () => {}, pedirFormula: () => {} },
      aoMudar: () => {},
    };
  },

  addProseMirrorPlugins() {
    const opcoes = this.options;
    const comandos = listarComandos(opcoes.acoes);
    return [
      Suggestion<Comando, Comando>({
        editor: this.editor,
        char: "/",
        pluginKey: chave,
        allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
        items: ({ query }) => filtrar(comandos, query),
        command: ({ editor, range, props }) => props.executar(editor, range),
        render: () => {
          let atual: SuggestionProps<Comando, Comando> | null = null;
          let indice = 0;

          const publicar = () => {
            const p = atual;
            if (!p) return;
            opcoes.aoMudar({
              itens: p.items,
              indice,
              retangulo: () => p.clientRect?.() ?? null,
              escolher: p.command,
              destacar: (novo) => {
                indice = novo;
                publicar();
              },
            });
          };

          return {
            onStart: (p) => {
              atual = p;
              indice = 0;
              publicar();
            },
            onUpdate: (p) => {
              if (p.query !== atual?.query) indice = 0;
              atual = p;
              publicar();
            },
            onExit: () => {
              atual = null;
              opcoes.aoMudar(null);
            },
            onKeyDown: ({ event, view }) => {
              if (event.key === "Escape") {
                exitSuggestion(view, chave);
                return true;
              }
              const total = atual?.items.length ?? 0;
              if (!atual || total === 0) return false;
              if (event.key === "ArrowDown") {
                indice = (indice + 1) % total;
                publicar();
                return true;
              }
              if (event.key === "ArrowUp") {
                indice = (indice - 1 + total) % total;
                publicar();
                return true;
              }
              if (event.key === "Enter" || event.key === "Tab") {
                atual.command(atual.items[Math.min(indice, total - 1)]);
                return true;
              }
              return false;
            },
          };
        },
      }),
    ];
  },
});
