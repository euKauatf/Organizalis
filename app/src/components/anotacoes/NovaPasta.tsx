import { useState } from "react";
import { Folder, Loader2 } from "lucide-react";

export function NovaPasta({
  aoCriar,
  aoCancelar,
}: {
  aoCriar: (titulo: string) => Promise<boolean>;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);

  const confirmar = async () => {
    const titulo = nome.trim();
    if (!titulo) return aoCancelar();
    setSalvando(true);
    if (!(await aoCriar(titulo))) setSalvando(false);
  };

  return (
    <div className="flex h-full items-center gap-3.5 rounded-2xl border border-dashed border-accent/60 bg-surface p-3.5">
      <span
        aria-hidden="true"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-3"
      >
        {salvando ? <Loader2 size={18} className="animate-spin" /> : <Folder size={18} />}
      </span>
      <input
        autoFocus
        value={nome}
        maxLength={255}
        disabled={salvando}
        aria-label="Nome da nova pasta"
        placeholder="Nome da pasta"
        onChange={(e) => setNome(e.target.value)}
        onBlur={() => !salvando && confirmar()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            confirmar();
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            aoCancelar();
          }
        }}
        className="campo-limpo min-w-0 flex-1 bg-transparent font-semibold text-ink placeholder:font-normal placeholder:text-ink-3 focus:outline-none"
      />
    </div>
  );
}
