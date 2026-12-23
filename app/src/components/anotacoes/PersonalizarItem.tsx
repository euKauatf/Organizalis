import { useState } from "react";
import { Botao, Campo, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { EscolhaCor, EscolhaIcone } from "./EscolhaAparencia";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

type Mudanca = Partial<Pick<ItemAnotacao, "titulo" | "emoji" | "cor">>;

const TITULOS = {
  pasta: "Personalizar a pasta",
  arquivo: "Personalizar o arquivo",
  texto: "Cor do texto",
  imagem: "Renomear a imagem",
};

export function PersonalizarItem({
  item,
  aoFechar,
  aoSalvar,
}: {
  item: ItemAnotacao;
  aoFechar: () => void;
  aoSalvar: (mudanca: Mudanca) => void;
}) {
  const toast = useToast();
  const [titulo, setTitulo] = useState(item.titulo);
  const [emoji, setEmoji] = useState(item.emoji);
  const [cor, setCor] = useState(item.cor);
  const [salvando, setSalvando] = useState(false);
  const temNome = item.tipo !== "texto";
  const temIcone = item.tipo === "pasta" || item.tipo === "arquivo";
  const temCor = item.tipo !== "imagem";
  const nome = titulo.trim();

  const salvar = async () => {
    if (!nome || salvando) return;
    const mudanca: Mudanca = {
      ...(nome !== item.titulo && { titulo: nome }),
      ...(emoji !== item.emoji && { emoji }),
      ...(cor !== item.cor && { cor }),
    };
    if (Object.keys(mudanca).length === 0) return aoFechar();
    setSalvando(true);
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: mudanca });
      aoSalvar(mudanca);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      setSalvando(false);
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={TITULOS[item.tipo]}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
      >
        {temNome && (
          <Campo rotulo="Nome">
            <span className="flex items-center gap-3">
              {temIcone && (
                <span
                  aria-hidden="true"
                  className="amostra-cor grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl"
                  style={{ "--cor": cor } as React.CSSProperties}
                >
                  {emoji}
                </span>
              )}
              <input
                type="text"
                value={titulo}
                maxLength={255}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setTitulo(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-ink focus:border-accent focus:outline-none"
              />
            </span>
          </Campo>
        )}
        {temIcone && <EscolhaIcone emoji={emoji} aoEscolher={setEmoji} />}
        {temCor && <EscolhaCor cor={cor} aoEscolher={setCor} />}
        <RodapeModal>
          <Botao type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando} disabled={!nome}>
            Salvar
          </Botao>
        </RodapeModal>
      </form>
    </Modal>
  );
}
