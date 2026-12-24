import { useId, useState, type Ref } from "react";
import { Eye, EyeOff } from "lucide-react";
import { BotaoIcone } from "../ui";
import { SENHA_MINIMA } from "./senha";

export function CampoSenha({
  rotulo,
  valor,
  aoMudar,
  nova = false,
  erro,
  desativado,
  ref,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  nova?: boolean;
  erro?: string | null;
  desativado?: boolean;
  ref?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const [aMostra, setAMostra] = useState(false);
  const dica = nova ? `${SENHA_MINIMA} caracteres ou mais. Uma frase que só você diria funciona bem.` : null;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink-2">
        {rotulo}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          className="field pr-12"
          type={aMostra ? "text" : "password"}
          name={nova ? "senha-nova" : "senha"}
          autoComplete={nova ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={400}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          readOnly={desativado}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro || dica ? `${id}-dica` : undefined}
        />
        <BotaoIcone
          rotulo={aMostra ? "Esconder a senha" : "Mostrar a senha"}
          onClick={() => setAMostra((v) => !v)}
          className="absolute top-1/2 right-0.5 -translate-y-1/2"
        >
          {aMostra ? <EyeOff size={18} /> : <Eye size={18} />}
        </BotaoIcone>
      </div>
      {(erro || dica) && (
        <p id={`${id}-dica`} className={`mt-1.5 text-sm ${erro ? "font-medium text-bad" : "text-ink-3"}`}>
          {erro ?? dica}
        </p>
      )}
    </div>
  );
}
