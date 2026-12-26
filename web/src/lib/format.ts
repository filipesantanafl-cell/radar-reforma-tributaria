import {
  STATUS_META,
  TIPO_MUDANCA_META,
  VIGENCIA_META,
  type MudancaRegulatoria,
  type RadarItem,
} from "@/types/radar";

export function formatRelativeDate(iso: string | null): string {
  if (!iso) return "Sem data";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Sem data";

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  if (diffHours < 24) return `há ${diffHours}h`;
  if (diffDays === 1) return "ontem";
  if (diffDays < 7) return `há ${diffDays} dias`;

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    timeZone: "America/Sao_Paulo",
  })
    .format(date)
    .replace(".", "");
}

export function formatFullDate(iso: string | null): string {
  if (!iso) return "Data não informada";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Data não informada";

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export function formatDateOnly(isoDate: string | null): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(date)
    .replace(".", "");
}

export function formatCountdown(isoDate: string | null): {
  label: string;
  urgent: boolean;
  past: boolean;
} {
  if (!isoDate) return { label: "", urgent: false, past: false };
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return { label: "", urgent: false, past: false };

  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.round((target - todayUtc) / 86_400_000);

  if (diffDays === 0) return { label: "hoje", urgent: true, past: false };
  if (diffDays === 1) return { label: "amanhã", urgent: true, past: false };
  if (diffDays > 1 && diffDays <= 15) {
    return { label: `em ${diffDays} dias`, urgent: true, past: false };
  }
  if (diffDays > 15) return { label: `em ${diffDays} dias`, urgent: false, past: false };
  return { label: `há ${Math.abs(diffDays)} dias`, urgent: false, past: true };
}

export function formatWeekRange(inicio: string, fim: string): string {
  return `${formatDateOnly(inicio).replace(/ \d{4}$/, "")} – ${formatDateOnly(fim)}`;
}

export function buildBriefingText(item: RadarItem): string {
  const status = STATUS_META[item.status_certeza].label.toUpperCase();
  const tier = item.fonte.tier ? `Tier ${item.fonte.tier}` : "Tier N/D";
  const lines = [
    `[${status}] ${item.titulo}`,
    `Fonte: ${item.fonte.nome} (${tier}) · ${formatFullDate(item.publicado_em)}`,
    "",
    item.resumo_ia ? `Resumo: ${item.resumo_ia}` : "",
    item.impacto_pratico ? `Impacto prático: ${item.impacto_pratico}` : "",
    item.temas.length > 0 ? `Temas: ${item.temas.join(", ")}` : "",
    item.url ? `Link: ${item.url}` : "",
  ];
  return lines
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""))
    .join("\n");
}

export function buildMudancaBriefingText(mudanca: MudancaRegulatoria): string {
  const tipo = TIPO_MUDANCA_META[mudanca.tipo_mudanca].label.toUpperCase();
  const vigencia = VIGENCIA_META[mudanca.status_vigencia].label;
  const lines = [
    `[${tipo} · ${vigencia}] ${mudanca.titulo_regra}`,
    mudanca.data_limite ? `Data-chave: ${formatDateOnly(mudanca.data_limite)}` : "",
    "",
    mudanca.antes ? `Antes: ${mudanca.antes}` : "",
    `Agora: ${mudanca.agora}`,
    mudanca.quem_afeta.length > 0 ? `Quem afeta: ${mudanca.quem_afeta.join(", ")}` : "",
  ];
  return lines
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""))
    .join("\n");
}
