import { useEffect, useRef, useState } from "react";
import { Check, CloudUpload, Loader2 } from "lucide-react";
import { AvisoErro, Botao, Campo, Modal } from "../ui";
import { mensagemDeErro } from "../../lib/api";
import { levarParaNuvem, ouvirPassos, type PassoNuvem, type ResumoNuvem } from "../../lib/conexao";
import { Linha } from "./Pecas";

const PASSOS: { id: PassoNuvem; rotulo: string }[] = [
  { id: "destino", rotulo: "Conferir o banco novo" },
  { id: "backup", rotulo: "Fazer um backup neste computador" },
  { id: "envio", rotulo: "Enviar os dados" },
  { id: "conferencia", rotulo: "Comparar as duas cópias" },
  { id: "troca", rotulo: "Ligar o app à nuvem" },
];

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function LinhaNuvem() {
  const entrada = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [endereco, setEndereco] = useState("");
  const [passo, setPasso] = useState<PassoNuvem | null>(null);
  const [levando, setLevando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resumo, setResumo] = useState<ResumoNuvem | null>(null);
  const atual = PASSOS.findIndex((p) => p.id === passo);

  useEffect(() => {
    if (!levando) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [levando]);

  const fechar = () => {
    if (levando) return;
    if (resumo) return window.location.reload();
    setAberto(false);
    setEndereco("");
    setErro(null);
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (levando) return;
    if (!endereco.trim()) {
      setErro("Cole o endereço de conexão.");
      entrada.current?.focus();
      return;
    }
    setErro(null);
    setPasso("destino");
    setLevando(true);
    const parar = await ouvirPassos(setPasso);
    try {
      setResumo(await levarParaNuvem(endereco.trim()));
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
        rotulo="Levar para a nuvem"
        dica="Copia tudo para um banco na internet, para usar os mesmos dados em outros computadores. O banco daqui fica guardado."
      >
        <Botao variante="secundario" tamanho="sm" onClick={() => setAberto(true)}>
          <CloudUpload size={15} /> Levar os dados
        </Botao>
      </Linha>
      <Modal aberto={aberto} aoFechar={fechar} titulo={resumo ? "Seus dados estão na nuvem" : "Levar para a nuvem"}>
        {resumo ? (
          <div className="space-y-5">
            <p className="text-sm text-ink-2">
              Comparei as duas cópias, e as {resumo.linhas} linhas são iguais:{" "}
              {contar(resumo.compromissos, "compromisso", "compromissos")},{" "}
              {contar(resumo.lancamentos, "lançamento", "lançamentos")},{" "}
              {contar(resumo.anotacoes, "anotação", "anotações")} e {contar(resumo.imagens, "imagem", "imagens")}.
            </p>
            <p className="text-sm text-ink-3">
              O banco deste computador ficou guardado, só para consulta. O backup está em{" "}
              <span className="break-all">{resumo.backup}</span>.
            </p>
            <div className="flex justify-end">
              <Botao onClick={fechar}>Usar o Organizalis</Botao>
            </div>
          </div>
        ) : levando ? (
          <div className="space-y-5">
            <ol className="space-y-3" aria-live="polite">
              {PASSOS.map(({ id, rotulo }, i) => (
                <li
                  key={id}
                  aria-current={i === atual ? "step" : undefined}
                  className={`flex items-center gap-2.5 text-sm ${i === atual ? "font-semibold text-ink" : "text-ink-3"}`}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center">
                    {i < atual ? (
                      <Check size={16} className="text-accent-text" aria-label="Feito:" />
                    ) : i === atual ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-line" />
                    )}
                  </span>
                  {rotulo}
                </li>
              ))}
            </ol>
            <p className="text-sm text-ink-3">Não feche o app. Até terminar, nada pode ser salvo.</p>
          </div>
        ) : (
          <form onSubmit={enviar} className="space-y-5">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
              <li>Em neon.com, crie uma conta grátis.</li>
              <li>Crie um projeto na região de São Paulo, com o PostgreSQL 18.</li>
              <li>No projeto, clique em Connect e copie o endereço, com a senha à mostra.</li>
            </ol>
            <Campo rotulo="Endereço de conexão" dica="Começa com postgresql:// e já traz a senha. O banco precisa estar vazio.">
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
              <Botao type="button" variante="secundario" onClick={fechar}>
                Cancelar
              </Botao>
              <Botao type="submit">Levar os dados</Botao>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
