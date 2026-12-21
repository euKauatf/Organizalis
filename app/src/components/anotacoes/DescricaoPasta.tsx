import { useToast } from "../ui/Toast";
import { EditorEmbutido } from "./EditorEmbutido";
import { useGravacaoAdiada } from "./useGravacaoAdiada";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

export function DescricaoPasta({ pasta }: { pasta: ItemAnotacao }) {
  const toast = useToast();
  const agendar = useGravacaoAdiada(async (conteudo: string) => {
    try {
      await api(`/api/anotacoes/${pasta.id}`, { method: "PUT", body: { conteudo } });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  });

  return (
    <section
      aria-label="Página da pasta"
      className="-mx-3 mb-6 rounded-2xl border border-transparent p-3 transition-colors focus-within:border-line focus-within:bg-surface"
    >
      <EditorEmbutido
        conteudo={pasta.conteudo ?? ""}
        rotulo={`Texto da pasta ${pasta.titulo}`}
        className="editor-pasta"
        comBarra
        textoVazio="Escreva sobre esta pasta, ou digite / para inserir um bloco"
        aoMudar={agendar}
      />
    </section>
  );
}
