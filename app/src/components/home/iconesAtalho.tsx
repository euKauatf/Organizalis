import {
  BookOpen,
  CalendarDays,
  CircleCheck,
  DollarSign,
  Gamepad2,
  GraduationCap,
  Heart,
  House,
  Languages,
  NotebookPen,
  Settings,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { IconeAtalho, TomAtalho } from "../../lib/layout";

export const ICONES: Record<IconeAtalho, LucideIcon> = {
  casa: House,
  calendario: CalendarDays,
  carteira: Wallet,
  anotacao: NotebookPen,
  estudo: GraduationCap,
  idioma: Languages,
  livro: BookOpen,
  jogo: Gamepad2,
  coracao: Heart,
  check: CircleCheck,
  cifrao: DollarSign,
  pessoa: User,
  config: Settings,
};

export const TONS: Record<TomAtalho, { nome: string; texto: string }> = {
  accent: { nome: "Destaque", texto: "text-accent-text" },
  gold: { nome: "Dourado", texto: "text-gold" },
  good: { nome: "Verde", texto: "text-good" },
  ink: { nome: "Neutro", texto: "text-ink-2" },
};
