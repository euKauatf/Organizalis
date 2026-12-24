import { useEffect, useState } from "react";
import { Simbolo } from "../brand/Simbolo";
import { AvisoErro } from "../ui";
import { mensagemDeErro } from "../../lib/api";
import { lerSituacaoConexao, type SituacaoConexao } from "../../lib/conexao";
import { estaNoDesktop } from "../notas-rapidas/desktop";
import { BotaoModo } from "./BotaoModo";
import { FormConexao } from "./FormConexao";

export function PortaConexao({ children }: { children: React.ReactNode }) {
  const [situacao, setSituacao] = useState<SituacaoConexao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!estaNoDesktop()) return;
    lerSituacaoConexao()
      .then(setSituacao)
      .catch((falha) => setErro(mensagemDeErro(falha)));
  }, []);

  if (!estaNoDesktop() || (situacao?.configurada && !situacao.problema)) return children;
  if (!situacao && !erro) return null;

  const problema = erro ?? situacao?.problema;
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 py-10 text-ink">
      <div className="w-full max-w-md">
        <Simbolo altura="56px" />
        <h1 className="page-title mt-6">Ligar ao seu banco de dados</h1>
        <p className="mt-2.5 text-ink-2">
          É nele que ficam seus compromissos, finanças e anotações. Você só faz isso uma vez em cada computador.
        </p>
        {problema && (
          <div className="mt-6">
            <AvisoErro texto={problema} />
          </div>
        )}
        {situacao && !situacao.configurada && (
          <div className="mt-7">
            <FormConexao aoLigar={() => window.location.reload()} />
            <BotaoModo modo="conta" variante="fantasma" className="mt-2 w-full">
              Entrar com uma conta
            </BotaoModo>
          </div>
        )}
      </div>
    </main>
  );
}
