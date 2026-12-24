import { useState } from "react";
import { DatabaseBackup } from "lucide-react";
import { Botao } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { useBackupMudou } from "../../lib/backup";
import { relativo } from "../../lib/format";
import { useCarregar } from "../../lib/hooks";
import { Linha } from "./Pecas";

interface Backup {
  nome: string;
  criado_em: string;
  tamanho: number;
}

interface ListaBackups {
  pasta: string;
  backups: Backup[];
}

const SEM_BACKUPS: ListaBackups = { pasta: "", backups: [] };
const DECIMAL = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function tamanhoLegivel(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${DECIMAL.format(mb)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function descrever({ criado_em, tamanho }: Backup): string {
  return `${relativo(criado_em)} às ${criado_em.slice(11, 16)} (${tamanhoLegivel(tamanho)})`;
}

export function LinhaBackup() {
  const toast = useToast();
  const lista = useCarregar(() => api<ListaBackups>("/api/backup"), [], SEM_BACKUPS);
  useBackupMudou(lista.recarregar);
  const [fazendo, setFazendo] = useState(false);
  const { pasta, backups } = lista.dados;

  const fazer = async () => {
    setFazendo(true);
    try {
      await api<Backup>("/api/backup", { method: "POST", body: {} });
      toast("Backup pronto.");
      await lista.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setFazendo(false);
    }
  };

  return (
    <Linha
      rotulo="Backup"
      dica={
        <>
          Copia compromissos, anotações, finanças, imagens e ajustes para uma pasta do computador. Só os rascunhos das
          notas rápidas ficam de fora.
          <span className="mt-2 block text-ink-2" aria-live="polite">
            {lista.erro ? (
              <>
                Não consegui ver os backups. Eles dependem do app desktop aberto e atualizado.{" "}
                <button
                  type="button"
                  onClick={lista.recarregar}
                  className="font-semibold text-accent-text underline underline-offset-2"
                >
                  Tentar de novo
                </button>
              </>
            ) : !lista.pronto ? (
              "Procurando o último backup…"
            ) : backups.length === 0 ? (
              "Nenhum backup feito por aqui ainda."
            ) : (
              `Último: ${descrever(backups[0])}.`
            )}
          </span>
          {pasta && <span className="mt-1 block text-xs break-all">Pasta: {pasta}</span>}
        </>
      }
    >
      <Botao variante="secundario" tamanho="sm" onClick={fazer} carregando={fazendo} disabled={!lista.pronto}>
        {!fazendo && <DatabaseBackup size={15} />} {fazendo ? "Fazendo backup…" : "Fazer backup"}
      </Botao>
    </Linha>
  );
}
