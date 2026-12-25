import {
  Briefcase,
  Bus,
  Car,
  Church,
  Circle,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  User,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { CorCategoria } from "./types";
import { CORES_CATEGORIA } from "./agenda";
import { hojeISO } from "./format";

export type TipoConta = "corrente" | "poupanca" | "carteira" | "investimento";
export type TipoCategoria = "entrada" | "saida";
export type TipoLancamento = "entrada" | "saida" | "transferencia" | "pagamento_fatura";

export interface Conta {
  id: number;
  nome: string;
  tipo: TipoConta;
  cor: CorCategoria;
  saldo_inicial: number;
  arquivada: boolean;
}

export interface CategoriaFin {
  id: number;
  nome: string;
  tipo: TipoCategoria;
  cor: CorCategoria;
  icone: string;
  arquivada: boolean;
}

export interface Lancamento {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valor: number;
  data: string;
  categoria_id: number | null;
  conta_id: number | null;
  conta_destino_id: number | null;
  cartao_id: number | null;
  fatura_mes: string | null;
  parcela_num: number | null;
  parcela_total: number | null;
  grupo_parcela: number | null;
  recorrente_id: number | null;
  meta_id: number | null;
  pago: boolean;
  observacao: string | null;
}

/** Nasce ao pagar uma fatura ou mexer numa meta, então só se apaga: não dá para editar. */
export function ligadoAOutraArea(l: Lancamento): boolean {
  return l.tipo === "pagamento_fatura" || l.meta_id !== null;
}

/** Marcado como pago, mas com data futura: o saldo só muda no dia. */
export function agendado(l: Lancamento): boolean {
  return l.pago && (!l.cartao_id || l.tipo === "pagamento_fatura") && l.data.slice(0, 10) > hojeISO();
}

export function situacaoDe(l: Lancamento): string {
  return agendado(l) ? "Agendado" : l.pago ? "Pago" : "Previsto";
}

export interface LancamentoDados {
  tipo: "entrada" | "saida" | "transferencia";
  descricao: string;
  valor: number;
  data: string;
  categoria_id: number | null;
  conta_id: number | null;
  conta_destino_id: number | null;
  cartao_id?: number | null;
  parcelas?: number;
  pago: boolean;
  observacao: string | null;
  repetir?: boolean;
}

export interface RecorrenteDados {
  tipo: "entrada" | "saida";
  descricao: string;
  valor: number;
  categoria_id: number | null;
  conta_id: number | null;
  cartao_id: number | null;
  dia: number;
  inicio: string;
  fim: string | null;
  ativo: boolean;
}

export interface Recorrente extends RecorrenteDados {
  id: number;
  proxima: string | null;
  atrasados: number;
}

export function passouNesteMes(dia: number, hoje = new Date()): boolean {
  const ultimo = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  return Math.min(dia, ultimo) < hoje.getDate();
}

export function mesAPartirDe(hoje: Date, meses: number): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() + meses, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function inicioSugerido(dia: number, hoje = new Date()): string {
  return mesAPartirDe(hoje, passouNesteMes(dia, hoje) ? 1 : 0);
}

export interface Cartao {
  id: number;
  nome: string;
  cor: CorCategoria;
  limite: number;
  dia_fechamento: number;
  dia_vencimento: number;
  conta_pagamento_id: number | null;
  arquivado: boolean;
}

export type StatusFatura = "vazia" | "aberta" | "fechada" | "vencida" | "paga";

export interface Fatura {
  mes: string;
  fechamento: string;
  vencimento: string;
  total: number;
  pago: number;
  restante: number;
  previsto: number;
  status: StatusFatura;
}

export interface ResumoCartao {
  id: number;
  nome: string;
  cor: CorCategoria;
  limite: number;
  usado: number;
  disponivel: number;
  conta_pagamento_id: number | null;
  fatura: Fatura;
  atrasado: number;
  em_aberto: Fatura[];
}

export interface FaturaDetalhe {
  cartao: Cartao;
  fatura: Fatura;
  itens: Lancamento[];
  pagamentos: Lancamento[];
  faturas: Fatura[];
  aberta: string;
  usado: number;
  disponivel: number;
}

export interface Compra {
  valor: number;
  data: string;
  fatura_mes: string | null;
  parcelas: number;
  cartao_id: number | null;
}

export const STATUS_FATURA: Record<StatusFatura, { rotulo: string; classe: string }> = {
  vazia: { rotulo: "Sem compras", classe: "text-ink-3 bg-surface-2" },
  aberta: { rotulo: "Aberta", classe: "text-accent-text bg-accent-soft" },
  fechada: { rotulo: "Fechada", classe: "text-gold bg-gold-soft" },
  vencida: { rotulo: "Vencida", classe: "text-bad bg-bad-soft" },
  paga: { rotulo: "Paga", classe: "text-good bg-good-soft" },
};

function noDia(ano: number, mes0: number, dia: number): Date {
  const ultimo = new Date(ano, mes0 + 1, 0).getDate();
  return new Date(ano, mes0, Math.min(dia, ultimo));
}

export function mesDaFatura(dataISO: string, fechamento: number, vencimento: number): string {
  const [a, m, d] = dataISO.slice(0, 10).split("-").map(Number);
  const data = new Date(a, m - 1, d);
  let mes0 = m - 1 + (data >= noDia(a, m - 1, fechamento) ? 1 : 0);
  if (vencimento <= fechamento) mes0 += 1;
  const alvo = new Date(a, mes0, 1);
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}`;
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function rotuloMes(chave: string, comAno = true): string {
  const [a, m] = chave.split("-").map(Number);
  return comAno ? `${MESES_CURTOS[m - 1]}/${a}` : MESES_CURTOS[m - 1];
}

export interface SaldoConta {
  id: number;
  nome: string;
  tipo: TipoConta;
  cor: CorCategoria;
  saldo: number;
  saldo_previsto: number;
  dia_a_dia: boolean;
}

export interface GastoCategoria {
  categoria_id: number | null;
  nome: string | null;
  cor: CorCategoria | null;
  icone: string | null;
  total: number;
  limite: number | null;
}

export interface LivreParaGastar {
  disponivel: number;
  por_dia: number;
  dias: number;
  ate: string;
  em_contas: number;
  previstos: number;
  faturas: { cartao_id: number; nome: string; valor: number }[];
  metas: number;
  a_receber: number;
}

export interface ComparacaoMes {
  ate: string;
  parcial: boolean;
  entrou: number;
  saiu: number;
  entrou_antes: number;
  saiu_antes: number;
}

export interface RitmoMes {
  atual: number[];
  anterior: number[];
}

export interface ResumoFinancas {
  mes: string;
  contas: SaldoConta[];
  saldo_total: number;
  saldo_previsto: number;
  entrou: number;
  saiu: number;
  resultado: number;
  a_receber: number;
  a_pagar: number;
  comparacao: ComparacaoMes | null;
  livre: LivreParaGastar | null;
  ritmo: RitmoMes;
  por_categoria: GastoCategoria[];
  pendentes: Lancamento[];
  cartoes: ResumoCartao[];
}

export const TIPOS_CONTA: Record<TipoConta, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira",
  investimento: "Investimento",
};

export const ICONES: Record<string, { rotulo: string; Icone: LucideIcon }> = {
  talheres: { rotulo: "Comida", Icone: Utensils },
  carrinho: { rotulo: "Mercado", Icone: ShoppingCart },
  onibus: { rotulo: "Transporte", Icone: Bus },
  carro: { rotulo: "Carro", Icone: Car },
  casa: { rotulo: "Casa", Icone: House },
  recibo: { rotulo: "Contas", Icone: Receipt },
  lazer: { rotulo: "Lazer", Icone: Gamepad2 },
  saude: { rotulo: "Saúde", Icone: HeartPulse },
  estudo: { rotulo: "Estudo", Icone: GraduationCap },
  igreja: { rotulo: "Igreja", Icone: Church },
  pessoa: { rotulo: "Pessoal", Icone: User },
  maleta: { rotulo: "Trabalho", Icone: Briefcase },
  notebook: { rotulo: "Notebook", Icone: Laptop },
  presente: { rotulo: "Presente", Icone: Gift },
  viagem: { rotulo: "Viagem", Icone: Plane },
  pet: { rotulo: "Pet", Icone: PawPrint },
  roupa: { rotulo: "Roupa", Icone: Shirt },
  celular: { rotulo: "Celular", Icone: Smartphone },
  porquinho: { rotulo: "Guardar", Icone: PiggyBank },
  circulo: { rotulo: "Outro", Icone: Circle },
};

export const CORES = CORES_CATEGORIA;

export function hexDaCor(cor: string | null | undefined): string {
  return CORES_CATEGORIA[(cor ?? "cinza") as CorCategoria]?.hex ?? CORES_CATEGORIA.cinza.hex;
}

export function iconeDe(nome: string | null | undefined): LucideIcon {
  return ICONES[nome ?? "circulo"]?.Icone ?? Circle;
}

export function lerValor(texto: string): number {
  const limpo = texto.replace(/[R$\s]/g, "");
  const soMilhar = /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normal = limpo.includes(",") || soMilhar ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normal);
  return Number.isFinite(n) ? n : NaN;
}

export function valorParaCampo(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function variacao(atual: number, anterior: number): number | null {
  if (!anterior) return null;
  return ((atual - anterior) / anterior) * 100;
}

export function detalheLancamento(
  l: Lancamento,
  contas: Conta[],
  categorias: CategoriaFin[],
  cartoes: Cartao[] = [],
): string {
  const conta = contas.find((c) => c.id === l.conta_id)?.nome;
  const cartao = cartoes.find((c) => c.id === l.cartao_id)?.nome ?? "Cartão";
  if (l.tipo === "pagamento_fatura") return `Pagamento de fatura · ${conta ?? "?"}`;
  if (l.cartao_id) {
    const categoria = categorias.find((c) => c.id === l.categoria_id)?.nome ?? "Sem categoria";
    const parcela = l.parcela_total ? ` · ${l.parcela_num}/${l.parcela_total}` : "";
    return `${categoria} · ${cartao}${parcela}`;
  }
  if (l.tipo === "transferencia") {
    const destino = contas.find((c) => c.id === l.conta_destino_id)?.nome;
    return `${conta ?? "?"} → ${destino ?? "?"}`;
  }
  const categoria = categorias.find((c) => c.id === l.categoria_id)?.nome ?? "Sem categoria";
  return conta ? `${categoria} · ${conta}` : categoria;
}

export interface Meta {
  id: number;
  titulo: string;
  valor_alvo: number;
  prazo: string | null;
  conta_id: number | null;
  cor: CorCategoria;
  icone: string;
  concluida_em: string | null;
  guardado: number;
  guardado_mes: number;
}

export interface MovimentoMeta {
  id: number;
  meta_id: number;
  valor: number;
  data: string;
  lancamento_id: number | null;
  conta_id: number | null;
}

export interface RitmoMeta {
  falta: number;
  pct: number;
  meses: number | null;
  porMes: number | null;
  noRitmo: boolean | null;
  prazoPassou: boolean;
}

export function ritmoMeta(m: Meta, hoje = new Date()): RitmoMeta {
  const falta = Math.max(0, m.valor_alvo - m.guardado);
  const pct = m.valor_alvo > 0 ? Math.min(100, (m.guardado / m.valor_alvo) * 100) : 0;
  if (!m.prazo || m.concluida_em) return { falta, pct, meses: null, porMes: null, noRitmo: null, prazoPassou: false };
  const [a, mes] = m.prazo.split("-").map(Number);
  const meses = (a - hoje.getFullYear()) * 12 + (mes - 1 - hoje.getMonth()) + 1;
  if (meses <= 0) return { falta, pct, meses: 0, porMes: null, noRitmo: false, prazoPassou: true };
  const faltavaNoInicioDoMes = Math.max(0, m.valor_alvo - (m.guardado - m.guardado_mes));
  const porMes = Math.ceil((faltavaNoInicioDoMes / meses) * 100) / 100;
  return { falta, pct, meses, porMes, noRitmo: m.guardado_mes >= porMes, prazoPassou: false };
}

export type ModoFinancas = "basico" | "avancado";
export const MODO_FINANCAS_CHAVE = "financas:modo";

export interface LinhaOrcamento {
  categoria_id: number;
  nome: string;
  cor: CorCategoria;
  icone: string;
  limite_padrao: number | null;
  limite_mes: number | null;
  gasto: number;
  previsto: number;
}

export interface Orcamentos {
  mes: string;
  categorias: LinhaOrcamento[];
  sem_categoria: number;
}

export interface MesRelatorio {
  mes: string;
  entrou: number;
  saiu: number;
  a_receber: number;
  a_pagar: number;
  saldo: number;
  previsto: boolean;
}

export interface CategoriaNoMes {
  mes: string;
  categoria_id: number | null;
  total: number;
}

export interface Relatorio {
  meses: MesRelatorio[];
  categorias: CategoriaNoMes[];
}

export const COR_NIVEL = { ok: "var(--good)", perto: "var(--gold)", estourou: "var(--bad)" };

export function nivelOrcamento(gasto: number, limite: number): keyof typeof COR_NIVEL {
  if (gasto > limite + 0.004) return "estourou";
  if (gasto >= limite * 0.8) return "perto";
  return "ok";
}

const TIPOS_LANCAMENTO: Record<TipoLancamento, string> = {
  entrada: "Entrada",
  saida: "Saída",
  transferencia: "Transferência",
  pagamento_fatura: "Pagamento de fatura",
};

export function rotuloTipo(l: Lancamento): string {
  if (l.tipo === "saida" && l.cartao_id) return "Cartão";
  return TIPOS_LANCAMENTO[l.tipo];
}

export function origemLancamento(l: Lancamento, contas: Conta[], cartoes: Cartao[]): string {
  const conta = (id: number | null) => contas.find((c) => c.id === id)?.nome ?? "";
  if (l.cartao_id && l.tipo === "saida") {
    const nome = cartoes.find((c) => c.id === l.cartao_id)?.nome ?? "Cartão";
    return l.parcela_total ? `${nome} ${l.parcela_num}/${l.parcela_total}` : nome;
  }
  if (l.tipo === "transferencia") return `${conta(l.conta_id)} → ${conta(l.conta_destino_id)}`;
  return conta(l.conta_id);
}

function celulaCsv(valor: string | number): string {
  const texto = typeof valor === "number" ? valor.toFixed(2).replace(".", ",") : valor;
  return /[;"\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function lancamentosEmCsv(
  lancamentos: Lancamento[],
  contas: Conta[],
  categorias: CategoriaFin[],
  cartoes: Cartao[],
): string {
  const cabecalho = ["Data", "Descrição", "Tipo", "Categoria", "Conta ou cartão", "Valor", "Situação", "Observação"];
  const linhas = lancamentos.map((l) => {
    const [a, m, d] = l.data.slice(0, 10).split("-");
    const sinal = l.tipo === "entrada" ? 1 : l.tipo === "saida" ? -1 : 0;
    return [
      `${d}/${m}/${a}`,
      l.descricao,
      rotuloTipo(l),
      categorias.find((c) => c.id === l.categoria_id)?.nome ?? "",
      origemLancamento(l, contas, cartoes),
      sinal === 0 ? l.valor : sinal * l.valor,
      situacaoDe(l),
      l.observacao ?? "",
    ].map(celulaCsv);
  });
  return "\ufeff" + [cabecalho.map(celulaCsv), ...linhas].map((linha) => linha.join(";")).join("\r\n");
}

export function baixarArquivo(nome: string, conteudo: string, tipo = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
