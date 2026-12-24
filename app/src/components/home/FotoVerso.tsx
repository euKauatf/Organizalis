import { useState } from "react";
import cantigasImg from "../../assets/cantigas_de_peregrino.jpg";
import { useFoto } from "../../lib/fotos";

export function FotoVerso({ src, alt, className }: { src: string | null; alt: string; className: string }) {
  const { url, falha } = useFoto(src);
  const [falhou, setFalhou] = useState(false);

  if (src && !url && !falha) return <div className={className} />;
  if (falha === "indisponivel") {
    return <div className={`${className} grid place-items-center p-4 text-center text-sm opacity-75`}>Foto indisponível agora.</div>;
  }
  return (
    <img
      src={falhou || !url ? cantigasImg : url}
      alt={alt}
      onError={() => setFalhou(true)}
      className={className}
    />
  );
}
