import { AvisoErro } from "../ui";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import { definirBandeja, definirInicioComWindows, lerOpcoesApp, type OpcoesApp } from "../../lib/opcoesApp";
import { Interruptor, Linha } from "./Pecas";

const MONTADO_EM: string = import.meta.env.VITE_MONTADO_EM;

function montagem(iso: string): string {
  const data = new Date(iso);
  return `, de ${data.toLocaleDateString("pt-BR")} às ${data.toLocaleTimeString("pt-BR", { timeStyle: "short" })}`;
}

export function SecaoApp() {
  const toast = useToast();
  const { dados: opcoes, erro, recarregar } = useCarregar<OpcoesApp | null>(lerOpcoesApp, [], null);

  const mudar = async (acao: () => Promise<void>) => {
    try {
      await acao();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    await recarregar();
  };

  if (erro) {
    return (
      <div className="p-5 sm:px-6">
        <AvisoErro texto="Não consegui ler as opções do app. Ele pode estar desatualizado." aoTentar={recarregar} />
      </div>
    );
  }
  if (!opcoes) return <Linha rotulo="Lendo as opções do app…" />;

  return (
    <>
      <Linha
        rotulo="Continuar aberto ao fechar a janela"
        dica="O app fica num ícone perto do relógio, e o atalho das notas rápidas continua funcionando. Para fechar de vez, clique no ícone com o botão direito e escolha Sair."
      >
        <Interruptor
          rotulo="Continuar aberto ao fechar a janela"
          ligado={opcoes.bandeja}
          aoMudar={(ligada) => mudar(() => definirBandeja(ligada))}
        />
      </Linha>
      <Linha
        rotulo="Abrir junto com o Windows"
        dica={
          !opcoes.instalado
            ? "Disponível só no app instalado. Este é o de desenvolvimento."
            : opcoes.bandeja
              ? "Começa só com o ícone perto do relógio, sem abrir a janela."
              : "A janela abre quando você entra no Windows."
        }
      >
        {opcoes.instalado && (
          <Interruptor
            rotulo="Abrir junto com o Windows"
            ligado={opcoes.com_o_windows}
            aoMudar={(ligado) => mudar(() => definirInicioComWindows(ligado))}
          />
        )}
      </Linha>
      <Linha rotulo="Versão">
        <span className="tabular text-sm text-ink-2">
          {opcoes.versao}
          {!opcoes.instalado ? " (desenvolvimento)" : MONTADO_EM && montagem(MONTADO_EM)}
        </span>
      </Linha>
    </>
  );
}
