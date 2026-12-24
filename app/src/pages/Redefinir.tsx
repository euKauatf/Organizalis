import { useRef, useState } from "react";
import { CampoSenha } from "../components/conta/CampoSenha";
import { faltaNaSenha } from "../components/conta/senha";
import { useCodigoDoLink } from "../components/conta/codigoDoLink";
import { Moldura } from "../components/conta/Moldura";
import { AvisoErro, Botao } from "../components/ui";
import { api, mensagemDeErro } from "../lib/api";
import { irParaOInicio } from "../lib/sessao";

export function Redefinir() {
  const codigo = useCodigoDoLink();
  const campo = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState("");
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [trocou, setTrocou] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trocando) return;
    const falta = faltaNaSenha(senha);
    setErroSenha(falta);
    setErro(null);
    if (falta) return campo.current?.focus();
    setTrocando(true);
    try {
      await api("/api/conta/redefinir", { method: "POST", body: { codigo, senha } });
      setTrocou(true);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      setTrocando(false);
    }
  };

  if (trocou) {
    return (
      <Moldura titulo="Senha trocada" texto="Todos os aparelhos saíram da conta. Entre de novo com a senha nova.">
        <Botao className="w-full" onClick={irParaOInicio}>
          Entrar
        </Botao>
      </Moldura>
    );
  }

  if (!codigo) {
    return (
      <Moldura titulo="Falta um pedaço do link" texto="Abra o link inteiro, do jeito que você recebeu.">
        <Botao variante="secundario" className="w-full" onClick={irParaOInicio}>
          Ir para a entrada
        </Botao>
      </Moldura>
    );
  }

  return (
    <Moldura titulo="Escolher outra senha">
      <form onSubmit={enviar} noValidate className="space-y-5">
        <CampoSenha
          ref={campo}
          rotulo="Senha nova"
          nova
          valor={senha}
          aoMudar={(valor) => {
            setSenha(valor);
            if (erroSenha && !faltaNaSenha(valor)) setErroSenha(null);
          }}
          erro={erroSenha}
          desativado={trocando}
        />
        <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
        <Botao type="submit" className="w-full" carregando={trocando}>
          {trocando ? "Trocando…" : "Trocar a senha"}
        </Botao>
      </form>
    </Moldura>
  );
}
