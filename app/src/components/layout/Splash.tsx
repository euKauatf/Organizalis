import { useEffect, useState } from "react";
import { Simbolo } from "../brand/Simbolo";
import "./Splash.css";

const NOME = "Organizalis";
const FRASE = "Seu mundo, em ordem.";
const ATRASO = 0.1;
const SAIDA_MS = 1500;
const SUMIR_MS = 250;

function letras(texto: string, inicio: number, passo: number) {
  return Array.from(texto).map((ch, i) => (
    <span
      key={i}
      className="splash-letra"
      style={{ animationDelay: `${(ATRASO + inicio + i * passo).toFixed(3)}s` }}
    >
      {ch === " " ? "\u00a0" : ch}
    </span>
  ));
}

export function Splash({ onFim }: { onFim: () => void }) {
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    const saida = window.setTimeout(() => setSaindo(true), SAIDA_MS);
    const fim = window.setTimeout(onFim, SAIDA_MS + SUMIR_MS);
    return () => {
      window.clearTimeout(saida);
      window.clearTimeout(fim);
    };
  }, [onFim]);

  const pular = () => {
    setSaindo(true);
    window.setTimeout(onFim, SUMIR_MS);
  };

  return (
    <div className={`splash${saindo ? " splash-saindo" : ""}`} onClick={pular} role="presentation">
      <div className="splash-marca">
        <Simbolo className="splash-simbolo" altura="clamp(110px, min(22vh, 34vw), 220px)" />
        <div className="splash-texto">
          <span className="splash-nome" aria-label={NOME}>
            {letras(NOME, 0.15, 0.03)}
          </span>
          <span className="splash-frase" aria-label={FRASE}>
            {letras(FRASE, 0.45, 0.015)}
          </span>
        </div>
      </div>
    </div>
  );
}
