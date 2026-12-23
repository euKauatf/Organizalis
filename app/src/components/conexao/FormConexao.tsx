import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AvisoErro, Botao, BotaoIcone, Campo, Seletor } from "../ui";
import { mensagemDeErro } from "../../lib/api";
import { ligarAoBanco } from "../../lib/conexao";

type Lugar = "endereco" | "local";

const CAMPOS: Record<Lugar, { rotulo: string; dica: string; vazio: string }> = {
  endereco: {
    rotulo: "Endereço de conexão",
    dica: "Começa com postgresql:// e já traz a senha. No computador que já usa a nuvem, copie em Configurações > Dados.",
    vazio: "Cole o endereço de conexão.",
  },
  local: {
    rotulo: "Senha do PostgreSQL",
    dica: "A do usuário postgres, para abrir o banco brain_db deste computador. Se você já levou os dados para a nuvem, os daqui pararam naquele dia.",
    vazio: "Digite a senha.",
  },
};

export function FormConexao({
  lugarInicial = "endereco",
  aoLigar,
  aoMudarLigando,
  children,
}: {
  lugarInicial?: Lugar;
  aoLigar: () => void;
  aoMudarLigando?: (ligando: boolean) => void;
  children?: React.ReactNode;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [lugar, setLugar] = useState<Lugar>(lugarInicial);
  const [valor, setValor] = useState("");
  const [aMostra, setAMostra] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campo = CAMPOS[lugar];

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ligando) return;
    if (!valor.trim()) {
      setErro(campo.vazio);
      entrada.current?.focus();
      return;
    }
    setLigando(true);
    aoMudarLigando?.(true);
    setErro(null);
    try {
      await ligarAoBanco(
        lugar === "endereco" ? { tipo: "endereco", endereco: valor.trim() } : { tipo: "local", senha: valor },
      );
      aoLigar();
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setLigando(false);
      aoMudarLigando?.(false);
      entrada.current?.focus();
    }
  };

  const trocarLugar = (novo: Lugar) => {
    if (novo === lugar) return;
    setLugar(novo);
    setValor("");
    setErro(null);
  };

  return (
    <form onSubmit={enviar} className="space-y-5">
      <Seletor
        rotulo="Onde está o banco de dados"
        atual={lugar}
        aoMudar={trocarLugar}
        cheia
        opcoes={[
          { id: "endereco", rotulo: "Na internet", desativada: ligando },
          { id: "local", rotulo: "Neste computador", desativada: ligando },
        ]}
      />
      <Campo rotulo={campo.rotulo} dica={campo.dica}>
        <span className="flex items-center gap-1">
          <input
            ref={entrada}
            className="field min-w-0 flex-1"
            type={aMostra ? "text" : "password"}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            readOnly={ligando}
            autoComplete="off"
            spellCheck={false}
          />
          <BotaoIcone
            rotulo={aMostra ? "Esconder o que foi digitado" : "Mostrar o que foi digitado"}
            onClick={() => setAMostra((v) => !v)}
          >
            {aMostra ? <EyeOff size={18} /> : <Eye size={18} />}
          </BotaoIcone>
        </span>
      </Campo>
      <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
      <p className="text-sm text-ink-3">
        Fica guardado no Gerenciador de Credenciais do Windows, só neste computador.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {children}
        <Botao type="submit" carregando={ligando}>
          {ligando ? "Testando…" : "Testar e salvar"}
        </Botao>
      </div>
    </form>
  );
}
