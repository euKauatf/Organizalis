import { useState } from "react";
import { Botao } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { trocarModo } from "../../lib/conexao";
import type { Modo } from "../../lib/conta";

export function BotaoModo({
  modo,
  children,
  ...botao
}: Pick<React.ComponentProps<typeof Botao>, "variante" | "tamanho" | "className"> & {
  modo: Modo;
  children: React.ReactNode;
}) {
  const toast = useToast();
  const [trocando, setTrocando] = useState(false);

  const trocar = async () => {
    setTrocando(true);
    try {
      await trocarModo(modo);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      setTrocando(false);
    }
  };

  return (
    <Botao type="button" {...botao} carregando={trocando} onClick={trocar}>
      {children}
    </Botao>
  );
}
