import { useEffect } from "react";
import { useSalvo } from "../../lib/armazenamento";
import { useSistemaEscuro } from "../../lib/hooks";
import { aplicarPrefs, PREFS_CHAVE, PREFS_PADRAO, type Prefs } from "../../lib/prefs";
import { TEMAS_CHAVE, TEMAS_PADRAO, type TemaPersonalizado } from "../../lib/temas";

export function PrefsSync() {
  const [prefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const [temas] = useSalvo<TemaPersonalizado[]>(TEMAS_CHAVE, TEMAS_PADRAO);
  const escuro = useSistemaEscuro();
  useEffect(() => {
    aplicarPrefs(prefs, temas);
  }, [prefs, temas, escuro]);
  return null;
}
