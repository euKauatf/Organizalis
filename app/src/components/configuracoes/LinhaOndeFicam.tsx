import { INSTALADO } from "../../lib/api";
import { COM_CONTA, NO_SITE } from "../../lib/conta";
import { useAjustesPorEnviar, useDuvida } from "../../lib/sincronia";
import { Linha } from "./Pecas";

const NO_BANCO =
  "Compromissos, hábitos, anotações, finanças, fotos e ajustes, como tema e blocos da tela inicial. Aparecem em todos os aparelhos.";
const SO_AQUI = "Rascunhos das notas rápidas e o menu recolhido.";

const FIM = COM_CONTA
  ? "Somem deste aparelho quando você sai da conta."
  : INSTALADO
    ? "Somem se você desinstalar o app e marcar a opção de apagar os dados dele."
    : "Limpar os dados do navegador apaga os dois.";

export function LinhaOndeFicam() {
  const porEnviar = useAjustesPorEnviar();
  const duvida = useDuvida();
  const falta = duvida
    ? "Os ajustes deste aparelho são diferentes dos guardados. Recarregue a página para escolher quais usar."
    : porEnviar > 0
      ? "Há mudanças nos ajustes esperando a conexão. Elas seguem sozinhas."
      : null;
  return (
    <>
      <Linha
        rotulo={COM_CONTA ? "Na sua conta" : "No banco de dados"}
        dica={
          <>
            {NO_BANCO}
            {falta && <span className="mt-2 block text-ink-2">{falta}</span>}
          </>
        }
      />
      <Linha rotulo={NO_SITE || !INSTALADO ? "Só neste navegador" : "Só neste computador"} dica={`${SO_AQUI} ${FIM}`} />
    </>
  );
}
