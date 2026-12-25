import { useState } from "react";
import { Copy, Share2, UserPlus } from "lucide-react";
import { AvisoErro, Botao, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { CampoSenha } from "../conta/CampoSenha";
import { api, mensagemDeErro } from "../../lib/api";
import { contaAberta } from "../../lib/conta";
import { useCarregar } from "../../lib/hooks";
import { Linha } from "./Pecas";

interface Pessoa {
  id: number;
  nome: string;
  email: string;
  dono: boolean;
}

interface ConviteAberto {
  id: number;
  email: string;
  criado_em: string;
  vence_em: string;
}

interface LinkPronto {
  titulo: string;
  texto: string;
  link: string;
}

const DIA = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

const CRIADO = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const nomeDoConvite = (c: ConviteAberto) => c.email || `Convite de ${CRIADO.format(new Date(c.criado_em))}`;

export function SecaoPessoas() {
  const toast = useToast();
  const pessoas = useCarregar(() => api<Pessoa[]>("/api/contas"), [], []);
  const convites = useCarregar(() => api<ConviteAberto[]>("/api/convites"), [], []);
  const [criando, setCriando] = useState(false);
  const [redefinindo, setRedefinindo] = useState<Pessoa | null>(null);
  const [link, setLink] = useState<LinkPronto | null>(null);
  const erro = pessoas.erro ?? convites.erro;

  const convidar = async () => {
    setCriando(true);
    try {
      const { link } = await api<{ link: string }>("/api/convites", { method: "POST", body: {} });
      setLink({
        titulo: "Convite pronto",
        texto: "Mande este link para a pessoa. Ele vale por 30 dias e só cria uma conta. Depois de criada, a conta não vence.",
        link,
      });
      convites.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    setCriando(false);
  };

  const cancelar = async (convite: ConviteAberto) => {
    try {
      await api(`/api/convites/${convite.id}`, { method: "DELETE" });
      toast("Esse convite não vale mais.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await convites.recarregar();
  };

  return (
    <>
      <Linha rotulo="Convidar alguém" dica="Você manda um link, e a pessoa cria a conta dela, com um espaço só seu.">
        <Botao variante="secundario" tamanho="sm" onClick={convidar} carregando={criando}>
          {!criando && <UserPlus size={15} />} Criar convite
        </Botao>
      </Linha>

      {erro && (
        <div className="px-5 py-4 sm:px-6">
          <AvisoErro
            texto={erro}
            aoTentar={() => {
              pessoas.recarregar();
              convites.recarregar();
            }}
          />
        </div>
      )}

      {convites.dados.map((c) => (
        <Linha key={`convite-${c.id}`} rotulo={nomeDoConvite(c)} dica={`Convite aberto até ${DIA.format(new Date(c.vence_em))}.`}>
          <Botao variante="fantasma" tamanho="sm" aria-label={`Cancelar: ${nomeDoConvite(c)}`} onClick={() => cancelar(c)}>
            Cancelar convite
          </Botao>
        </Linha>
      ))}

      {pessoas.dados
        .filter((p) => p.id !== contaAberta?.id)
        .map((p) => (
          <Linha key={p.id} rotulo={p.nome} dica={p.email}>
            <Botao
              variante="fantasma"
              tamanho="sm"
              aria-label={`Criar um link de senha nova para ${p.nome}`}
              onClick={() => setRedefinindo(p)}
            >
              Link de senha nova
            </Botao>
          </Linha>
        ))}

      <Modal aberto={redefinindo !== null} aoFechar={() => setRedefinindo(null)} titulo="Link de senha nova">
        {redefinindo && (
          <FormRedefinir
            pessoa={redefinindo}
            aoFechar={() => setRedefinindo(null)}
            aoCriar={(pronto) => {
              setRedefinindo(null);
              setLink(pronto);
            }}
          />
        )}
      </Modal>

      <Modal aberto={link !== null} aoFechar={() => setLink(null)} titulo={link?.titulo ?? ""}>
        {link && <MostrarLink {...link} />}
      </Modal>
    </>
  );
}

function FormRedefinir({
  pessoa,
  aoFechar,
  aoCriar,
}: {
  pessoa: Pessoa;
  aoFechar: () => void;
  aoCriar: (link: LinkPronto) => void;
}) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (criando) return;
    if (!senha) return setErro("Escreva a sua senha.");
    setCriando(true);
    setErro(null);
    try {
      const { link } = await api<{ link: string }>(`/api/contas/${pessoa.id}/redefinir`, { method: "POST", body: { senha } });
      aoCriar({
        titulo: "Link pronto",
        texto: `Mande este link para ${pessoa.nome}. Ele vale por 1 hora e só pode ser usado uma vez.`,
        link,
      });
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setCriando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <p className="text-sm text-ink-2">
        Com o link, {pessoa.nome} escolhe outra senha. A senha atual vale até lá. Para criar, confirme a sua.
      </p>
      <CampoSenha rotulo="A sua senha" valor={senha} aoMudar={setSenha} desativado={criando} />
      <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
      <RodapeModal>
        <Botao type="button" variante="secundario" onClick={aoFechar} disabled={criando}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={criando}>
          Criar o link
        </Botao>
      </RodapeModal>
    </form>
  );
}

function MostrarLink({ texto, link }: LinkPronto) {
  const toast = useToast();

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Link copiado.");
    } catch {
      toast("Não consegui copiar. Selecione o link e copie.", "erro");
    }
  };

  const mandar = () => navigator.share({ text: link }).catch(() => {});

  return (
    <>
      <p className="text-ink-2">{texto}</p>
      <input
        className="field mt-4"
        aria-label="Link"
        value={link}
        readOnly
        onFocus={(e) => e.currentTarget.select()}
      />
      <p className="mt-2 text-sm text-ink-3">Depois de fechar esta janela, ele não aparece mais.</p>
      <RodapeModal>
        {"share" in navigator && (
          <Botao variante="secundario" onClick={mandar}>
            <Share2 size={16} /> Enviar
          </Botao>
        )}
        <Botao onClick={copiar}>
          <Copy size={16} /> Copiar o link
        </Botao>
      </RodapeModal>
    </>
  );
}
