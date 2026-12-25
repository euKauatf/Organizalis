import { useEffect, useRef, useState } from "react";
import { BotaoSair } from "../components/conta/BotaoSair";
import { CampoSenha } from "../components/conta/CampoSenha";
import { faltaNaSenha } from "../components/conta/senha";
import { useCodigoDoLink } from "../components/conta/codigoDoLink";
import { Abrindo, Moldura } from "../components/conta/Moldura";
import { AvisoErro, Botao, Campo } from "../components/ui";
import { api, mensagemDeErro } from "../lib/api";
import { contaAberta, type Conta } from "../lib/conta";
import { abrirNoAparelho, irParaOInicio } from "../lib/sessao";

export function Convite() {
  const codigo = useCodigoDoLink();
  if (!codigo) {
    return (
      <Moldura titulo="Falta um pedaço do link" texto="Abra o link do convite inteiro, do jeito que você recebeu.">
        <IrParaEntrar />
      </Moldura>
    );
  }
  if (contaAberta) {
    return (
      <Moldura
        titulo="Este aparelho já tem uma conta"
        texto={`Ele está com a conta de ${contaAberta.nome}. Para criar outra aqui, saia dela antes.`}
      >
        <div className="flex flex-col gap-2">
          <BotaoSair depois={() => window.location.reload()}>Sair e continuar</BotaoSair>
          <Botao variante="secundario" onClick={irParaOInicio}>
            Ficar nesta conta
          </Botao>
        </div>
      </Moldura>
    );
  }
  return <CriarConta key={codigo} codigo={codigo} />;
}

function IrParaEntrar() {
  return (
    <Botao variante="secundario" className="w-full" onClick={irParaOInicio}>
      Já tenho conta
    </Botao>
  );
}

function CriarConta({ codigo }: { codigo: string }) {
  const [email, setEmail] = useState<string | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    api<{ email: string }>("/api/conta/convite/ver", { method: "POST", body: { codigo } })
      .then((convite) => setEmail(convite.email))
      .catch((e) => setProblema(mensagemDeErro(e)));
  }, [codigo, tentativa]);

  if (email !== null) return <FormCriarConta codigo={codigo} emailDoConvite={email} />;
  if (!problema) return <Abrindo texto="Abrindo o convite…" />;
  return (
    <Moldura titulo="Não deu para abrir o convite">
      <div className="space-y-5">
        <AvisoErro
          texto={problema}
          aoTentar={() => {
            setProblema(null);
            setTentativa((n) => n + 1);
          }}
        />
        <IrParaEntrar />
      </div>
    </Moldura>
  );
}

/** Sem e-mail no convite, quem recebeu escreve o seu. */
function FormCriarConta({ codigo, emailDoConvite }: { codigo: string; emailDoConvite: string }) {
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState(emailDoConvite);
  const [senha, setSenha] = useState("");
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (criando) return;
    const falta = faltaNaSenha(senha);
    setErroSenha(falta);
    setErro(!nome.trim() ? "Escreva o seu nome." : !email.trim() ? "Escreva o seu e-mail." : null);
    if (!nome.trim()) return campoNome.current?.focus();
    if (!email.trim()) return campoEmail.current?.focus();
    if (falta) return campoSenha.current?.focus();
    setCriando(true);
    try {
      const conta = await api<Conta>("/api/conta/convite", { method: "POST", body: { codigo, email: email.trim(), nome: nome.trim(), senha } });
      await abrirNoAparelho(conta);
      irParaOInicio();
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setCriando(false);
    }
  };

  return (
    <Moldura titulo="Criar a sua conta" texto="No app, só você vê os seus compromissos, finanças e anotações.">
      <form onSubmit={enviar} noValidate className="space-y-5">
        <Campo rotulo="Seu nome">
          <input
            ref={campoNome}
            className="field"
            name="nome"
            autoComplete="given-name"
            maxLength={80}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            readOnly={criando}
          />
        </Campo>
        <Campo rotulo="Seu e-mail" dica={emailDoConvite ? undefined : "É com ele que você vai entrar."}>
          <input
            ref={campoEmail}
            className={`field ${emailDoConvite ? "text-ink-2" : ""}`}
            type="email"
            name="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={criando || emailDoConvite !== ""}
          />
        </Campo>
        <CampoSenha
          ref={campoSenha}
          rotulo="Senha"
          nova
          valor={senha}
          aoMudar={(valor) => {
            setSenha(valor);
            if (erroSenha && !faltaNaSenha(valor)) setErroSenha(null);
          }}
          erro={erroSenha}
          desativado={criando}
        />
        <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
        <Botao type="submit" className="w-full" carregando={criando}>
          {criando ? "Criando a conta…" : "Criar conta"}
        </Botao>
      </form>
    </Moldura>
  );
}
