import { Modal } from "../ui";
import type { CaixaLayout, Conteudo } from "../../lib/layout";
import { FormBotao } from "./FormBotao";
import { FormImagem } from "./FormImagem";

export function EditarBloco({
  bloco,
  proporcao,
  aoSalvar,
  aoFechar,
}: {
  bloco: CaixaLayout;
  proporcao: number | null;
  aoSalvar: (mudanca: Pick<Conteudo, "imagem" | "atalho">) => void;
  aoFechar: () => void;
}) {
  if (bloco.imagem) {
    return (
      <Modal aberto titulo="Editar foto" aoFechar={aoFechar} largura="max-w-lg">
        <FormImagem inicial={bloco.imagem} proporcao={proporcao} acao="Salvar" aoConcluir={(imagem) => aoSalvar({ imagem })} />
      </Modal>
    );
  }
  if (bloco.atalho) {
    return (
      <Modal aberto titulo="Editar botão" aoFechar={aoFechar} largura="max-w-lg">
        <FormBotao inicial={bloco.atalho} acao="Salvar" aoConcluir={(atalho) => aoSalvar({ atalho })} />
      </Modal>
    );
  }
  return null;
}
