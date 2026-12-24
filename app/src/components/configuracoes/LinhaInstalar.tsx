import { Download } from "lucide-react";
import { Botao } from "../ui";
import { instalar, useJeitoDeInstalar, type JeitoDeInstalar } from "../../lib/instalacao";
import { Linha } from "./Pecas";

const COMO: Record<Exclude<JeitoDeInstalar, "instalado">, string> = {
  botao: "Põe um ícone do Organizalis no aparelho e abre em tela cheia.",
  iphone:
    "No Safari, toque em Compartilhar e em Adicionar à Tela de Início. O ícone abre em tela cheia e pede o seu login de novo.",
  menu: "No menu do navegador, escolha Instalar app ou Adicionar à tela inicial.",
};

export function LinhaInstalar() {
  const jeito = useJeitoDeInstalar();
  if (jeito === "instalado") return null;
  return (
    <Linha rotulo="Instalar neste aparelho" dica={COMO[jeito]}>
      {jeito === "botao" && (
        <Botao variante="secundario" tamanho="sm" onClick={() => instalar()}>
          <Download size={15} /> Instalar
        </Botao>
      )}
    </Linha>
  );
}
