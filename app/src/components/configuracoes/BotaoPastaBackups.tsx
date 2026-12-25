import { FolderOpen } from "lucide-react";
import { Botao } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { abrirPastaDosBackups } from "../../lib/backup";
import { estaNoDesktop } from "../notas-rapidas/desktop";

export function BotaoPastaBackups() {
  const toast = useToast();
  if (!estaNoDesktop()) return null;

  const abrir = async () => {
    try {
      await abrirPastaDosBackups();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  return (
    <Botao variante="fantasma" tamanho="sm" onClick={abrir}>
      <FolderOpen size={15} /> Abrir pasta
    </Botao>
  );
}
