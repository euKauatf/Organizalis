import { useState, type ComponentProps } from "react";
import { Confirmar, Modal } from "../ui";

/** Janela de formulário: Esc, clique fora e o X perguntam antes de jogar fora o que foi escrito. */
export function JanelaForm({ aoFechar, children, ...janela }: ComponentProps<typeof Modal>) {
  const [mudou, setMudou] = useState(false);
  const [descartando, setDescartando] = useState(false);

  return (
    <>
      <Modal {...janela} aoFechar={() => (mudou ? setDescartando(true) : aoFechar())}>
        <div className="contents" onInput={() => setMudou(true)}>
          {children}
        </div>
      </Modal>
      <Confirmar
        aberto={janela.aberto && descartando}
        titulo="Descartar o que você escreveu?"
        texto="Ainda não foi salvo."
        acao="Descartar"
        aoCancelar={() => setDescartando(false)}
        aoConfirmar={() => {
          setDescartando(false);
          aoFechar();
        }}
      />
    </>
  );
}
