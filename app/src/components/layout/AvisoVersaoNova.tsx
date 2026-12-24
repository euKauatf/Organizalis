import { useState } from "react";
import { Botao } from "../ui";
import { useAoVoltar } from "../../lib/aoVoltar";
import { atualizarAgora, procurarVersaoNova, useVersaoNova } from "../../lib/instalacao";

export function AvisoVersaoNova() {
  const temNova = useVersaoNova();
  const [atualizando, setAtualizando] = useState(false);
  useAoVoltar(procurarVersaoNova);
  if (!temNova) return null;
  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm"
    >
      <p className="min-w-0 text-ink">Tem uma versão nova do Organizalis.</p>
      <Botao
        tamanho="sm"
        carregando={atualizando}
        onClick={() => {
          setAtualizando(true);
          atualizarAgora();
        }}
      >
        Atualizar
      </Botao>
    </div>
  );
}
