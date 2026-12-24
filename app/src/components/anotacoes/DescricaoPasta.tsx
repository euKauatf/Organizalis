import { EditorEmbutido } from "./EditorEmbutido";
import { useTextoDaNota } from "./useTextoDaNota";
import type { ItemAnotacao } from "../../lib/types";

export function DescricaoPasta({ pasta, aoSeparar }: { pasta: ItemAnotacao; aoSeparar: (verCopia?: number) => void }) {
  const { agendar, acompanhar, aoEntrarNoTexto, aoSairDoTexto } = useTextoDaNota({ item: pasta, aoSeparar });

  return (
    <section
      aria-label="Página da pasta"
      className="-mx-3 mb-6 rounded-2xl border border-transparent p-3 transition-colors focus-within:border-line focus-within:bg-surface"
    >
      <EditorEmbutido
        conteudo={pasta.conteudo ?? ""}
        versao={pasta.versao}
        leitura={pasta}
        acompanhar={acompanhar}
        rotulo={`Texto da pasta ${pasta.titulo}`}
        className="editor-pasta"
        comBarra
        textoVazio="Escreva sobre esta pasta, ou digite / para inserir um bloco"
        aoMudar={agendar}
        aoEntrarNoTexto={aoEntrarNoTexto}
        aoSairDoTexto={aoSairDoTexto}
      />
    </section>
  );
}
