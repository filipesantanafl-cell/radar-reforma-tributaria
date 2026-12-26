"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Briefcase,
  Check,
  Clock,
  Copy,
  FileText,
  Layers,
  X,
} from "lucide-react";
import { buildBriefingText, formatFullDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { STATUS_META, TIER_META, type RadarItem } from "@/types/radar";

interface ItemDrawerProps {
  item: RadarItem | null;
  onClose: () => void;
  onSelectTema: (tema: string) => void;
}

export function ItemDrawer({ item, onClose, onSelectTema }: ItemDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
    if (!item) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const statusMeta = STATUS_META[item.status_certeza];
  const tierMeta = item.fonte.tier ? TIER_META[item.fonte.tier] : null;

  async function handleCopy() {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(buildBriefingText(item));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full flex-col rounded-t-2xl border-t border-stone-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#11151d] sm:h-full sm:max-h-none sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Alça mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-stone-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-200/80 px-5 py-4 dark:border-slate-800 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status_certeza} />
            {tierMeta && (
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-stone-700 dark:bg-slate-800 dark:text-slate-300">
                {tierMeta.short}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="rounded-lg p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-slate-400">
              <span className="font-semibold text-stone-800 dark:text-slate-200">
                {item.fonte.nome}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatFullDate(item.publicado_em)}
              </span>
            </div>
            <h2
              id="drawer-title"
              className="mt-2.5 text-xl font-bold leading-snug tracking-[-0.015em] text-stone-900 dark:text-white sm:text-2xl"
            >
              {item.titulo}
            </h2>
          </div>

          {/* Explicação do nível de certeza */}
          <div className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-stone-50/80 px-3.5 py-2.5 text-xs text-stone-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />
            <p>
              <strong className="font-semibold text-stone-800 dark:text-slate-100">
                {statusMeta.label}:
              </strong>{" "}
              {statusMeta.description}
              {tierMeta ? ` (${tierMeta.label})` : ""}
            </p>
          </div>

          {/* Resumo IA */}
          {item.resumo_ia && (
            <section className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Resumo técnico
              </h3>
              <p className="text-[15px] leading-relaxed text-stone-700 dark:text-slate-200">
                {item.resumo_ia}
              </p>
            </section>
          )}

          {/* Impacto prático */}
          {item.impacto_pratico && (
            <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                Impacto prático
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-stone-800 dark:text-slate-100">
                {item.impacto_pratico}
              </p>
            </section>
          )}

          {/* Temas */}
          {item.temas.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Temas relacionados
              </h3>
              <div className="flex flex-wrap gap-2">
                {item.temas.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectTema(tag);
                      onClose();
                    }}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-emerald-600"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Rodapé com ações */}
        <div className="flex flex-col gap-2.5 border-t border-stone-200/80 bg-stone-50/80 px-5 py-4 dark:border-slate-800 dark:bg-[#0e1219] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:w-auto"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Resumo copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copiar resumo</span>
              </>
            )}
          </button>

          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 sm:w-auto"
            >
              <span>Abrir fonte original</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
