"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  GitCompareArrows,
  Scale,
  Sparkles,
  Users,
} from "lucide-react";
import {
  buildMudancaBriefingText,
  formatCountdown,
  formatDateOnly,
  formatFullDate,
  formatWeekRange,
} from "@/lib/format";
import {
  TIPO_MUDANCA_META,
  VIGENCIA_META,
  type DestaqueCategoria,
  type MudancaRegulatoria,
  type RadarItem,
  type ResumoSemanal,
  type TipoMudanca,
} from "@/types/radar";

interface ChangesViewProps {
  mudancas: MudancaRegulatoria[];
  resumos: ResumoSemanal[];
  itemsById: Map<number, RadarItem>;
  onOpenItem: (item: RadarItem) => void;
}

const DESTAQUE_STYLE: Record<
  DestaqueCategoria,
  { label: string; icon: typeof Sparkles; className: string }
> = {
  mudou: {
    label: "Mudou",
    icon: GitCompareArrows,
    className: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  },
  caiu: {
    label: "Caiu / Suspenso",
    icon: Ban,
    className: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  prazo: {
    label: "Prazo",
    icon: CalendarClock,
    className: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  },
  atencao: {
    label: "Atenção",
    icon: AlertTriangle,
    className: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
};

export function ChangesView({
  mudancas,
  resumos,
  itemsById,
  onOpenItem,
}: ChangesViewProps) {
  const [selectedWeek, setSelectedWeek] = useState<string>(
    resumos[0]?.semana_inicio ?? ""
  );
  const [selectedTipo, setSelectedTipo] = useState<TipoMudanca | "todas">("todas");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const resumoAtual = useMemo(() => {
    if (!resumos.length) return null;
    return resumos.find((r) => r.semana_inicio === selectedWeek) ?? resumos[0];
  }, [resumos, selectedWeek]);

  // Próximos prazos com data concreta (ordenados cronologicamente)
  const prazos = useMemo(() => {
    return mudancas
      .filter((m) => Boolean(m.data_limite))
      .sort((a, b) => (a.data_limite ?? "").localeCompare(b.data_limite ?? ""));
  }, [mudancas]);

  // Mudanças filtradas por tipo
  const mudancasFiltradas = useMemo(() => {
    if (selectedTipo === "todas") return mudancas;
    return mudancas.filter((m) => m.tipo_mudanca === selectedTipo);
  }, [mudancas, selectedTipo]);

  const tipoCounts = useMemo(() => {
    const map: Record<TipoMudanca, number> = {
      prazo_alterado: 0,
      suspensa_ou_caiu: 0,
      nova_regra: 0,
      regra_alterada: 0,
      em_disputa: 0,
    };
    for (const m of mudancas) {
      map[m.tipo_mudanca] = (map[m.tipo_mudanca] ?? 0) + 1;
    }
    return map;
  }, [mudancas]);

  async function handleCopyMudanca(mudanca: MudancaRegulatoria) {
    try {
      await navigator.clipboard.writeText(buildMudancaBriefingText(mudanca));
      setCopiedId(mudanca.id);
      setTimeout(() => setCopiedId((prev) => (prev === mudanca.id ? null : prev)), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  function openFirstLinkedItem(ids: number[]) {
    for (const id of ids) {
      const found = itemsById.get(id);
      if (found) {
        onOpenItem(found);
        return;
      }
    }
  }

  if (!resumoAtual && mudancas.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center dark:border-slate-800 dark:bg-[#131720]/60">
        <GitCompareArrows className="h-8 w-8 text-stone-400" />
        <h2 className="mt-3 text-base font-bold text-stone-800 dark:text-slate-100">
          Nenhuma mudança regulatória consolidada ainda
        </h2>
        <p className="mt-1 max-w-md text-sm text-stone-500 dark:text-slate-400">
          Clique em <strong>Verificar fontes agora</strong> no topo para coletar notícias e
          gerar o primeiro comparativo <em>Antes → Agora</em> da semana.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Resumo Executivo da Semana */}
      {resumoAtual && (
        <section
          aria-label="Resumo executivo da semana"
          className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800/90 dark:bg-[#131720] sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Briefing semanal
                </span>
                <span className="font-mono text-xs text-stone-500 dark:text-slate-400">
                  {formatWeekRange(resumoAtual.semana_inicio, resumoAtual.semana_fim)}
                </span>
                <span className="text-xs text-stone-400 dark:text-slate-500">
                  · {resumoAtual.total_itens_analisados} notícias analisadas
                </span>
              </div>

              <h2 className="pt-1 text-lg font-extrabold tracking-tight text-stone-900 dark:text-white sm:text-xl">
                {resumoAtual.titulo}
              </h2>
            </div>

            {resumos.length > 1 && (
              <select
                aria-label="Selecionar semana do resumo"
                value={resumoAtual.semana_inicio}
                onChange={(e) => setSelectedWeek(e.target.value)}
                className="h-9 shrink-0 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-semibold text-stone-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {resumos.map((r) => (
                  <option key={r.semana_inicio} value={r.semana_inicio}>
                    Semana {formatWeekRange(r.semana_inicio, r.semana_fim)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <p className="mt-3 text-sm leading-relaxed text-stone-700 dark:text-slate-300 sm:text-[15px]">
            {resumoAtual.sintese_executiva}
          </p>

          {resumoAtual.destaques.length > 0 && (
            <ul className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {resumoAtual.destaques.map((destaque, idx) => {
                const style =
                  DESTAQUE_STYLE[destaque.categoria] ?? DESTAQUE_STYLE.mudou;
                const Icon = style.icon;
                const hasLinked = destaque.item_ids.some((id) => itemsById.has(id));

                return (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-stone-200/70 bg-stone-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-900/50"
                  >
                    <span
                      className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.className}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {style.label}
                    </span>
                    <div className="min-w-0 flex-1 text-[13px] leading-snug text-stone-700 dark:text-slate-200">
                      <p>{destaque.texto}</p>
                      {hasLinked && (
                        <button
                          type="button"
                          onClick={() => openFirstLinkedItem(destaque.item_ids)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          Ver notícia-fonte ({destaque.item_ids.length})
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-3 text-[11px] text-stone-400 dark:text-slate-500">
            Resumo atualizado em {formatFullDate(resumoAtual.atualizado_em)}
          </p>
        </section>
      )}

      {/* 2. Radar de Prazos */}
      {prazos.length > 0 && (
        <section aria-label="Próximos prazos críticos" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              <CalendarClock className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              Radar de prazos e datas-chave
            </h3>
            <span className="font-mono text-[11px] text-stone-400">
              {prazos.length} {prazos.length === 1 ? "marco" : "marcos"}
            </span>
          </div>

          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {prazos.map((marco) => {
              const countdown = formatCountdown(marco.data_limite);
              const vigencia = VIGENCIA_META[marco.status_vigencia];
              return (
                <button
                  key={marco.id}
                  type="button"
                  onClick={() => openFirstLinkedItem(marco.itens_fonte_ids)}
                  className="flex w-72 shrink-0 flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-4 text-left transition hover:border-violet-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#131720] dark:hover:border-violet-700 sm:w-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-violet-50 px-2.5 py-1 font-mono text-xs font-bold text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                      {formatDateOnly(marco.data_limite)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        countdown.urgent
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : countdown.past
                            ? "bg-stone-100 text-stone-500 dark:bg-slate-800 dark:text-slate-400"
                            : "bg-stone-100 text-stone-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {countdown.label}
                    </span>
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-sm font-bold text-stone-900 dark:text-slate-100">
                    {marco.titulo_regra}
                  </p>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-stone-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${vigencia.dotClass}`} />
                      {vigencia.label}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Ver fonte →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Changelog Antes -> Agora */}
      <section aria-label="Changelog de regras e mudanças" className="space-y-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <Scale className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            O que mudou (Antes → Agora)
          </h3>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedTipo("todas")}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                selectedTipo === "todas"
                  ? "border-stone-900 bg-stone-900 text-white dark:border-emerald-500 dark:bg-emerald-600"
                  : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              Todas ({mudancas.length})
            </button>
            {(
              [
                "prazo_alterado",
                "suspensa_ou_caiu",
                "nova_regra",
                "regra_alterada",
                "em_disputa",
              ] as TipoMudanca[]
            ).map((tipo) => {
              const count = tipoCounts[tipo];
              if (count === 0) return null;
              const active = selectedTipo === tipo;
              return (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => setSelectedTipo(tipo)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "border-stone-900 bg-stone-900 text-white dark:border-emerald-500 dark:bg-emerald-600"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {TIPO_MUDANCA_META[tipo].shortLabel} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {mudancasFiltradas.map((mudanca) => {
            const tipoMeta = TIPO_MUDANCA_META[mudanca.tipo_mudanca];
            const vigenciaMeta = VIGENCIA_META[mudanca.status_vigencia];
            const linkedItems = mudanca.itens_fonte_ids
              .map((id) => itemsById.get(id))
              .filter((x): x is RadarItem => Boolean(x));

            return (
              <article
                key={mudanca.id}
                className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800/90 dark:bg-[#131720] sm:p-5"
              >
                {/* Topo do card */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${tipoMeta.badgeClass}`}
                    >
                      {tipoMeta.label}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                      <span className={`h-1.5 w-1.5 rounded-full ${vigenciaMeta.dotClass}`} />
                      {vigenciaMeta.label}
                    </span>

                    {mudanca.data_limite && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-violet-800 dark:bg-violet-950/50 dark:text-violet-300">
                        <CalendarClock className="h-3 w-3" aria-hidden="true" />
                        {formatDateOnly(mudanca.data_limite)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyMudanca(mudanca)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition hover:bg-stone-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {copiedId === mudanca.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>

                {/* Título */}
                <h4 className="mt-3 text-base font-bold leading-snug text-stone-900 dark:text-white sm:text-lg">
                  {mudanca.titulo_regra}
                </h4>

                {/* Bloco Diff: Antes -> Agora */}
                {mudanca.antes ? (
                  <div className="mt-3.5 grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-[1fr_auto_1fr]">
                    <div className="rounded-xl border border-stone-200/90 bg-stone-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        Como era antes
                      </span>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-stone-600 line-through decoration-stone-400/70 dark:text-slate-400">
                        {mudanca.antes}
                      </p>
                    </div>

                    <div className="flex items-center justify-center py-0.5 text-stone-400 md:py-0">
                      <ArrowRight
                        className="h-4 w-4 rotate-90 md:rotate-0"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/60 p-3.5 dark:border-emerald-900/70 dark:bg-emerald-950/30">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Como ficou agora
                      </span>
                      <p className="mt-1 text-[13.5px] font-medium leading-relaxed text-stone-900 dark:text-slate-100">
                        {mudanca.agora}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      Nova determinação / atualização
                    </span>
                    <p className="mt-1 text-[13.5px] font-medium leading-relaxed text-stone-900 dark:text-slate-100">
                      {mudanca.agora}
                    </p>
                  </div>
                )}

                {/* Rodapé: Quem afeta + Fontes clicáveis */}
                <div className="mt-4 flex flex-col gap-3 border-t border-stone-100 pt-3 dark:border-slate-800/80 sm:flex-row sm:items-center sm:justify-between">
                  {mudanca.quem_afeta.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Users
                        className="h-3.5 w-3.5 shrink-0 text-stone-400"
                        aria-hidden="true"
                      />
                      {mudanca.quem_afeta.map((publico) => (
                        <span
                          key={publico}
                          className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {publico}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div />
                  )}

                  {linkedItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-stone-400">
                        Fontes ({linkedItems.length}):
                      </span>
                      {linkedItems.slice(0, 3).map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => onOpenItem(src)}
                          className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-emerald-600"
                          title={src.titulo}
                        >
                          <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{src.fonte.nome}</span>
                        </button>
                      ))}
                      {linkedItems.length > 3 && (
                        <button
                          type="button"
                          onClick={() => onOpenItem(linkedItems[3])}
                          className="rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-semibold text-stone-500 hover:bg-stone-50 dark:border-slate-700 dark:text-slate-400"
                        >
                          +{linkedItems.length - 3}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
