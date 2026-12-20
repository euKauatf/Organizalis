import { Component, type ReactNode } from "react";

export class ProtecaoNotas extends Component<{ children: ReactNode; aoFalhar: () => void }, { falhou: boolean }> {
  state = { falhou: false };

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  componentDidCatch() {
    this.props.aoFalhar();
  }

  render() {
    if (this.state.falhou) return null;
    return this.props.children;
  }
}
