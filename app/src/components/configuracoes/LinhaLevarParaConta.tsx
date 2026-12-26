import { useEffect, useRef, useState } from "react";
import { UserRoundCheck } from "lucide-react";
import { AvisoErro, Botao, Campo, Modal } from "../ui";
import { mensagemDeErro } from "../../lib/api";
import {
  conferirConta,
  lerSituacaoConta,
  levarParaConta,
  ouvirPassos,
  type Contagem,
  type Encontro,
  type Mudanca,
  type PassoNuvem,
} from "../../lib/conexao";
import { useCarregar } from "../../lib/hooks";
import { BotaoModo } from "../conexao/BotaoModo";
import { contar } from "./contar";
import { PassosDoEnvio, type PassoComNome } from "./PassosDoEnvio";
import { Linha } from "./Pecas";

const PASSOS: PassoComNome[] = [
  { id: "destino", rotulo: "Conferir a conta" },
  { id: "backup", rotulo: "Fazer um backup neste computador" },
  { id: "envio", rotulo: "Copiar os dados para a conta" },
  { id: "conferencia", rotulo: "Comparar as duas cópias" },
  { id: "troca", rotulo: "Passar a conta para os dados novos" },
];

const vazia = (c: Contagem) => c.compromissos + c.lancamentos + c.anotacoes + c.imagens === 0;

export function LinhaLevarParaConta() {
  const { dados: situacao } = useCarregar(lerSituacaoConta, [], null);
  const entrada = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [endereco, setEndereco] = useState("");
  const [conferindo, setConferindo] = useState(false);
  const [encontro, setEncontro] = useState<Encontro | null>(null);
  const [levando, setLevando] = useState(false);
  const [passo, setPasso] = useState<PassoNuvem | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [mudanca, setMudanca] = useState<Mudanca | null>(null);

  useEffect(() => {
    if (!levando) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [levando]);

  if (!situacao) return null;

  const fechar = () => {
    if (levando || conferindo) return;
    if (mudanca) return window.location.reload();
    setAberto(false);
    setEndereco("");
    setEncontro(null);
    setErro(null);
  };

  const conferir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (conferindo) return;
    if (!endereco.trim()) {
      setErro("Cole o endereço de conexão.");
      entrada.current?.focus();
      return;
    }
    setErro(null);
    setConferindo(true);
    try {
      setEncontro(await conferirConta(endereco.trim()));
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      setConferindo(false);
    }
  };

  const levar = async () => {
    if (!encontro || levando) return;
    setErro(null);
    setPasso("destino");
    setLevando(true);
    const parar = await ouvirPassos("levar-para-conta", setPasso);
    try {
      setMudanca(await levarParaConta(endereco.trim(), encontro.conta_id));
      setEndereco("");
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      parar();
      setPasso(null);
      setLevando(false);
    }
  };

  return (
    <>
      <Linha
        rotulo="Levar para a minha conta"
        dica={
          situacao.entrou
            ? "Copia tudo o que você vê aqui para a sua conta, para usar também no celular. Os dados daqui ficam guardados, só para consulta."
            : "Para ter estes dados também no celular. Antes, abra Usar com login, entre na sua conta e volte aqui."
        }
      >
        {situacao.entrou && (
          <Botao variante="secundario" tamanho="sm" onClick={() => setAberto(true)}>
            <UserRoundCheck size={15} /> Levar para a conta
          </Botao>
        )}
      </Linha>
      <Modal
        aberto={aberto}
        aoFechar={fechar}
        titulo={mudanca ? "Seus dados estão na sua conta" : "Levar para a minha conta"}
      >
        {mudanca ? (
          <div className="space-y-5">
            <p className="text-sm text-ink-2">
              Comparei as duas cópias, e as {mudanca.linhas} linhas são iguais: {contar(mudanca)}.
            </p>
            <p className="text-sm text-ink-2">
              Entre de novo com o mesmo e-mail e a mesma senha, aqui e no celular.
            </p>
            <p className="text-sm text-ink-3">
              O backup está em <span className="break-all">{mudanca.backup}</span>.
            </p>
            {!mudanca.origem_parada && (
              <AvisoErro texto="Não consegui travar o banco antigo. Não salve mais nada em Dados sem login: o que for salvo lá não vai para a conta." />
            )}
            <div className="flex justify-end">
              <BotaoModo modo="conta">Entrar na conta</BotaoModo>
            </div>
          </div>
        ) : levando ? (
          <PassosDoEnvio passos={PASSOS} passo={passo} />
        ) : encontro ? (
          <div className="space-y-5">
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-ink-3">Conta</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {encontro.nome} <span className="font-normal break-all text-ink-2">({encontro.email})</span>
                </dd>
              </div>
              <div>
                <dt className="text-ink-3">Vai para ela</dt>
                <dd className="mt-0.5 text-ink">{contar(encontro.daqui)}</dd>
              </div>
              {!vazia(encontro.la) && (
                <div>
                  <dt className="text-ink-3">Está nela hoje</dt>
                  <dd className="mt-0.5 text-ink">{contar(encontro.la)}</dd>
                </div>
              )}
            </dl>
            <p className="text-sm text-ink-2">
              {vazia(encontro.la)
                ? "Você vai precisar entrar de novo na conta em todos os aparelhos."
                : "O que está na conta hoje não se junta com o que vai: some da tela e fica guardado no servidor. Você vai precisar entrar de novo em todos os aparelhos."}
            </p>
            <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Botao type="button" variante="secundario" onClick={fechar}>
                Cancelar
              </Botao>
              <Botao onClick={levar}>Levar os dados</Botao>
            </div>
          </div>
        ) : (
          <form onSubmit={conferir} className="space-y-5">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
              <li>Em neon.com, abra o projeto das contas, o da Virgínia.</li>
              <li>Clique em Connect e copie o endereço, com a senha à mostra.</li>
            </ol>
            <Campo
              rotulo="Endereço do banco das contas"
              dica="Começa com postgresql://. Ele é usado só agora e não fica guardado."
            >
              <input
                ref={entrada}
                className="field"
                type="password"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Campo>
            <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Botao type="button" variante="secundario" onClick={fechar} disabled={conferindo}>
                Cancelar
              </Botao>
              <Botao type="submit" carregando={conferindo}>
                {conferindo ? "Conferindo…" : "Conferir"}
              </Botao>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
