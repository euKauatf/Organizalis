import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { Botao, Modal } from "../ui";

export function ModalLink({
  inicial,
  aoAbrir,
  aoSalvar,
  aoRemover,
  aoFechar,
}: {
  inicial: string;
  aoAbrir: (url: string) => void;
  aoSalvar: (url: string) => void;
  aoRemover: () => void;
  aoFechar: () => void;
}) {
  const [url, setUrl] = useState(inicial);

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    const limpo = url.trim();
    if (!limpo) return;
    aoSalvar(/^[a-z][a-z0-9+.-]*:/i.test(limpo) ? limpo : `https://${limpo}`);
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Link">
      <form onSubmit={salvar} className="space-y-5">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-ink-2">Endereço</span>
          <input
            autoFocus
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="exemplo.com"
            className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-ink focus:border-accent focus:outline-none"
          />
        </label>
        {inicial && (
          <button
            type="button"
            onClick={() => aoAbrir(inicial)}
            className="flex min-h-10 max-w-full items-center gap-2 text-sm font-semibold text-accent-text hover:underline"
          >
            <ExternalLink size={15} className="shrink-0" />
            <span className="truncate">Abrir {inicial}</span>
          </button>
        )}
        <div className="flex justify-end gap-2">
          {inicial && (
            <Botao type="button" variante="fantasma" onClick={aoRemover}>
              Tirar link
            </Botao>
          )}
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" disabled={!url.trim()}>
            Salvar
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
