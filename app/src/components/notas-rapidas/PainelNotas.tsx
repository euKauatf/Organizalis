import { useState, type HTMLAttributes, type ReactNode } from "react";
import { Plus, Save, X } from "lucide-react";
import { Botao } from "../ui";
import { EditorNota } from "./EditorNota";
import { PainelSalvar } from "./PainelSalvar";
import { garantirNota, novaNota, notaVazia, tituloDaNota, type EstadoNotas, type NotaRapida } from "./notas";

type DefinirEstado = (novo: EstadoNotas | ((atual: EstadoNotas) => EstadoNotas)) => void;

const botaoCabecalho = "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors";
const corBotao = "text-ink-2 hover:bg-surface/60 hover:text-ink";

export function BotaoCabecalho({
  rotulo,
  onClick,
  ativo,
  children,
}: {
  rotulo: string;
  onClick: () => void;
  ativo?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={rotulo}
      title={rotulo}
      aria-pressed={ativo}
      className={`${botaoCabecalho} ${ativo ? "bg-accent-soft text-accent-text" : corBotao}`}
    >
      {children}
    </button>
  );
}

export function PainelNotas({
  estado,
  setEstado,
  cabecalho,
  inicioCabecalho,
  acoes,
}: {
  estado: EstadoNotas;
  setEstado: DefinirEstado;
  cabecalho?: HTMLAttributes<HTMLDivElement>;
  inicioCabecalho?: ReactNode;
  acoes: ReactNode;
}) {
  const [paraDescartar, setParaDescartar] = useState<NotaRapida | null>(null);
  const [salvando, setSalvando] = useState<{ nota: NotaRapida; html: string } | null>(null);
  const [pedidoSalvar, setPedidoSalvar] = useState(0);

  const ativa = estado.notas.find((n) => n.id === estado.ativa) ?? estado.notas[0];

  const criar = () => {
    const nota = novaNota();
    setSalvando(null);
    setEstado((atual) => ({ ...atual, notas: [...atual.notas, nota], ativa: nota.id }));
  };

  const remover = (id: string) =>
    setEstado((atual) => {
      const resto = atual.notas.filter((n) => n.id !== id);
      if (resto.length === 0) return garantirNota({ ...atual, notas: [] });
      const indice = atual.notas.findIndex((n) => n.id === id);
      const proxima = atual.ativa === id ? resto[Math.max(0, indice - 1)].id : atual.ativa;
      return { ...atual, notas: resto, ativa: proxima };
    });

  const pedirFechar = (nota: NotaRapida) => {
    if (notaVazia(nota)) remover(nota.id);
    else setParaDescartar(nota);
  };

  const atualizarHtml = (id: string, html: string) =>
    setEstado((atual) => ({ ...atual, notas: atual.notas.map((n) => (n.id === id ? { ...n, html } : n)) }));

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!salvando) setPedidoSalvar((n) => n + 1);
        }
      }}
    >
      <div
        {...cabecalho}
        className={`flex shrink-0 items-center gap-1 border-b border-line/60 bg-gold-soft/80 px-2 py-1.5 select-none ${
          cabecalho?.className ?? ""
        }`}
      >
        {inicioCabecalho}
        <div
          role="tablist"
          aria-label="Notas abertas"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {estado.notas.map((nota, i) => {
            const selecionada = nota.id === ativa?.id;
            return (
              <div
                key={nota.id}
                className={`group flex max-w-[150px] shrink-0 items-center rounded-lg text-xs font-semibold transition-colors ${
                  selecionada
                    ? "bg-surface/80 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
                    : "text-ink-2 hover:bg-surface/50"
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selecionada}
                  onClick={() => {
                    setSalvando(null);
                    setEstado((atual) => ({ ...atual, ativa: nota.id }));
                  }}
                  className="min-w-0 truncate py-1.5 pl-2.5 pr-1"
                >
                  {tituloDaNota(nota.html) || `Nota ${i + 1}`}
                </button>
                <button
                  type="button"
                  aria-label="Fechar nota"
                  title="Fechar nota"
                  onClick={() => pedirFechar(nota)}
                  className={`mr-1 grid h-5 w-5 shrink-0 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink ${
                    selecionada ? "" : "pointer-fine:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  }`}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
          <BotaoCabecalho rotulo="Nova nota" onClick={criar}>
            <Plus size={15} />
          </BotaoCabecalho>
        </div>
        <BotaoCabecalho rotulo="Salvar como anotação (Ctrl+S)" onClick={() => setPedidoSalvar((n) => n + 1)}>
          <Save size={16} />
        </BotaoCabecalho>
        {acoes}
      </div>

      {paraDescartar && (
        <div
          role="alertdialog"
          aria-label="Descartar nota"
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/60 bg-bad-soft/70 px-3 py-2 text-sm"
        >
          <span className="min-w-0 flex-1 text-ink">Descartar esta nota? O texto some de vez.</span>
          <Botao tamanho="sm" variante="fantasma" onClick={() => setParaDescartar(null)}>
            Cancelar
          </Botao>
          <Botao
            tamanho="sm"
            variante="perigo"
            onClick={() => {
              remover(paraDescartar.id);
              setParaDescartar(null);
            }}
          >
            Descartar
          </Botao>
        </div>
      )}

      {salvando ? (
        <PainelSalvar
          html={salvando.html}
          aoFechar={() => setSalvando(null)}
          aoSalvo={() => {
            remover(salvando.nota.id);
            setSalvando(null);
          }}
        />
      ) : (
        ativa && (
          <EditorNota
            key={ativa.id}
            nota={ativa}
            aoMudar={(html) => atualizarHtml(ativa.id, html)}
            aoSalvar={(html) => setSalvando({ nota: ativa, html })}
            pedidoSalvar={pedidoSalvar}
          />
        )
      )}
    </div>
  );
}
