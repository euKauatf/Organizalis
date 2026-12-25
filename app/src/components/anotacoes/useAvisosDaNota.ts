import { useEffect, useRef } from "react";
import { useToast } from "../ui/Toast";
import { api, ApiError, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";
import { notaMudou, type Caneta, type Gravacao } from "./caneta";

const SEM_ESPACO = 507;

/** Sem conexão, sem resposta ou sem sessão: o texto que ficou guardado segue sozinho mais tarde. */
export function vaiDepois(falha: unknown, caneta: Pick<Caneta, "guardou">): boolean {
  if (!caneta.guardou() || !(falha instanceof ApiError)) return false;
  const { status } = falha;
  return status === undefined || status === 401 || (status >= 500 && status !== SEM_ESPACO);
}

export function useAvisosDaNota(caneta: Caneta, avisarCopia: (gravacao: Gravacao) => void) {
  const toast = useToast();
  const avisouLixeira = useRef(false);

  useEffect(() => caneta.segurar(), [caneta]);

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

  const avisarPerda = (campos: Partial<ItemAnotacao>, falha: unknown) => {
    if (vaiDepois(falha, caneta)) {
      toast("O que você escreveu ficou guardado neste aparelho. Mando assim que a conexão voltar.", "erro");
      return;
    }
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
        avisarPerda(campos, erro);
      }
    };
    toast(mensagemDeErro(falha), "erro", { rotulo: "Tentar de novo", aoClicar: insistir });
  };

  return { avisarLixeira, avisarPerda };
}
