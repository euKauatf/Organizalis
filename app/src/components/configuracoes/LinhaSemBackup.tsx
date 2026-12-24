import { NO_SITE } from "../../lib/conta";
import { Linha } from "./Pecas";

export function LinhaSemBackup() {
  return (
    <Linha
      rotulo="Backup"
      dica={
        <>
          O Organizalis ainda não faz backup dos dados da conta.
          {!NO_SITE && " O backup automático deste computador copia só os dados sem login e fica parado enquanto você usa a conta."}
        </>
      }
    />
  );
}
