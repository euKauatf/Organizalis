import { useEffect } from "react";
import { useSalvo } from "../../lib/armazenamento";
import { aplicarPrefs, PREFS_CHAVE, PREFS_PADRAO, type Prefs } from "../../lib/prefs";

export function PrefsSync() {
  const [prefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  useEffect(() => {
    aplicarPrefs(prefs);
  }, [prefs]);
  return null;
}
