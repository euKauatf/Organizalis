import { Botao, Confirmar, Modal, RodapeModal } from "../ui";
import type { Alcance } from "../../lib/agenda";
import type { Tarefa } from "../../lib/types";

/** Confirma antes de apagar. Num compromisso que se repete, pergunta se é só ele. */
export function ApagarCompromisso({
  tarefa,
  alterados,
  aoCancelar,
  aoApagar,
}: {
  tarefa: Tarefa | null;
  /** Futuros da mesma série que foram mudados à parte. */
  alterados: number;
  aoCancelar: () => void;
  aoApagar: (t: Tarefa, alcance: Alcance) => void;
}) {
  const naSerie = !!tarefa?.repeticao && !tarefa.concluida;

  return (
    <>
      <Confirmar
        aberto={!!tarefa && !naSerie}
        titulo="Apagar compromisso?"
        texto={tarefa ? `"${tarefa.titulo}" vai sair da agenda.` : undefined}
        aoCancelar={aoCancelar}
        aoConfirmar={() => tarefa && aoApagar(tarefa, "este")}
      />
      <Modal aberto={naSerie} aoFechar={aoCancelar} titulo="Apagar compromisso?" largura="max-w-md">
        {tarefa && naSerie && (
          <>
            <p className="break-words text-ink-2">
              "{tarefa.titulo}" se repete. Apagar este e os próximos encerra a repetição. Os já concluídos continuam na
              agenda.
            </p>
            {alterados > 0 && (
              <p className="mt-2 text-sm text-ink-3">
                {alterados === 1
                  ? "Entre os próximos, 1 foi mudado à parte e também sai."
                  : `Entre os próximos, ${alterados} foram mudados à parte e também saem.`}
              </p>
            )}
            <RodapeModal>
              <Botao variante="secundario" onClick={aoCancelar}>
                Cancelar
              </Botao>
              <Botao variante="perigo" onClick={() => aoApagar(tarefa, "este")}>
                Só este
              </Botao>
              <Botao variante="perigo" onClick={() => aoApagar(tarefa, "proximos")}>
                Este e os próximos
              </Botao>
            </RodapeModal>
          </>
        )}
      </Modal>
    </>
  );
}
