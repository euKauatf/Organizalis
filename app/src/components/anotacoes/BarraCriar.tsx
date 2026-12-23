import type { ReactNode } from "react";
import { FilePlus2, FolderPlus, ImagePlus, StickyNote } from "lucide-react";

function Opcao({
  rotulo,
  dica,
  icone,
  ocupado,
  aoClicar,
}: {
  rotulo: string;
  dica: string;
  icone: ReactNode;
  ocupado?: boolean;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      title={dica}
      aria-label={dica}
      disabled={ocupado}
      onClick={aoClicar}
      className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm max-sm:h-13 max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-xs font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-55"
    >
      {icone}
      <span>{rotulo}</span>
    </button>
  );
}

export function BarraCriar({
  enviandoImagens,
  aoPasta,
  aoArquivo,
  aoTexto,
  aoImagem,
}: {
  enviandoImagens: number;
  aoPasta: () => void;
  aoArquivo: () => void;
  aoTexto: () => void;
  aoImagem: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Criar"
      className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-soft max-sm:w-full"
    >
      <Opcao rotulo="Pasta" dica="Nova pasta" icone={<FolderPlus size={17} />} aoClicar={aoPasta} />
      <Opcao rotulo="Arquivo" dica="Novo arquivo" icone={<FilePlus2 size={17} />} aoClicar={aoArquivo} />
      <Opcao rotulo="Texto" dica="Novo texto" icone={<StickyNote size={17} />} aoClicar={aoTexto} />
      <Opcao
        rotulo={enviandoImagens > 0 ? "Enviando…" : "Imagem"}
        dica="Adicionar imagens"
        icone={<ImagePlus size={17} />}
        ocupado={enviandoImagens > 0}
        aoClicar={aoImagem}
      />
    </div>
  );
}
