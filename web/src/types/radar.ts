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

export type SortOption = "recentes" | "oficiais_primeiro" | "tier";
export type ViewMode = "grade" | "lista";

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
