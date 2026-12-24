import { lerSituacaoConta } from "../../lib/conexao";
import { useCarregar } from "../../lib/hooks";
import { BotaoModo } from "../conexao/BotaoModo";
import { Linha } from "./Pecas";

export function LinhaSemLogin() {
  const { dados } = useCarregar(lerSituacaoConta, [], null);
  if (!dados?.tem_banco) return null;
  return (
    <Linha
      rotulo="Dados sem login"
      dica="Abre os dados do banco ligado direto a este computador. A conta continua aberta para quando você voltar."
    >
      <BotaoModo modo="banco" variante="secundario" tamanho="sm">
        Abrir
      </BotaoModo>
    </Linha>
  );
}
