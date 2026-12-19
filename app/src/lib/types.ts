export interface Tarefa {
  id: number;
  titulo: string;
  descricao: string | null;
  data_tarefa: string;
  concluida: boolean;
}

export interface Transacao {
  id: number;
  tipo: "entrada" | "saida";
  descricao: string;
  categoria: string;
  metodo_pgto: string;
  valor: number;
  data: string;
}

export interface Meta {
  id: number;
  tipo: string;
  titulo: string;
  valor_alvo: number;
  valor_atual: number;
}

export interface GastoFixo {
  id: number;
  mes_referencia: string;
  descricao: string;
  valor_estimado: number;
  valor_pago: number;
  pago: boolean;
  data_vencimento: string;
}

export interface ResumoMensal {
  salario_mes: number;
  salario_investido: number;
  reserva_meta: number;
  reserva_emergencial: number;
}

export interface RegraDinheiro {
  id: number;
  titulo: string;
  porcentagem: number;
  tipo_alvo: string;
}

export interface ItemAnotacao {
  id: number;
  titulo: string;
  emoji: string;
  cor: string;
  parent_id: number | null;
  tipo: "pasta" | "arquivo";
  conteudo: string | null;
}

export interface Palavra {
  id: number;
  palavra: string;
  genero: string | null;
  traducao: string;
  classe_gramatical: string | null;
  plural?: string | null;
  pronuncia?: string | null;
  proxima_revisao?: string | null;
  repeticoes?: number;
}

export interface RegraGramatical {
  id: number;
  titulo: string;
  categoria: string;
  conteudo: string;
}

export interface ArquivoResumo {
  id: number;
  titulo: string;
  emoji: string;
  cor: string;
  parent_id: number | null;
}
