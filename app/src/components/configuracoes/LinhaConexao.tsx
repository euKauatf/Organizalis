import { useState } from "react";
import { Copy } from "lucide-react";
import { Botao, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { copiarConexao, lerSituacaoConexao, ligarAoBanco, type SituacaoConexao } from "../../lib/conexao";
import { useCarregar } from "../../lib/hooks";
import { estaNoDesktop } from "../notas-rapidas/desktop";
import { BotaoModo } from "../conexao/BotaoModo";
import { FormConexao } from "../conexao/FormConexao";
import { LinhaLevarParaConta } from "./LinhaLevarParaConta";
import { LinhaNuvem } from "./LinhaNuvem";
import { Linha } from "./Pecas";

export function LinhaConexao() {
  const toast = useToast();
  const [trocando, setTrocando] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [voltando, setVoltando] = useState(false);
  const fechar = () => {
    if (!ligando) setTrocando(false);
  };
  const { dados: situacao, erro } = useCarregar<SituacaoConexao | null>(
    async () => (estaNoDesktop() ? lerSituacaoConexao() : null),
    [],
    null,
  );
  if (!estaNoDesktop()) return null;

  const voltar = async () => {
    setVoltando(true);
    try {
      await ligarAoBanco({ tipo: "nuvem" });
      window.location.reload();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      setVoltando(false);
    }
  };

  const copiar = async () => {
    try {
      await copiarConexao();
      toast("Conexão copiada.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  return (
    <>
      <Linha
        rotulo="Conexão com o banco"
        dica={erro ?? (situacao?.destino ? `Ligado a ${situacao.destino}.` : "Conferindo…")}
      >
        <Botao variante="secundario" tamanho="sm" onClick={() => setTrocando(true)}>
          Trocar conexão
        </Botao>
      </Linha>
      <Linha
        rotulo="Usar com login"
        dica="Abre os dados da sua conta, os mesmos do celular. Os que você vê agora não vão junto: ficam onde estão, e você pode voltar a eles."
      >
        <BotaoModo modo="conta" variante="secundario" tamanho="sm">
          Usar com login
        </BotaoModo>
      </Linha>
      {situacao?.destino && <LinhaLevarParaConta />}
      {situacao?.nuvem_guardada && (
        <Linha
          rotulo="Voltar para a nuvem"
          dica={`Os dados daqui pararam quando você os levou. Os de agora estão em ${situacao.nuvem_guardada}.`}
        >
          <Botao variante="secundario" tamanho="sm" onClick={voltar} carregando={voltando}>
            {voltando ? "Ligando…" : "Voltar"}
          </Botao>
        </Linha>
      )}
      {situacao?.destino && situacao.local && <LinhaNuvem />}
      {situacao?.destino && !situacao.local && (
        <Linha
          rotulo="Usar em outro computador"
          dica="Copia o endereço para colar no Organizalis de lá. Ele traz a senha do banco: não mande por mensagem nem deixe salvo."
        >
          <Botao variante="secundario" tamanho="sm" onClick={copiar}>
            <Copy size={15} /> Copiar conexão
          </Botao>
        </Linha>
      )}
      <Modal aberto={trocando} aoFechar={fechar} titulo="Trocar a conexão">
        <p className="mb-5 text-sm text-ink-2">
          O app passa a mostrar os dados do outro banco. Os do banco atual continuam nele.
        </p>
        <FormConexao
          lugarInicial={situacao?.local ? "local" : "endereco"}
          aoLigar={() => window.location.reload()}
          aoMudarLigando={setLigando}
        >
          <Botao type="button" variante="secundario" onClick={fechar} disabled={ligando}>
            Cancelar
          </Botao>
        </FormConexao>
      </Modal>
    </>
  );
}
