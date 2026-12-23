import { useSalvo } from "../../lib/armazenamento";
import { mensagemDeErro } from "../../lib/api";
import { useToast } from "../ui/Toast";
import { abrirNotaSolta, estaNoDesktop } from "./desktop";
import { CHAVE_NOTAS, NOTAS_PADRAO, garantirNota, type EstadoNotas } from "./notas";

export function useNotasRapidas() {
  const [estado, setEstado] = useSalvo<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
  const toast = useToast();
  const desktop = estaNoDesktop();

  const alternar = () => {
    if (desktop) {
      setEstado((atual) => garantirNota(atual));
      abrirNotaSolta(estado.fixada).catch((erro) => toast(mensagemDeErro(erro), "erro"));
      return;
    }
    setEstado((atual) => (atual.aberta ? { ...atual, aberta: false } : garantirNota({ ...atual, aberta: true })));
  };

  return { estado, setEstado, alternar, desktop };
}
