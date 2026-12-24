import { useEffect, useRef, useState } from "react";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";
import { criarCaneta, type Gravacao } from "./caneta";
import { useAvisosDaNota, vaiDepois } from "./useAvisosDaNota";
import { useGravacaoAdiada } from "./useGravacaoAdiada";

export function useTextoDaNota({
  item,
  camposDe = (conteudo) => ({ conteudo }),
  aoSalvar,
  aoSeparar,
}: {
  item: ItemAnotacao;
  camposDe?: (conteudo: string) => Partial<ItemAnotacao>;
  aoSalvar?: (mudanca: Partial<ItemAnotacao>) => void;
  aoSeparar: (verCopia?: number) => void;
}) {
  const toast = useToast();
  const [caneta] = useState(() => criarCaneta(item));
  const escrevendo = useRef(false);
  const naTela = useRef(true);
  const avisouFalha = useRef(false);

  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  const avisarCopia = (gravacao: Gravacao) =>
    toast(
      "Esse texto mudou em outro lugar. O que você escreveu ficou num cartão à parte, no fim da pasta.",
      "erro",
      { rotulo: "Ver a cópia", aoClicar: () => aoSeparar(gravacao.id) },
    );
  const { avisarLixeira, avisarPerda } = useAvisosDaNota(caneta, avisarCopia);

  const { agendar, gravarJa, pendente } = useGravacaoAdiada(async (conteudo: string, aoSair) => {
    const campos = camposDe(conteudo);
    const pedido = caneta.gravar(campos, aoSair);
    const vez = caneta.vez();
    try {
      const gravacao = await pedido;
      if (!gravacao) return;
      avisouFalha.current = false;
      if (gravacao.na_lixeira) avisarLixeira(gravacao.id);
      if (!gravacao.copia && !gravacao.mudou_depois) aoSalvar?.({ ...campos, versao: gravacao.versao });
      if (!gravacao.separou) return;
      avisarCopia(gravacao);
      if (naTela.current && !escrevendo.current) aoSeparar();
    } catch (erro) {
      if (caneta.vez() !== vez) return;
      if (!naTela.current) avisarPerda(campos, erro);
      else if (!avisouFalha.current) {
        avisouFalha.current = true;
        if (vaiDepois(erro, caneta)) toast("Sem conexão agora. O texto está guardado neste aparelho, e eu continuo tentando.", "erro");
        else toast(mensagemDeErro(erro), "erro");
      }
      throw erro;
    }
  });

  useEffect(() => {
    const aoSair = (e: BeforeUnloadEvent) => {
      if (pendente() && !caneta.guardou()) e.preventDefault();
    };
    window.addEventListener("beforeunload", aoSair);
    return () => window.removeEventListener("beforeunload", aoSair);
  });

  return {
    agendar,
    acompanhar: (versao: number | undefined) => !pendente() && caneta.acompanhar(versao),
    aoEntrarNoTexto: () => {
      escrevendo.current = true;
    },
    aoSairDoTexto: async () => {
      escrevendo.current = false;
      if (!caneta.separada()) return;
      await gravarJa();
      aoSeparar();
    },
  };
}
