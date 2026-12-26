import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { useAoVoltar } from "../../lib/aoVoltar";
import {
  aoTrocarDeConta,
  COM_CONTA,
  contaAberta,
  marcarSessaoEncerrada,
  NO_SITE,
  useSessaoEncerrada,
  type Conta,
} from "../../lib/conta";
import { lerSituacaoConta } from "../../lib/conexao";
import { useCarregar } from "../../lib/hooks";
import { levarRascunhos } from "../../lib/rascunhos";
import { abrirNoAparelho, atualizarConta, irParaOInicio, limparAparelho, soNesteAparelho } from "../../lib/sessao";
import { jaSincronizou, sincronizar } from "../../lib/sincronia";
import { BotaoModo } from "../conexao/BotaoModo";
import { FormEntrar } from "./FormEntrar";
import { Abrindo, Moldura } from "./Moldura";
import { descreverPerda } from "./perda";

const ESPERA_DOS_AJUSTES_MS = 6_000;

export function PortaConta({ children }: { children: React.ReactNode }) {
  useEffect(() => aoTrocarDeConta(() => window.location.reload()), []);

  if (!COM_CONTA) return children;
  return contaAberta ? <ComConta>{children}</ComConta> : <SemConta />;
}

function SemConta() {
  const [vendo, setVendo] = useState(true);

  const abrir = async (conta: Conta) => {
    await abrirNoAparelho(conta);
    window.location.reload();
  };

  useEffect(() => {
    // A sessão pode continuar valendo mesmo que o aparelho tenha apagado o resto.
    api<Conta>("/api/conta")
      .then(abrir)
      .catch(() => setVendo(false));
  }, []);

  if (vendo) return <Abrindo texto="Abrindo…" />;
  return (
    <Moldura titulo="Entrar no Organizalis">
      <FormEntrar aoEntrar={abrir} />
      {!NO_SITE && <SairDoLogin />}
    </Moldura>
  );
}

function SairDoLogin() {
  const { dados } = useCarregar(lerSituacaoConta, [], null);
  if (!dados) return null;
  return (
    <BotaoModo modo="banco" variante="fantasma" className="mt-2 w-full">
      {dados.tem_banco ? "Voltar aos dados sem login" : "Ligar direto a um banco de dados"}
    </BotaoModo>
  );
}

function ComConta({ children }: { children: React.ReactNode }) {
  const encerrada = useSessaoEncerrada();
  const [pronto, setPronto] = useState(jaSincronizou);

  useEffect(() => {
    api<Conta>("/api/conta")
      .then(atualizarConta)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (pronto) return;
    // Na primeira vez neste aparelho, espera os ajustes para a tela não abrir com a cara padrão.
    const prazo = new Promise((passou) => setTimeout(passou, ESPERA_DOS_AJUSTES_MS));
    Promise.race([sincronizar(), prazo]).then(() => setPronto(true));
  }, [pronto]);

  return (
    <>
      {pronto ? children : <Abrindo texto="Buscando os seus ajustes…" />}
      {encerrada && <EntrarDeNovo />}
    </>
  );
}

/** Por cima da página, que continua aberta: o que estava sendo escrito não se perde. */
function EntrarDeNovo() {
  const janela = useRef<HTMLDialogElement>(null);
  const [perda, setPerda] = useState<string | null>(null);

  useEffect(() => {
    const aberta = janela.current;
    aberta?.showModal();
    aberta?.querySelector<HTMLInputElement>("input[name=senha]")?.focus();
    return () => aberta?.close();
  }, []);

  const entrou = async (conta: Conta) => {
    if (conta.id !== contaAberta?.id) {
      if (conta.email !== contaAberta?.email) return;
      // A conta recebeu os dados do computador e mudou de número: a página de antes não vale mais.
      levarRascunhos(conta.id);
      await abrirNoAparelho(conta);
      window.location.reload();
      return;
    }
    atualizarConta(conta);
    marcarSessaoEncerrada(false);
  };

  // Quem entrou de novo em outra aba não precisa repetir aqui.
  useAoVoltar(() => {
    api<Conta>("/api/conta")
      .then(entrou)
      .catch(() => {});
  });

  const limpar = async () => {
    await limparAparelho();
    irParaOInicio();
  };

  return (
    <dialog
      ref={janela}
      aria-label="Entrar de novo"
      onCancel={(e) => e.preventDefault()}
      onClose={() => janela.current?.showModal()}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-bg p-0"
    >
      <Moldura titulo="Entre de novo" texto="A sua sessão neste aparelho terminou. O que você estava fazendo continua aqui.">
        <FormEntrar emailFixo={contaAberta?.email} aoEntrar={entrou} />
        {perda ? (
          <div role="alert" className="mt-4 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
            <p>{perda}</p>
            <button type="button" onClick={limpar} className="mt-1 min-h-10 font-semibold text-bad underline underline-offset-2">
              Apagar e usar outra conta
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const texto = descreverPerda(soNesteAparelho());
              if (texto) setPerda(texto);
              else limpar();
            }}
            className="mt-2 min-h-10 text-sm font-medium text-ink-2 underline underline-offset-2 hover:text-ink"
          >
            Usar outra conta
          </button>
        )}
      </Moldura>
    </dialog>
  );
}
