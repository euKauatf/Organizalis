import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { mensagemDeErro } from "../../lib/api";
import { capturarAtalho, teclasDoAtalho, type Atalho } from "../../lib/atalhos";
import { Tecla } from "./Pecas";

export function GravarAtalho({
  rotulo,
  atual,
  padrao,
  aoGravar,
}: {
  rotulo: string;
  atual: Atalho;
  padrao: Atalho;
  aoGravar: (atalho: Atalho) => Promise<void>;
}) {
  const [gravando, setGravando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ehPadrao = teclasDoAtalho(atual).join("+") === teclasDoAtalho(padrao).join("+");

  const gravar = async (atalho: Atalho) => {
    setSalvando(true);
    try {
      await aoGravar(atalho);
      setErro(null);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setSalvando(false);
    }
  };

  useEffect(() => {
    if (!gravando) return;
    const aoTeclar = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        setGravando(false);
        setErro(null);
        return;
      }
      const captura = capturarAtalho(e);
      if (captura.tipo === "incompleto") return;
      if (captura.tipo === "erro") {
        setErro(captura.mensagem);
        return;
      }
      setGravando(false);
      gravar(captura.atalho);
    };
    window.addEventListener("keydown", aoTeclar, true);
    return () => window.removeEventListener("keydown", aoTeclar, true);
  });

  return (
    <div className="flex flex-col items-start gap-1.5 @xl:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label={gravando ? `${rotulo}: aperte as teclas novas` : `${rotulo}: ${teclasDoAtalho(atual).join("+")}. Clique para trocar`}
          onClick={() => {
            setErro(null);
            setGravando((g) => !g);
          }}
          onBlur={() => setGravando(false)}
          disabled={salvando}
          className={`flex min-h-10 items-center gap-1 rounded-xl border px-2.5 transition-colors ${
            gravando ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2"
          }`}
        >
          {salvando ? (
            <Loader2 size={16} className="animate-spin text-ink-3" />
          ) : gravando ? (
            <span className="px-1 text-sm font-medium text-accent-text">Aperte as teclas…</span>
          ) : (
            teclasDoAtalho(atual).map((t) => <Tecla key={t}>{t}</Tecla>)
          )}
        </button>
        {!ehPadrao && !gravando && (
          <button
            type="button"
            onClick={() => gravar(padrao)}
            disabled={salvando}
            className="min-h-10 rounded-lg px-2 text-sm text-ink-3 transition-colors hover:text-ink"
          >
            Voltar ao padrão
          </button>
        )}
      </div>
      <p aria-live="polite" className={`text-xs ${erro ? "text-bad" : "text-ink-3"}`}>
        {erro ?? (gravando ? "Esc cancela." : "")}
      </p>
    </div>
  );
}
