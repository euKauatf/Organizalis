import type { ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  CheckSquare,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from "lucide-react";
import { LINGUAGENS } from "./extensoes";

function Ferramenta({
  rotulo,
  ativo = false,
  desativado = false,
  aoClicar,
  children,
}: {
  rotulo: string;
  ativo?: boolean;
  desativado?: boolean;
  aoClicar: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      aria-pressed={ativo}
      disabled={desativado}
      onMouseDown={(e) => e.preventDefault()}
      onClick={aoClicar}
      className={`inline-grid h-11 w-11 shrink-0 place-items-center rounded-lg transition-colors mouse:h-9 mouse:w-9 disabled:opacity-35 ${
        ativo ? "bg-accent-soft text-accent-text" : "text-ink-3 hover:bg-surface-2 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Separador() {
  return <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-line" />;
}

function AcaoTexto({ aoClicar, perigo, children }: { aoClicar: () => void; perigo?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={aoClicar}
      className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
        perigo ? "text-bad hover:bg-bad-soft" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function BarraFerramentas({
  editor,
  aoImagem,
  aoFormula,
  aoLink,
  compacta = false,
  foco = false,
}: {
  editor: Editor;
  compacta?: boolean;
  foco?: boolean;
  aoImagem: () => void;
  aoFormula: () => void;
  aoLink: () => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      negrito: e.isActive("bold"),
      italico: e.isActive("italic"),
      sublinhado: e.isActive("underline"),
      riscado: e.isActive("strike"),
      destaque: e.isActive("highlight"),
      codigo: e.isActive("code"),
      link: e.isActive("link"),
      lista: e.isActive("bulletList"),
      numerada: e.isActive("orderedList"),
      tarefas: e.isActive("taskList"),
      citacao: e.isActive("blockquote"),
      blocoCodigo: e.isActive("codeBlock"),
      linguagem: String(e.getAttributes("codeBlock").language ?? ""),
      tabela: e.isActive("table"),
      podeDesfazer: !e.isDestroyed && e.can().undo(),
      podeRefazer: !e.isDestroyed && e.can().redo(),
    }),
  });

  const c = () => editor.chain().focus();

  return (
    <div
      className={
        compacta
          ? "border-b border-line/60"
          : `sticky z-20 -mx-1 mb-4 bg-bg/90 px-1 py-2 backdrop-blur md:top-[var(--folga-topo,0px)] ${
              foco ? "top-0" : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3rem)]"
            }`
      }
    >
      <div
        className={`flex items-center gap-0.5 ${
          compacta
            ? "barra-compacta flex-wrap px-1.5 py-1"
            : "barra-arquivo sem-barra rounded-xl border border-line bg-surface p-1.5 shadow-soft md:flex-wrap"
        }`}
      >
        {!compacta && (
          <>
            <Ferramenta rotulo="Desfazer" desativado={!s.podeDesfazer} aoClicar={() => c().undo().run()}>
              <Undo2 size={18} />
            </Ferramenta>
            <Ferramenta rotulo="Refazer" desativado={!s.podeRefazer} aoClicar={() => c().redo().run()}>
              <Redo2 size={18} />
            </Ferramenta>
            <Separador />
            <Ferramenta rotulo="Título 1" ativo={s.h1} aoClicar={() => c().toggleHeading({ level: 1 }).run()}>
              <Heading1 size={19} />
            </Ferramenta>
            <Ferramenta rotulo="Título 2" ativo={s.h2} aoClicar={() => c().toggleHeading({ level: 2 }).run()}>
              <Heading2 size={19} />
            </Ferramenta>
            <Ferramenta rotulo="Título 3" ativo={s.h3} aoClicar={() => c().toggleHeading({ level: 3 }).run()}>
              <Heading3 size={19} />
            </Ferramenta>
            <Separador />
          </>
        )}
        <Ferramenta rotulo="Negrito (Ctrl+B)" ativo={s.negrito} aoClicar={() => c().toggleBold().run()}>
          <Bold size={18} />
        </Ferramenta>
        <Ferramenta rotulo="Itálico (Ctrl+I)" ativo={s.italico} aoClicar={() => c().toggleItalic().run()}>
          <Italic size={18} />
        </Ferramenta>
        <Ferramenta rotulo="Sublinhado (Ctrl+U)" ativo={s.sublinhado} aoClicar={() => c().toggleUnderline().run()}>
          <Underline size={18} />
        </Ferramenta>
        {!compacta && (
          <Ferramenta rotulo="Riscado" ativo={s.riscado} aoClicar={() => c().toggleStrike().run()}>
            <Strikethrough size={18} />
          </Ferramenta>
        )}
        <Ferramenta rotulo="Destacar" ativo={s.destaque} aoClicar={() => c().toggleHighlight().run()}>
          <Highlighter size={18} />
        </Ferramenta>
        <Ferramenta rotulo="Código na linha" ativo={s.codigo} aoClicar={() => c().toggleCode().run()}>
          <Code size={18} />
        </Ferramenta>
        <Ferramenta rotulo="Link" ativo={s.link} aoClicar={aoLink}>
          <Link2 size={18} />
        </Ferramenta>
        <Separador />
        <Ferramenta rotulo="Lista" ativo={s.lista} aoClicar={() => c().toggleBulletList().run()}>
          <List size={19} />
        </Ferramenta>
        {!compacta && (
          <Ferramenta rotulo="Lista numerada" ativo={s.numerada} aoClicar={() => c().toggleOrderedList().run()}>
            <ListOrdered size={19} />
          </Ferramenta>
        )}
        <Ferramenta rotulo="Lista de tarefas" ativo={s.tarefas} aoClicar={() => c().toggleTaskList().run()}>
          <CheckSquare size={18} />
        </Ferramenta>
        {!compacta && (
          <Ferramenta rotulo="Citação" ativo={s.citacao} aoClicar={() => c().toggleBlockquote().run()}>
            <Quote size={18} />
          </Ferramenta>
        )}
        <Separador />
        <Ferramenta rotulo="Bloco de código" ativo={s.blocoCodigo} aoClicar={() => c().toggleCodeBlock().run()}>
          <Code2 size={19} />
        </Ferramenta>
        <Ferramenta rotulo="Fórmula (LaTeX)" aoClicar={aoFormula}>
          <Sigma size={18} />
        </Ferramenta>
        <Ferramenta rotulo="Imagem" aoClicar={aoImagem}>
          <ImageIcon size={18} />
        </Ferramenta>
        {!compacta && (
          <>
            <Ferramenta
              rotulo="Tabela"
              ativo={s.tabela}
              aoClicar={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
            >
              <Table size={18} />
            </Ferramenta>
            <Ferramenta rotulo="Divisória" aoClicar={() => c().setHorizontalRule().run()}>
              <Minus size={19} />
            </Ferramenta>
          </>
        )}
      </div>

      {(s.blocoCodigo || s.tabela) && (
        <div
          className={`anim-pop flex items-center gap-1 overflow-x-auto px-2 py-1.5 ${
            compacta ? "border-t border-line" : "mt-1.5 rounded-xl border border-line bg-surface shadow-soft"
          }`}
        >
          {s.blocoCodigo && (
            <label className="flex items-center gap-2 text-xs font-semibold text-ink-2">
              Linguagem
              <select
                value={s.linguagem}
                onChange={(e) =>
                  c()
                    .updateAttributes("codeBlock", { language: e.target.value || null })
                    .run()
                }
                className="h-8 rounded-lg border border-line bg-surface px-2 text-sm font-medium text-ink focus:border-accent focus:outline-none"
              >
                {LINGUAGENS.map(([valor, nome]) => (
                  <option key={valor} value={valor}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          {s.tabela && (
            <>
              <span className="mr-1 shrink-0 text-xs font-semibold text-ink-3">Tabela</span>
              <AcaoTexto aoClicar={() => c().addRowAfter().run()}>+ Linha</AcaoTexto>
              <AcaoTexto aoClicar={() => c().addColumnAfter().run()}>+ Coluna</AcaoTexto>
              <AcaoTexto aoClicar={() => c().deleteRow().run()}>− Linha</AcaoTexto>
              <AcaoTexto aoClicar={() => c().deleteColumn().run()}>− Coluna</AcaoTexto>
              <AcaoTexto aoClicar={() => c().toggleHeaderRow().run()}>Cabeçalho</AcaoTexto>
              <AcaoTexto perigo aoClicar={() => c().deleteTable().run()}>
                Apagar tabela
              </AcaoTexto>
            </>
          )}
        </div>
      )}
    </div>
  );
}
