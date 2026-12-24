import { useState } from "react";
import { Botao, Confirmar } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { enviarTudo, sairDaConta, soNesteAparelho } from "../../lib/sessao";
import { descreverPerda } from "./perda";

export function BotaoSair({
  depois,
  children,
  ...botao
}: Pick<React.ComponentProps<typeof Botao>, "variante" | "tamanho" | "className"> & {
  depois?: () => void;
  children: React.ReactNode;
}) {
  const toast = useToast();
  const [saindo, setSaindo] = useState(false);
  const [perda, setPerda] = useState<string | null>(null);

  const sair = async (conferir: boolean) => {
    setPerda(null);
    setSaindo(true);
    try {
      if (conferir) {
        await enviarTudo();
        const texto = descreverPerda(soNesteAparelho());
        if (texto) {
          setPerda(texto);
          setSaindo(false);
          return;
        }
      }
      await sairDaConta(depois);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      setSaindo(false);
    }
  };

  return (
    <>
      <Botao type="button" {...botao} carregando={saindo} onClick={() => sair(true)}>
        {children}
      </Botao>
      <Confirmar
        aberto={perda !== null}
        titulo="Sair assim mesmo?"
        texto={perda ?? undefined}
        acao="Sair e apagar"
        aoConfirmar={() => sair(false)}
        aoCancelar={() => setPerda(null)}
      />
    </>
  );
}
