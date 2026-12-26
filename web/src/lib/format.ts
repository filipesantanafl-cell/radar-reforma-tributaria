import { STATUS_META, type RadarItem } from "@/types/radar";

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
  return lines.filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== "")).join("\n");
}
