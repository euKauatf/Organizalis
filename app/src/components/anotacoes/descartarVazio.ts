import { api } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";
import { acompanharGravacao, notaMudou, type Caneta } from "./caneta";
import { textosGuardados } from "./guardados";

const CAMPOS = ["titulo", "emoji", "cor", "parent_id"] as const;

function continuaVazio(agora: ItemAnotacao, criado: ItemAnotacao): boolean {
  return (
    CAMPOS.every((campo) => agora[campo] === criado[campo]) &&
    !agora.capa &&
    !agora.fixado_em &&
    (agora.conteudo ?? "").replaceAll("<p></p>", "") === ""
  );
}

/** Apaga o arquivo recém-criado de quem saiu sem escrever nada. Na dúvida, o arquivo fica. */
export function descartarVazio(criado: ItemAnotacao, caneta: Caneta, continuaAberto: () => boolean) {
  const conferir = async () => {
    // O React em desenvolvimento desmonta e monta de novo na mesma hora.
    await new Promise((pronto) => setTimeout(pronto));
    if (continuaAberto()) return;
    await caneta.terminar();
    if (textosGuardados().some((texto) => texto.id === criado.id)) return;
    if (!continuaVazio(await api<ItemAnotacao>(`/api/anotacoes/${criado.id}`), criado)) return;
    await api(`/api/anotacoes/${criado.id}`, { method: "DELETE" });
    notaMudou();
  };
  acompanharGravacao(conferir().catch(() => {}));
}
