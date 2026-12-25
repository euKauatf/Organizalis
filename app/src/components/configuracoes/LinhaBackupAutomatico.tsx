import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { definirBackupAutomatico, useSituacaoBackup } from "../../lib/backup";
import { Interruptor, Linha } from "./Pecas";

const ROTULO = "Backup automático";

export function LinhaBackupAutomatico() {
  const toast = useToast();
  const { dados: situacao, recarregar } = useSituacaoBackup();
  if (!situacao) return null;

  if (!situacao.possivel) {
    return (
      <Linha
        rotulo={ROTULO}
        dica="Precisa do PostgreSQL, que não está instalado neste computador. Deixe ligado no computador que tem."
      />
    );
  }

  const mudar = async (ligado: boolean) => {
    try {
      await definirBackupAutomatico(ligado);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await recarregar();
  };

  return (
    <Linha
      rotulo={ROTULO}
      dica={
        <>
          Com o app aberto, com ou sem login, faz um backup quando o último passa de 7 dias. Guarda os 4 automáticos mais
          novos de cada tipo e não apaga os que você fez.
          {situacao.automatico && situacao.falha && (
            <span className="mt-2 block text-ink-2" role="status">
              A última tentativa não deu certo. {situacao.falha}
            </span>
          )}
        </>
      }
    >
      <Interruptor rotulo={ROTULO} ligado={situacao.automatico} aoMudar={mudar} />
    </Linha>
  );
}
