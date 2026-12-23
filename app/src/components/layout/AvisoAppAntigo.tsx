import { useAppAntigo } from "../../lib/versao";

export function AvisoAppAntigo() {
  if (!useAppAntigo()) return null;
  return (
    <div role="alert" className="mb-6 rounded-xl border border-gold/30 bg-gold-soft px-4 py-3 text-sm text-ink">
      <p className="font-semibold">Este Organizalis está desatualizado</p>
      <p className="mt-1 text-ink-2">
        Outro computador já usa uma versão mais nova. Instale a atualização aqui para voltar a ver e salvar seus dados. Se
        você estava escrevendo algo, copie o texto antes de fechar.
      </p>
    </div>
  );
}
