"use client";

import { ArrowUpRight, Briefcase, ChevronRight, Clock } from "lucide-react";
import { formatFullDate, formatRelativeDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import type { RadarItem, ViewMode } from "@/types/radar";

interface NewsCardProps {
  item: RadarItem;
  viewMode: ViewMode;
  activeTema: string | null;
  onSelect: (item: RadarItem) => void;
  onSelectTema: (tema: string) => void;
}

export function NewsCard({
  item,
  viewMode,
  activeTema,
  onSelect,
  onSelectTema,
}: NewsCardProps) {
  const tierLabel = item.fonte.tier ? `T${item.fonte.tier}` : "T-";
  const relDate = formatRelativeDate(item.publicado_em);
  const fullDate = formatFullDate(item.publicado_em);
  const isOfficial = item.status_certeza === "oficial";

  if (viewMode === "lista") {
    return (
      <article
        className={`group relative rounded-xl border bg-white p-3.5 transition-all hover:border-stone-300 hover:shadow-sm dark:bg-[#131720] dark:hover:border-slate-700 sm:px-5 sm:py-4 ${
          isOfficial
            ? "border-emerald-200/90 border-l-[3px] border-l-emerald-600 dark:border-emerald-900/70 dark:border-l-emerald-500"
            : "border-stone-200/90 dark:border-slate-800/90"
        }`}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
              <StatusBadge status={item.status_certeza} compact />
              <span className="truncate font-medium text-stone-700 dark:text-slate-300">
                {item.fonte.nome}
              </span>
              <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-600 dark:bg-slate-800 dark:text-slate-300">
                {tierLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px]" title={fullDate}>
                <Clock className="h-3 w-3" aria-hidden="true" />
                {relDate}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onSelect(item)}
              className="block w-full text-left text-[15px] font-semibold leading-snug text-stone-900 transition-colors hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
            >
              {item.titulo}
            </button>

            {item.impacto_pratico && (
              <p className="line-clamp-1 text-xs text-stone-600 dark:text-slate-400">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Impacto: </span>
                {item.impacto_pratico}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-stone-100 pt-2 dark:border-slate-800/80 sm:border-t-0 sm:pt-0">
            <div className="flex flex-wrap gap-1 sm:hidden">
              {item.temas.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Detalhes
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Abrir fonte original: ${item.titulo}`}
                  className="inline-flex items-center justify-center rounded-lg border border-stone-200 p-1.5 text-stone-600 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group flex h-full flex-col rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md dark:bg-[#131720] dark:shadow-none dark:hover:border-slate-700 sm:p-5 ${
        isOfficial
          ? "border-emerald-200/90 border-t-[3px] border-t-emerald-600 dark:border-emerald-900/70 dark:border-t-emerald-500"
          : "border-stone-200/90 dark:border-slate-800/90"
      }`}
    >
      {/* Topo: badge + fonte + data */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={item.status_certeza} />
        <span
          className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-500 dark:text-slate-400"
          title={fullDate}
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          {relDate}
        </span>
      </div>

      {/* Meta da fonte */}
      <div className="mt-2.5 flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
        <span className="truncate font-medium text-stone-700 dark:text-slate-300">
          {item.fonte.nome}
        </span>
        <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:bg-slate-800 dark:text-slate-300">
          {tierLabel}
        </span>
      </div>

      {/* Título clicável */}
      <h2 className="mt-2 text-[16px] font-bold leading-snug tracking-[-0.01em] text-stone-900 dark:text-slate-50 sm:text-[17px]">
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="text-left transition-colors hover:text-emerald-700 focus:outline-none focus-visible:underline dark:hover:text-emerald-400"
        >
          {item.titulo}
        </button>
      </h2>

      {/* Resumo */}
      {item.resumo_ia && (
        <p className="mt-2.5 line-clamp-3 text-[13.5px] leading-relaxed text-stone-600 dark:text-slate-300">
          {item.resumo_ia}
        </p>
      )}

      {/* Impacto prático em destaque */}
      {item.impacto_pratico && (
        <div className="mt-3.5 rounded-xl border border-stone-200/70 bg-stone-50/90 p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <Briefcase className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Impacto prático</span>
          </div>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-stone-700 dark:text-slate-200">
            {item.impacto_pratico}
          </p>
        </div>
      )}

      {/* Rodapé fixado na base do card */}
      <div className="mt-auto pt-4">
        {item.temas.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {item.temas.map((tag) => {
              const selected = activeTema?.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTema(tag)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                    selected
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-stone-200/80 bg-stone-100/70 text-stone-600 hover:border-stone-300 hover:bg-stone-100 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-3 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 transition hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-400"
          >
            <span>Ler análise completa</span>
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>Fonte</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
