import { Modal } from "../ui";
import { MODELOS } from "../../lib/layout";

export function ModelosTela({
  aoFechar,
  aoEscolher,
}: {
  aoFechar: () => void;
  aoEscolher: (id: string) => void;
}) {
  return (
    <Modal aberto titulo="Modelos de tela" aoFechar={aoFechar} largura="max-w-2xl">
      <p className="mb-4 text-sm text-ink-3">
        O modelo substitui os blocos da tela. Suas notas, compromissos e finanças continuam salvos, e dá para desfazer logo depois.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {MODELOS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => aoEscolher(m.id)}
            className="flex flex-col gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-accent hover:bg-surface-2"
          >
            <div className="grid grid-cols-12 gap-1 rounded-lg bg-bg p-2" style={{ gridAutoRows: "6px" }}>
              {m.caixas.map((c, i) => (
                <div
                  key={i}
                  className={`rounded-[3px] ${
                    c.tipo === "vazia" ? "border border-dashed border-ink-3" : "bg-accent-soft"
                  }`}
                  style={{ gridColumn: `span ${c.cs}`, gridRow: `span ${c.rs}` }}
                />
              ))}
            </div>
            <div>
              <p className="font-semibold">{m.nome}</p>
              <p className="text-sm text-ink-3">{m.descricao}</p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
