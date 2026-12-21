import { useState, type FormEvent } from "react";
import { FileText, Folder } from "lucide-react";
import { Abas, Botao, Campo, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { CORES_ANOTACAO, primeiroEmoji } from "./aparencia";

type Tipo = "pasta" | "arquivo";

const campoEstilo =
  "mt-0 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-ink focus:border-accent focus:outline-none";

export function NovoItemModal({
  aberto,
  paiId,
  aoFechar,
  aoCriado,
}: {
  aberto: boolean;
  paiId: number | null;
  aoFechar: () => void;
  aoCriado: (id: number, tipo: Tipo) => void;
}) {
  const toast = useToast();
  const [tipo, setTipo] = useState<Tipo>("pasta");
  const [titulo, setTitulo] = useState("");
  const [emoji, setEmoji] = useState("📝");
  const [cor, setCor] = useState(CORES_ANOTACAO[0].hex);
  const [enviando, setEnviando] = useState(false);

  const limpar = () => {
    setTipo("pasta");
    setTitulo("");
    setEmoji("📝");
    setCor(CORES_ANOTACAO[0].hex);
  };

  const fechar = () => {
    limpar();
    aoFechar();
  };

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    const nome = titulo.trim();
    if (!nome || enviando) return;
    setEnviando(true);
    try {
      const { id } = await api<{ id: number }>("/api/anotacoes", {
        method: "POST",
        body: { titulo: nome, emoji: primeiroEmoji(emoji) || "📝", cor, tipo, parent_id: paiId },
      });
      toast(tipo === "pasta" ? "Pasta criada." : "Arquivo criado.");
      limpar();
      aoCriado(id, tipo);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal aberto={aberto} aoFechar={fechar} titulo="Novo item">
      <form onSubmit={criar} className="space-y-5">
        <Abas
          abas={[
            { id: "pasta", rotulo: "Pasta", icone: <Folder size={16} /> },
            { id: "arquivo", rotulo: "Arquivo", icone: <FileText size={16} /> },
          ]}
          atual={tipo}
          aoMudar={setTipo}
        />

        <div className="flex gap-3">
          <Campo rotulo="Ícone" className="w-24 shrink-0">
            <input
              type="text"
              value={emoji}
              onChange={(e) =>
                setEmoji(primeiroEmoji(e.target.value.slice(emoji.length)) || primeiroEmoji(e.target.value))
              }
              className={`${campoEstilo} text-center text-2xl`}
            />
          </Campo>
          <Campo rotulo="Nome" className="min-w-0 flex-1">
            <input
              required
              autoFocus
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={tipo === "pasta" ? "Ex.: Faculdade" : "Ex.: Resumo de história"}
              className={campoEstilo}
            />
          </Campo>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-2">Cor</legend>
          <div className="flex flex-wrap gap-2.5">
            {CORES_ANOTACAO.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={c.nome}
                aria-pressed={cor === c.hex}
                onClick={() => setCor(c.hex)}
                style={{ backgroundColor: c.hex }}
                className={`h-10 w-10 rounded-full border border-line transition-transform ${
                  cor === c.hex ? "scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface" : "hover:scale-110"
                }`}
              />
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2 pt-1">
          <Botao type="button" variante="secundario" onClick={fechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={enviando}>
            Criar {tipo === "pasta" ? "pasta" : "arquivo"}
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
