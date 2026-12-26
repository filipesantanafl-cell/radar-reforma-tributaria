"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownWideNarrow,
  LayoutGrid,
  List,
  Moon,
  Radar,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { fetchRadarItems } from "@/lib/supabase";
import { formatRelativeDate } from "@/lib/format";
import { NewsCard } from "@/components/NewsCard";
import { ItemDrawer } from "@/components/ItemDrawer";
import {
  type RadarItem,
  type SortOption,
  type StatusCerteza,
  type ViewMode,
} from "@/types/radar";

interface RadarDashboardProps {
  initialItems: RadarItem[];
  initialError?: string | null;
}

const PAGE_SIZE = 12;

const STATUS_WEIGHT: Record<StatusCerteza, number> = {
  oficial: 0,
  analise: 1,
  especulacao: 2,
};

export function RadarDashboard({ initialItems, initialError = null }: RadarDashboardProps) {
  const [items, setItems] = useState<RadarItem[]>(initialItems);
  const [error, setError] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedStatus, setSelectedStatus] = useState<StatusCerteza | "todos">("todos");
  const [selectedTier, setSelectedTier] = useState<number | null>(null);
  const [selectedTema, setSelectedTema] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("recentes");
  const [viewMode, setViewMode] = useState<ViewMode>("grade");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [activeItem, setActiveItem] = useState<RadarItem | null>(null);
  const [isDark, setIsDark] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sincroniza tema inicial + lê filtros da URL no cliente
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));

    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get("status");
    if (statusParam === "oficial" || statusParam === "analise" || statusParam === "especulacao") {
      setSelectedStatus(statusParam);
    }
    const tierParam = params.get("tier");
    if (tierParam === "1" || tierParam === "2" || tierParam === "3") {
      setSelectedTier(Number(tierParam));
    }
    const temaParam = params.get("tema");
    if (temaParam) setSelectedTema(temaParam);

    const qParam = params.get("q");
    if (qParam) setSearchQuery(qParam);
  }, []);

  // Atalho "/" para focar busca no desktop
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Persiste filtros na URL para compartilhamento
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedStatus !== "todos") params.set("status", selectedStatus);
    if (selectedTier !== null) params.set("tier", String(selectedTier));
    if (selectedTema) params.set("tema", selectedTema);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());

    const queryString = params.toString();
    const newUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
    window.history.replaceState(null, "", newUrl);
  }, [selectedStatus, selectedTier, selectedTema, searchQuery]);

  // Reset paginação quando filtros mudam
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedStatus, selectedTier, selectedTema, searchQuery, sortBy]);

  const toggleTheme = useCallback(() => {
    const nextDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextDark);
    setIsDark(nextDark);
    try {
      localStorage.setItem("radar-theme", nextDark ? "dark" : "light");
    } catch {
      // ignora restrição de storage
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const fresh = await fetchRadarItems();
      setItems(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar dados do Supabase.");
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Temas mais frequentes extraídos automaticamente dos itens
  const topTemas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const tema of item.temas) {
        const clean = tema.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tema]) => tema);
  }, [items]);

  // Contagem base considerando busca, tier e tema (para manter KPIs clicáveis consistentes)
  const itemsByBaseFilters = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedTier !== null && item.fonte.tier !== selectedTier) return false;
      if (
        selectedTema &&
        !item.temas.some((t) => t.toLowerCase() === selectedTema.toLowerCase())
      ) {
        return false;
      }
      if (term) {
        const haystack = [
          item.titulo,
          item.resumo_ia,
          item.impacto_pratico,
          item.fonte.nome,
          item.temas.join(" "),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [items, selectedTier, selectedTema, searchQuery]);

  const counts = useMemo(() => {
    let oficial = 0;
    let analise = 0;
    let especulacao = 0;
    for (const item of itemsByBaseFilters) {
      if (item.status_certeza === "oficial") oficial++;
      else if (item.status_certeza === "analise") analise++;
      else especulacao++;
    }
    return {
      total: itemsByBaseFilters.length,
      oficial,
      analise,
      especulacao,
    };
  }, [itemsByBaseFilters]);

  const filteredItems = useMemo(() => {
    const list =
      selectedStatus === "todos"
        ? itemsByBaseFilters
        : itemsByBaseFilters.filter((item) => item.status_certeza === selectedStatus);

    return [...list].sort((a, b) => {
      if (sortBy === "oficiais_primeiro") {
        const diff = STATUS_WEIGHT[a.status_certeza] - STATUS_WEIGHT[b.status_certeza];
        if (diff !== 0) return diff;
      } else if (sortBy === "tier") {
        const tierA = a.fonte.tier ?? 9;
        const tierB = b.fonte.tier ?? 9;
        if (tierA !== tierB) return tierA - tierB;
      }
      const dateA = a.publicado_em ? new Date(a.publicado_em).getTime() : 0;
      const dateB = b.publicado_em ? new Date(b.publicado_em).getTime() : 0;
      return dateB - dateA;
    });
  }, [itemsByBaseFilters, selectedStatus, sortBy]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const remaining = Math.max(0, filteredItems.length - visibleCount);
  const latestPublished = items[0]?.publicado_em ?? null;

  const hasActiveFilters =
    selectedStatus !== "todos" ||
    selectedTier !== null ||
    selectedTema !== null ||
    searchQuery.trim().length > 0;

  function clearAllFilters() {
    setSelectedStatus("todos");
    setSelectedTier(null);
    setSelectedTema(null);
    setSearchQuery("");
  }

  function toggleTema(tema: string) {
    setSelectedTema((prev) =>
      prev?.toLowerCase() === tema.toLowerCase() ? null : tema
    );
  }

  return (
    <div className="min-h-screen pb-16">
      {/* Topbar fixa */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#f7f6f2]/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0b0d12]/85">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-900 text-emerald-400 shadow-sm dark:bg-emerald-500/15 dark:ring-1 dark:ring-emerald-500/30">
              <Radar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-extrabold tracking-tight text-stone-900 dark:text-white sm:text-[17px]">
                Radar da Reforma Tributária
              </h1>
              <p className="hidden text-[11px] text-stone-500 dark:text-slate-400 sm:block">
                Monitoramento inteligente de CBS, IBS, Split Payment e LC 214
                {latestPublished ? ` · Última notícia ${formatRelativeDate(latestPublished)}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Atualizar notícias"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Atualizar</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label={isDark ? "Mudar para modo claro" : "Mudar para modo escuro"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:space-y-6 sm:px-6 sm:pt-7">
        {/* KPIs clicáveis: 2x2 compacto no mobile, 4 colunas no desktop */}
        <section aria-label="Resumo por nível de certeza" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <KpiButton
            label="Todas as notícias"
            value={counts.total}
            active={selectedStatus === "todos"}
            accent="neutral"
            icon={<Sparkles className="h-4 w-4" />}
            onClick={() => setSelectedStatus("todos")}
          />
          <KpiButton
            label="Oficial"
            value={counts.oficial}
            active={selectedStatus === "oficial"}
            accent="emerald"
            icon={<ShieldCheck className="h-4 w-4" />}
            onClick={() =>
              setSelectedStatus((prev) => (prev === "oficial" ? "todos" : "oficial"))
            }
          />
          <KpiButton
            label="Análise técnica"
            value={counts.analise}
            active={selectedStatus === "analise"}
            accent="blue"
            icon={<Scale className="h-4 w-4" />}
            onClick={() =>
              setSelectedStatus((prev) => (prev === "analise" ? "todos" : "analise"))
            }
          />
          <KpiButton
            label="Especulação"
            value={counts.especulacao}
            active={selectedStatus === "especulacao"}
            accent="amber"
            icon={<AlertCircle className="h-4 w-4" />}
            onClick={() =>
              setSelectedStatus((prev) => (prev === "especulacao" ? "todos" : "especulacao"))
            }
          />
        </section>

        {/* Barra de busca + filtros rápidos */}
        <section className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800/90 dark:bg-[#131720] sm:p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Busca */}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar título, resumo, impacto ou tema..."
                aria-label="Buscar notícias"
                className="h-10 w-full rounded-xl border border-stone-200 bg-stone-50/70 pl-10 pr-9 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-900"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-stone-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-stone-400 dark:border-slate-700 dark:bg-slate-800 sm:inline-block">
                  /
                </kbd>
              )}
            </div>

            {/* Ordenação + modo de visualização */}
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <div className="relative flex flex-1 items-center sm:flex-none">
                <ArrowDownWideNarrow
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-stone-400"
                  aria-hidden="true"
                />
                <select
                  aria-label="Ordenar notícias"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-10 w-full appearance-none rounded-xl border border-stone-200 bg-stone-50/70 pl-8 pr-7 text-xs font-semibold text-stone-700 transition focus:border-emerald-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200 sm:w-auto"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="oficiais_primeiro">Oficiais primeiro</option>
                  <option value="tier">Maior confiabilidade (Tier)</option>
                </select>
              </div>

              <div
                className="inline-flex h-10 shrink-0 items-center rounded-xl border border-stone-200 bg-stone-50/70 p-1 dark:border-slate-700/80 dark:bg-slate-900/70"
                role="group"
                aria-label="Modo de visualização"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grade")}
                  aria-label="Visualização em grade"
                  aria-pressed={viewMode === "grade"}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                    viewMode === "grade"
                      ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-stone-500 hover:text-stone-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("lista")}
                  aria-label="Visualização em lista compacta"
                  aria-pressed={viewMode === "lista"}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                    viewMode === "lista"
                      ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-stone-500 hover:text-stone-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Faixa rolável horizontal (mobile friendly): Tiers + Top Temas */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Fonte:
            </span>
            {[
              { value: null, label: "Todos" },
              { value: 1, label: "Tier 1 · Oficial" },
              { value: 2, label: "Tier 2 · Técnico" },
              { value: 3, label: "Tier 3 · Imprensa" },
            ].map((tier) => {
              const active = selectedTier === tier.value;
              return (
                <button
                  key={String(tier.value)}
                  type="button"
                  onClick={() => setSelectedTier(tier.value)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-stone-900 bg-stone-900 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                      : "border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}

            {topTemas.length > 0 && (
              <>
                <span className="mx-1.5 h-4 w-px shrink-0 bg-stone-200 dark:bg-slate-800" />
                <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Temas:
                </span>
                {topTemas.map((tema) => {
                  const active = selectedTema?.toLowerCase() === tema.toLowerCase();
                  return (
                    <button
                      key={tema}
                      type="button"
                      onClick={() => toggleTema(tema)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-300"
                          : "border-stone-200/80 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      #{tema}
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {/* Barra de status dos filtros ativos */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 text-xs dark:border-slate-800/80">
              <span className="text-stone-500 dark:text-slate-400">
                Exibindo{" "}
                <strong className="font-semibold text-stone-800 dark:text-slate-200">
                  {filteredItems.length}
                </strong>{" "}
                {filteredItems.length === 1 ? "notícia" : "notícias"}
                {selectedTema ? ` com tema #${selectedTema}` : ""}
              </span>
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <X className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            </div>
          )}
        </section>

        {/* Alerta de erro */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Não foi possível carregar os dados do Supabase</p>
              <p className="mt-0.5 text-xs opacity-90">{error}</p>
            </div>
          </div>
        )}

        {/* Skeleton durante refresh quando lista está vazia */}
        {isRefreshing && items.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-2xl border border-stone-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131720]"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center dark:border-slate-800 dark:bg-[#131720]/60">
            <Search className="h-8 w-8 text-stone-400" />
            <h2 className="mt-3 text-base font-bold text-stone-800 dark:text-slate-100">
              Nenhuma notícia encontrada
            </h2>
            <p className="mt-1 max-w-sm text-sm text-stone-500 dark:text-slate-400">
              Ajuste o nível de certeza, o Tier ou limpe o termo pesquisado para ver mais resultados.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                Limpar todos os filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <section
              aria-label="Lista de notícias"
              className={
                viewMode === "grade"
                  ? "grid grid-cols-1 gap-4 md:grid-cols-2"
                  : "flex flex-col gap-2.5"
              }
            >
              {visibleItems.map((item) => (
                <NewsCard
                  key={item.id}
                  item={item}
                  viewMode={viewMode}
                  activeTema={selectedTema}
                  onSelect={setActiveItem}
                  onSelectTema={toggleTema}
                />
              ))}
            </section>

            {/* Paginação "Carregar mais" */}
            {remaining > 0 && (
              <div className="flex flex-col items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 shadow-xs transition hover:border-stone-400 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Carregar mais notícias ({remaining} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Drawer lateral (desktop) / Bottom sheet (mobile) */}
      <ItemDrawer
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onSelectTema={toggleTema}
      />
    </div>
  );
}

interface KpiButtonProps {
  label: string;
  value: number;
  active: boolean;
  accent: "neutral" | "emerald" | "blue" | "amber";
  icon: React.ReactNode;
  onClick: () => void;
}

const KPI_ACCENTS = {
  neutral: {
    ring: "border-stone-900 bg-stone-900 text-white dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900",
    idleIcon: "text-stone-500 dark:text-slate-400",
  },
  emerald: {
    ring: "border-emerald-600 bg-emerald-50/90 text-emerald-950 ring-1 ring-emerald-500/30 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100",
    idleIcon: "text-emerald-600 dark:text-emerald-400",
  },
  blue: {
    ring: "border-blue-600 bg-blue-50/90 text-blue-950 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100",
    idleIcon: "text-blue-600 dark:text-blue-400",
  },
  amber: {
    ring: "border-amber-500 bg-amber-50/90 text-amber-950 ring-1 ring-amber-500/30 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100",
    idleIcon: "text-amber-600 dark:text-amber-400",
  },
};

function KpiButton({ label, value, active, accent, icon, onClick }: KpiButtonProps) {
  const styles = KPI_ACCENTS[accent];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
        active
          ? styles.ring
          : "border-stone-200/90 bg-white text-stone-900 hover:border-stone-300 hover:shadow-xs dark:border-slate-800/90 dark:bg-[#131720] dark:text-slate-100 dark:hover:border-slate-700"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            active
              ? accent === "neutral"
                ? "text-stone-300 dark:text-slate-600"
                : "opacity-85"
              : "text-stone-500 dark:text-slate-400"
          }`}
        >
          {label}
        </span>
        <span className={active ? "opacity-90" : styles.idleIcon}>{icon}</span>
      </div>
      <div className="mt-2 font-mono text-2xl font-bold tracking-tight sm:text-3xl">{value}</div>
    </button>
  );
}
