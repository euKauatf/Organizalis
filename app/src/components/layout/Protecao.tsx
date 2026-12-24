import { Component, type ReactNode } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Botao } from "../ui";
import { COM_CONTA } from "../../lib/conta";

const FALHA_AO_BAIXAR = /dynamically imported module|importing a module script|unable to preload/i;

interface Props {
  children: ReactNode;
  local?: string;
  telaInteira?: boolean;
}

interface Estado {
  erro: Error | null;
  local?: string;
}

export class Protecao extends Component<Props, Estado> {
  state: Estado = { erro: null, local: this.props.local };

  static getDerivedStateFromError(erro: unknown): Partial<Estado> {
    return { erro: erro instanceof Error ? erro : new Error(String(erro)) };
  }

  static getDerivedStateFromProps(props: Props, estado: Estado): Partial<Estado> | null {
    return props.local === estado.local ? null : { erro: null, local: props.local };
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;

    const { telaInteira } = this.props;
    const naoBaixou = FALHA_AO_BAIXAR.test(erro.message);
    const titulo = naoBaixou
      ? "Não consegui abrir esta página"
      : telaInteira
        ? "O Organizalis parou de funcionar"
        : "Esta página parou de funcionar";
    const texto = naoBaixou
      ? COM_CONTA
        ? "Uma parte do app não carregou. Confira a internet e recarregue."
        : "Uma parte do app não carregou. Confira se o servidor está ligado e recarregue."
      : telaInteira
        ? "O que já estava salvo continua guardado. Recarregue para voltar."
        : "O resto do app continua funcionando, e o que já estava salvo continua guardado.";

    return (
      <div
        role="alert"
        className={`grid place-items-center px-5 ${telaInteira ? "min-h-screen bg-bg text-ink" : "min-h-[60vh]"}`}
      >
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-bad-soft text-bad">
            <TriangleAlert size={26} />
          </span>
          <h1 className="section-title text-2xl">{titulo}</h1>
          <p className="mt-2 text-ink-2">{texto}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {!naoBaixou && !telaInteira && (
              <Botao onClick={() => this.setState({ erro: null })}>Tentar de novo</Botao>
            )}
            <Botao
              variante={naoBaixou || telaInteira ? "primario" : "secundario"}
              onClick={() => window.location.reload()}
            >
              <RotateCw size={16} /> Recarregar
            </Botao>
          </div>
          <details className="mt-6 w-full text-sm text-ink-3">
            <summary className="cursor-pointer py-2 hover:text-ink">Detalhes do erro</summary>
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-left font-mono text-xs break-words text-ink-2">
              {erro.message || erro.name}
            </p>
          </details>
        </div>
      </div>
    );
  }
}
