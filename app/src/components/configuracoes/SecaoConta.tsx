import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { AvisoErro, Botao, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { BotaoSair } from "../conta/BotaoSair";
import { CampoSenha } from "../conta/CampoSenha";
import { faltaNaSenha } from "../conta/senha";
import { api, mensagemDeErro } from "../../lib/api";
import { contaAberta } from "../../lib/conta";
import { useCarregar } from "../../lib/hooks";
import type { Aparelho } from "../../lib/sessao";
import { Linha } from "./Pecas";

const QUANDO = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function SecaoConta() {
  const [trocando, setTrocando] = useState(false);
  return (
    <>
      <Linha rotulo={contaAberta?.nome ?? ""} dica={contaAberta?.email}>
        <BotaoSair variante="secundario" tamanho="sm">
          <LogOut size={15} /> Sair
        </BotaoSair>
      </Linha>
      <Linha rotulo="Senha" dica="Trocar a senha tira a conta dos outros aparelhos.">
        <Botao variante="secundario" tamanho="sm" onClick={() => setTrocando(true)}>
          Trocar a senha
        </Botao>
      </Linha>
      <Aparelhos />
      <Modal aberto={trocando} aoFechar={() => setTrocando(false)} titulo="Trocar a senha">
        <FormTrocarSenha aoFechar={() => setTrocando(false)} />
      </Modal>
    </>
  );
}

function FormTrocarSenha({ aoFechar }: { aoFechar: () => void }) {
  const toast = useToast();
  const campoAtual = useRef<HTMLInputElement>(null);
  const campoNova = useRef<HTMLInputElement>(null);
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [erroNova, setErroNova] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const falta = faltaNaSenha(nova);
    setErroNova(falta);
    setErro(atual ? null : "Escreva a senha atual.");
    if (!atual) return campoAtual.current?.focus();
    if (falta) return campoNova.current?.focus();
    setSalvando(true);
    try {
      await api("/api/conta/senha", { method: "PUT", body: { atual, nova } });
      toast("Senha trocada. Os outros aparelhos saíram da conta.");
      aoFechar();
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <input type="email" name="email" autoComplete="username" value={contaAberta?.email} readOnly hidden />
      <CampoSenha ref={campoAtual} rotulo="Senha atual" valor={atual} aoMudar={setAtual} desativado={salvando} />
      <CampoSenha
        ref={campoNova}
        rotulo="Senha nova"
        nova
        valor={nova}
        aoMudar={(valor) => {
          setNova(valor);
          if (erroNova && !faltaNaSenha(valor)) setErroNova(null);
        }}
        erro={erroNova}
        desativado={salvando}
      />
      <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
      <RodapeModal>
        <Botao type="button" variante="secundario" onClick={aoFechar} disabled={salvando}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando}>
          Trocar a senha
        </Botao>
      </RodapeModal>
    </form>
  );
}

function Aparelhos() {
  const toast = useToast();
  const lista = useCarregar(() => api<Aparelho[]>("/api/conta/sessoes"), [], []);
  const [saindo, setSaindo] = useState<number | "outros" | null>(null);
  const outros = lista.dados.filter((a) => !a.atual);

  const tirar = async (qual: number | "outros") => {
    setSaindo(qual);
    try {
      await api(qual === "outros" ? "/api/conta/sessoes" : `/api/conta/sessoes/${qual}`, { method: "DELETE" });
      toast(qual === "outros" ? "Os outros aparelhos saíram da conta." : "Esse aparelho saiu da conta.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await lista.recarregar();
    setSaindo(null);
  };

  return (
    <Linha rotulo="Aparelhos conectados" dica="Não reconhece algum? Tire-o daqui e troque a senha." largo>
      {lista.erro ? (
        <AvisoErro texto={lista.erro} aoTentar={lista.recarregar} />
      ) : !lista.pronto ? (
        <p className="text-sm text-ink-3">Buscando os aparelhos…</p>
      ) : (
        <>
          <ul className="divide-y divide-line border-y border-line">
            {lista.dados.map((a) => (
              <li key={a.id} className="flex min-h-14 items-center justify-between gap-4 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{a.aparelho}</p>
                  <p className="text-sm text-ink-3">
                    {a.atual ? "Este aparelho" : `Usado em ${QUANDO.format(new Date(a.usada_em))}`}
                  </p>
                </div>
                {!a.atual && (
                  <Botao
                    variante="fantasma"
                    tamanho="sm"
                    aria-label={`Tirar ${a.aparelho} da conta`}
                    onClick={() => tirar(a.id)}
                    carregando={saindo === a.id}
                    disabled={saindo !== null}
                  >
                    Tirar
                  </Botao>
                )}
              </li>
            ))}
          </ul>
          {outros.length > 1 && (
            <Botao
              variante="secundario"
              tamanho="sm"
              className="mt-3"
              onClick={() => tirar("outros")}
              carregando={saindo === "outros"}
              disabled={saindo !== null}
            >
              Tirar todos os outros
            </Botao>
          )}
        </>
      )}
    </Linha>
  );
}
