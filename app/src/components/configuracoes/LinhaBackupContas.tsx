import { useRef, useState } from "react";
import { DatabaseBackup } from "lucide-react";
import { AvisoErro, Botao, Campo, Confirmar, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import {
  descreverBackups,
  esquecerLeitor,
  fazerBackupContas,
  guardarLeitor,
  useSituacaoBackupContas,
} from "../../lib/backup";
import { COM_CONTA } from "../../lib/conta";
import { BotaoPastaBackups } from "./BotaoPastaBackups";
import { Linha } from "./Pecas";

const ROTULO = "Backup das contas";

export function LinhaBackupContas({ soConfigurado = false }: { soConfigurado?: boolean }) {
  const toast = useToast();
  const { dados: situacao, erro, recarregar } = useSituacaoBackupContas();
  const [configurando, setConfigurando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [desligando, setDesligando] = useState(false);
  const [fazendo, setFazendo] = useState(false);

  if (erro) return soConfigurado ? null : <Linha rotulo={ROTULO} dica={erro} />;
  if (!situacao || (soConfigurado && !situacao.configurado)) return null;
  if (!situacao.possivel) {
    return (
      <Linha
        rotulo={ROTULO}
        dica="Precisa do PostgreSQL, que não está instalado neste computador. Configure no computador que tem."
      />
    );
  }

  const fazer = async () => {
    setFazendo(true);
    try {
      await fazerBackupContas();
      toast("Backup das contas pronto.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await recarregar();
    setFazendo(false);
  };

  const desligar = async () => {
    setDesligando(false);
    try {
      await esquecerLeitor();
      toast("O backup das contas foi desligado.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await recarregar();
  };

  const fechar = () => {
    if (!guardando) setConfigurando(false);
  };

  return (
    <>
      <Linha
        rotulo={ROTULO}
        dica={
          <>
            Copia os dados de todas as pessoas do servidor para este computador, sem criptografia. Não compartilhe a pasta.
            <span className="mt-2 block text-ink-2" aria-live="polite">
              {!situacao.configurado
                ? "Falta o endereço do usuário que só lê."
                : situacao.ultimo
                  ? descreverBackups(situacao.ultimo, situacao.guardados)
                  : "Nenhum backup das contas ainda."}
              {situacao.configurado && situacao.falha && ` A última tentativa não deu certo. ${situacao.falha}`}
            </span>
            {situacao.configurado && (
              <span className="mt-1 block text-xs break-all">
                Servidor: {situacao.destino}. Pasta: {situacao.pasta}
              </span>
            )}
          </>
        }
      >
        <div className="flex flex-wrap gap-2">
          {situacao.configurado && (
            <Botao variante="fantasma" tamanho="sm" disabled={fazendo} onClick={() => setDesligando(true)}>
              Desligar
            </Botao>
          )}
          {COM_CONTA && situacao.guardados > 0 && <BotaoPastaBackups />}
          {situacao.configurado ? (
            <Botao variante="secundario" tamanho="sm" carregando={fazendo} onClick={fazer}>
              {!fazendo && <DatabaseBackup size={15} />} {fazendo ? "Copiando…" : "Copiar contas"}
            </Botao>
          ) : (
            <Botao variante="secundario" tamanho="sm" onClick={() => setConfigurando(true)}>
              Configurar
            </Botao>
          )}
        </div>
      </Linha>
      <Modal aberto={configurando} aoFechar={fechar} titulo={ROTULO}>
        <FormLeitor
          aoMudarGuardando={setGuardando}
          aoCancelar={fechar}
          aoGuardar={async () => {
            setConfigurando(false);
            await recarregar();
            await fazer();
          }}
        />
      </Modal>
      <Confirmar
        aberto={desligando}
        titulo="Desligar o backup das contas?"
        texto="O endereço sai deste computador e as cópias param. Os backups já feitos continuam na pasta."
        acao="Desligar"
        aoConfirmar={desligar}
        aoCancelar={() => setDesligando(false)}
      />
    </>
  );
}

function FormLeitor({
  aoMudarGuardando,
  aoCancelar,
  aoGuardar,
}: {
  aoMudarGuardando: (guardando: boolean) => void;
  aoCancelar: () => void;
  aoGuardar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [endereco, setEndereco] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    if (!endereco.trim()) {
      setErro("Cole o endereço.");
      entrada.current?.focus();
      return;
    }
    setGuardando(true);
    aoMudarGuardando(true);
    setErro(null);
    let falha: string | null = null;
    try {
      await guardarLeitor(endereco.trim());
    } catch (e) {
      falha = mensagemDeErro(e);
    }
    setGuardando(false);
    aoMudarGuardando(false);
    if (falha === null) {
      aoGuardar();
      return;
    }
    setErro(falha);
    entrada.current?.focus();
  };

  return (
    <form onSubmit={enviar} className="space-y-5">
      <Campo
        rotulo="Endereço do usuário que só lê"
        dica="Começa com postgresql:// e já traz a senha. É o que o comando “servidor criar-leitor” mostra. O endereço do dono do banco não serve."
      >
        <input
          ref={entrada}
          className="field"
          type="password"
          value={endereco}
          onChange={(e) => setEndereco(e.target.value)}
          readOnly={guardando}
          autoComplete="off"
          spellCheck={false}
        />
      </Campo>
      <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
      <p className="text-sm text-ink-3">
        Fica guardado no Gerenciador de Credenciais do Windows, só neste computador. O primeiro backup começa em seguida.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Botao type="button" variante="secundario" onClick={aoCancelar} disabled={guardando}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={guardando}>
          {guardando ? "Testando…" : "Testar e salvar"}
        </Botao>
      </div>
    </form>
  );
}
