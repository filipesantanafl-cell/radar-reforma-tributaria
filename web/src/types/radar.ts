export type StatusCerteza = "oficial" | "analise" | "especulacao";

export interface FonteInfo {
  nome: string;
  tier: 1 | 2 | 3 | null;
}

export interface RadarItem {
  id: number;
  url: string;
  titulo: string;
  resumo_ia: string;
  status_certeza: StatusCerteza;
  temas: string[];
  impacto_pratico: string;
  publicado_em: string | null;
  coletado_em: string | null;
  fonte: FonteInfo;
}

export type TipoMudanca =
  | "prazo_alterado"
  | "nova_regra"
  | "regra_alterada"
  | "suspensa_ou_caiu"
  | "em_disputa";

export type StatusVigencia = "confirmada" | "alterada" | "suspensa" | "em_disputa";

export interface MudancaRegulatoria {
  id: number;
  chave_regra: string;
  titulo_regra: string;
  tipo_mudanca: TipoMudanca;
  status_vigencia: StatusVigencia;
  antes: string | null;
  agora: string;
  data_limite: string | null;
  quem_afeta: string[];
  itens_fonte_ids: number[];
  semana_referencia: string;
  criado_em: string;
  atualizado_em: string;
}

export type DestaqueCategoria = "mudou" | "caiu" | "prazo" | "atencao";

export interface DestaqueSemanal {
  categoria: DestaqueCategoria;
  texto: string;
  item_ids: number[];
}

export interface ResumoSemanal {
  id: number;
  semana_inicio: string;
  semana_fim: string;
  titulo: string;
  sintese_executiva: string;
  destaques: DestaqueSemanal[];
  total_itens_analisados: number;
  atualizado_em: string;
}

export interface ExecucaoColeta {
  id: number;
  origem: "automatica" | "manual_app" | "manual_cli";
  status: "em_andamento" | "concluida" | "parcial" | "erro";
  iniciado_em: string;
  finalizado_em: string | null;
  fontes_total: number;
  fontes_ok: number;
  fontes_erro: string[];
  itens_salvos: number;
  itens_duplicados: number;
  itens_barrados: number;
  mudancas_atualizadas: number;
  mensagem: string | null;
}

export type SortOption = "recentes" | "oficiais_primeiro" | "tier";
export type ViewMode = "grade" | "lista";
export type ActiveTab = "mudancas" | "noticias";

export const STATUS_META: Record<
  StatusCerteza,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  oficial: {
    label: "Oficial",
    shortLabel: "Oficial",
    description: "Norma, comunicado formal, DOU, Nota Técnica ou Lei Complementar publicada.",
  },
  analise: {
    label: "Análise técnica",
    shortLabel: "Análise",
    description: "Interpretação técnica, jurídica ou contábil fundamentada em regras definidas.",
  },
  especulacao: {
    label: "Especulação",
    shortLabel: "Especulação",
    description: "Propostas, estudos, projetos em discussão ou cenários sem ato formal publicado.",
  },
};

export const TIER_META: Record<number, { short: string; label: string; description: string }> = {
  1: {
    short: "Tier 1",
    label: "Tier 1 · Órgão oficial",
    description: "Fonte institucional oficial (ex.: Receita Federal / gov.br).",
  },
  2: {
    short: "Tier 2",
    label: "Tier 2 · Portal técnico",
    description: "Veículo especializado em contabilidade, fiscal e tributário.",
  },
  3: {
    short: "Tier 3",
    label: "Tier 3 · Imprensa / Agregador",
    description: "Cobertura jornalística geral e agregadores de notícias.",
  },
};

export const TIPO_MUDANCA_META: Record<
  TipoMudanca,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  prazo_alterado: {
    label: "Prazo alterado",
    shortLabel: "Prazo alterado",
    badgeClass:
      "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70",
  },
  suspensa_ou_caiu: {
    label: "Suspensa / Caiu",
    shortLabel: "Caiu / Suspensa",
    badgeClass:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  },
  nova_regra: {
    label: "Nova regra",
    shortLabel: "Nova regra",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  },
  regra_alterada: {
    label: "Regra alterada",
    shortLabel: "Regra alterada",
    badgeClass:
      "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
  },
  em_disputa: {
    label: "Em disputa",
    shortLabel: "Em disputa",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  },
};

export const VIGENCIA_META: Record<
  StatusVigencia,
  { label: string; dotClass: string }
> = {
  confirmada: { label: "Confirmada", dotClass: "bg-emerald-500" },
  alterada: { label: "Alterada", dotClass: "bg-blue-500" },
  suspensa: { label: "Suspensa", dotClass: "bg-rose-500" },
  em_disputa: { label: "Em disputa", dotClass: "bg-amber-500" },
};
