import { useRef, useState } from "react";
import { AvisoErro, Botao, Campo } from "../ui";
import { api, mensagemDeErro } from "../../lib/api";
import type { Conta } from "../../lib/conta";
import { CampoSenha } from "./CampoSenha";

export function FormEntrar({ emailFixo, aoEntrar }: { emailFixo?: string; aoEntrar: (conta: Conta) => void }) {
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(emailFixo ?? "");
  const [senha, setSenha] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entrando) return;
    const vazio = !email.trim() ? campoEmail : !senha ? campoSenha : null;
    if (vazio) {
      setErro(vazio === campoEmail ? "Escreva o seu e-mail." : "Escreva a sua senha.");
      vazio.current?.focus();
      return;
    }
    setEntrando(true);
    setErro(null);
    try {
      aoEntrar(await api<Conta>("/api/conta/entrar", { method: "POST", body: { email: email.trim(), senha } }));
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setEntrando(false);
      campoSenha.current?.focus();
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      <Campo rotulo="E-mail">
        <input
          ref={campoEmail}
          className="field"
          type="email"
          name="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          readOnly={entrando || emailFixo !== undefined}
        />
      </Campo>
      <CampoSenha ref={campoSenha} rotulo="Senha" valor={senha} aoMudar={setSenha} desativado={entrando} />
      <div role="alert">{erro && <AvisoErro texto={erro} />}</div>
      <Botao type="submit" className="w-full" carregando={entrando}>
        {entrando ? "Entrando…" : "Entrar"}
      </Botao>
      <details className="text-sm text-ink-2">
        <summary className="cursor-pointer py-2.5 font-medium hover:text-ink">Esqueci a senha</summary>
        <p>Peça um link novo a quem convidou você. Com ele, você escolhe outra senha, e seus dados continuam como estão.</p>
      </details>
      {emailFixo === undefined && (
        <details className="text-sm text-ink-2">
          <summary className="cursor-pointer py-2.5 font-medium hover:text-ink">Ainda não tenho conta</summary>
          <p>
            Peça um convite a quem já cuida do Organizalis. É um link: abra no navegador, crie a conta e entre aqui com o mesmo
            e-mail e senha.
          </p>
        </details>
      )}
    </form>
  );
}
