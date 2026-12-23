import { useRef } from "react";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";
import { notaMudou, type Caneta, type Gravacao } from "./caneta";

export function useAvisosDaNota(caneta: Caneta, avisarCopia: (gravacao: Gravacao) => void) {
  const toast = useToast();
  const avisouLixeira = useRef(false);

  const avisarLixeira = (id: number) => {
    if (avisouLixeira.current) return;
    avisouLixeira.current = true;
    toast("Esta nota está na lixeira. O que você escreve continua salvo, mas some com ela em 30 dias.", "erro", {
      rotulo: "Tirar da lixeira",
      aoClicar: async () => {
        try {
          await api(`/api/anotacoes/${id}/restaurar`, { method: "PUT" });
          toast("A nota saiu da lixeira.");
          notaMudou();
        } catch (erro) {
          toast(mensagemDeErro(erro), "erro");
        }
        avisouLixeira.current = false;
      },
    });
  };

  const avisarPerda = (campos: Partial<ItemAnotacao>, texto = "Não consegui salvar o que você escreveu.") => {
    const vez = caneta.vez();
    const insistir = async () => {
      if (caneta.vez() !== vez) return;
      try {
        const gravacao = await caneta.gravar(campos);
        if (!gravacao) return;
        if (gravacao.separou) avisarCopia(gravacao);
        else toast("Salvo.");
        notaMudou();
      } catch (erro) {
        avisarPerda(campos, mensagemDeErro(erro));
      }
    };
    toast(texto, "erro", { rotulo: "Tentar de novo", aoClicar: insistir });
  };

  return { avisarLixeira, avisarPerda };
}
