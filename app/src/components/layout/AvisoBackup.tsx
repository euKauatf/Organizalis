import { useState } from "react";
import { Botao } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { useSalvo } from "../../lib/armazenamento";
import { fazerBackupContas, useSituacaoBackup, useSituacaoBackupContas, type SituacaoBackup } from "../../lib/backup";
import { COM_CONTA } from "../../lib/conta";
import { useAgora } from "../../lib/hooks";

const DIA_MS = 86_400_000;
const CALAR_DIAS = 7;

export function AvisoBackup() {
  const daqui = useSituacaoBackup();
  const contas = useSituacaoBackupContas();
  return (
    <>
      {!COM_CONTA && (
        <Aviso
          {...daqui}
          chave="organizalis-aviso-backup"
          oQue="Seus dados"
          qual="O último backup"
          copiar={() => api("/api/backup", { method: "POST", body: {} })}
        />
      )}
      <Aviso
        {...contas}
        chave="organizalis-aviso-backup-contas"
        oQue="As contas do servidor"
        qual="O último backup das contas"
        copiar={fazerBackupContas}
      />
    </>
  );
}

function Aviso({
  dados: situacao,
  recarregar,
  chave,
  oQue,
  qual,
  copiar,
}: {
  dados: SituacaoBackup | null;
  recarregar: () => Promise<void>;
  chave: string;
  oQue: string;
  qual: string;
  copiar: () => Promise<unknown>;
}) {
  const toast = useToast();
  const agora = useAgora();
  const [caladoAte, setCaladoAte] = useSalvo<number>(chave, 0);
  const [fazendo, setFazendo] = useState(false);
  if (!situacao?.atrasado || agora.getTime() < caladoAte) return null;

  const fazer = async () => {
    setFazendo(true);
    try {
      await copiar();
      toast("Backup pronto.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await recarregar();
    setFazendo(false);
  };

  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm"
    >
      <p className="min-w-0 text-ink">
        {situacao.dias === null
          ? `${oQue} ainda não têm backup neste computador.`
          : `${qual} neste computador foi há ${situacao.dias} dias.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao
          variante="fantasma"
          tamanho="sm"
          disabled={fazendo}
          onClick={() => setCaladoAte(Date.now() + CALAR_DIAS * DIA_MS)}
        >
          Agora não
        </Botao>
        <Botao tamanho="sm" carregando={fazendo} onClick={fazer}>
          {fazendo ? "Fazendo backup…" : "Fazer backup"}
        </Botao>
      </div>
    </div>
  );
}
