import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  DestaqueSemanal,
  ExecucaoColeta,
  MudancaRegulatoria,
  RadarItem,
  ResumoSemanal,
  StatusCerteza,
  StatusVigencia,
  TipoMudanca,
} from "@/types/radar";

let cachedClient: SupabaseClient | null = null;

function getSupabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "";
  return { url, key };
}

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const { url, key } = getSupabaseEnv();
  if (!url || !key) {
    throw new Error(
      "Credenciais públicas do Supabase não configuradas (NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }

  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedClient;
}

interface RawRow {
  id: number;
  url: string | null;
  titulo: string | null;
  resumo_ia: string | null;
  status_certeza: string | null;
  temas: string[] | null;
  impacto_pratico: string | null;
  publicado_em: string | null;
  coletado_em: string | null;
  fontes:
    | { nome?: string | null; tier?: number | null }
    | Array<{ nome?: string | null; tier?: number | null }>
    | null;
}

function normalizeStatus(status: string | null): StatusCerteza {
  if (status === "oficial" || status === "analise" || status === "especulacao") {
    return status;
  }
  return "analise";
}

function normalizeTier(tier: number | null | undefined): 1 | 2 | 3 | null {
  if (tier === 1 || tier === 2 || tier === 3) return tier;
  return null;
}

export async function fetchRadarItems(): Promise<RadarItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("itens")
    .select(
      "id, url, titulo, resumo_ia, status_certeza, temas, impacto_pratico, publicado_em, coletado_em, fontes(nome, tier)"
    )
    .order("publicado_em", { ascending: false })
    .limit(200);

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as unknown as RawRow[];
  return rows.map((row) => {
    const rawFonte = Array.isArray(row.fontes) ? row.fontes[0] : row.fontes;
    return {
      id: row.id,
      url: row.url ?? "",
      titulo: row.titulo ?? "(Sem título)",
      resumo_ia: row.resumo_ia ?? "",
      status_certeza: normalizeStatus(row.status_certeza),
      temas: Array.isArray(row.temas) ? row.temas.filter(Boolean) : [],
      impacto_pratico: row.impacto_pratico ?? "",
      publicado_em: row.publicado_em,
      coletado_em: row.coletado_em,
      fonte: {
        nome: rawFonte?.nome ?? "Fonte não identificada",
        tier: normalizeTier(rawFonte?.tier),
      },
    };
  });
}

export async function fetchMudancas(): Promise<MudancaRegulatoria[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("mudancas")
    .select(
      "id, chave_regra, titulo_regra, tipo_mudanca, status_vigencia, antes, agora, data_limite, quem_afeta, itens_fonte_ids, semana_referencia, criado_em, atualizado_em"
    )
    .order("atualizado_em", { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: Number(row.id),
    chave_regra: String(row.chave_regra),
    titulo_regra: String(row.titulo_regra),
    tipo_mudanca: row.tipo_mudanca as TipoMudanca,
    status_vigencia: row.status_vigencia as StatusVigencia,
    antes: row.antes ? String(row.antes) : null,
    agora: String(row.agora),
    data_limite: row.data_limite ? String(row.data_limite) : null,
    quem_afeta: Array.isArray(row.quem_afeta) ? row.quem_afeta.filter(Boolean) : [],
    itens_fonte_ids: Array.isArray(row.itens_fonte_ids)
      ? row.itens_fonte_ids.map((n: unknown) => Number(n)).filter((n: number) => !Number.isNaN(n))
      : [],
    semana_referencia: String(row.semana_referencia),
    criado_em: String(row.criado_em),
    atualizado_em: String(row.atualizado_em),
  }));
}

export async function fetchResumosSemanais(): Promise<ResumoSemanal[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("resumos_semanais")
    .select(
      "id, semana_inicio, semana_fim, titulo, sintese_executiva, destaques, total_itens_analisados, atualizado_em"
    )
    .order("semana_inicio", { ascending: false })
    .limit(12);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: Number(row.id),
    semana_inicio: String(row.semana_inicio),
    semana_fim: String(row.semana_fim),
    titulo: String(row.titulo),
    sintese_executiva: String(row.sintese_executiva),
    destaques: Array.isArray(row.destaques) ? (row.destaques as DestaqueSemanal[]) : [],
    total_itens_analisados: Number(row.total_itens_analisados ?? 0),
    atualizado_em: String(row.atualizado_em),
  }));
}

export async function fetchUltimaExecucao(): Promise<ExecucaoColeta | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("execucoes_coleta")
    .select(
      "id, origem, status, iniciado_em, finalizado_em, fontes_total, fontes_ok, fontes_erro, itens_salvos, itens_duplicados, itens_barrados, mudancas_atualizadas, mensagem"
    )
    .order("iniciado_em", { ascending: false })
    .limit(1);

  if (error) {
    throw new Error(error.message);
  }

  const row = data?.[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    origem: row.origem,
    status: row.status,
    iniciado_em: String(row.iniciado_em),
    finalizado_em: row.finalizado_em ? String(row.finalizado_em) : null,
    fontes_total: Number(row.fontes_total ?? 0),
    fontes_ok: Number(row.fontes_ok ?? 0),
    fontes_erro: Array.isArray(row.fontes_erro) ? row.fontes_erro : [],
    itens_salvos: Number(row.itens_salvos ?? 0),
    itens_duplicados: Number(row.itens_duplicados ?? 0),
    itens_barrados: Number(row.itens_barrados ?? 0),
    mudancas_atualizadas: Number(row.mudancas_atualizadas ?? 0),
    mensagem: row.mensagem ? String(row.mensagem) : null,
  };
}

export interface RadarSnapshot {
  items: RadarItem[];
  mudancas: MudancaRegulatoria[];
  resumos: ResumoSemanal[];
  ultimaExecucao: ExecucaoColeta | null;
}

export async function fetchRadarSnapshot(): Promise<RadarSnapshot> {
  const [items, mudancas, resumos, ultimaExecucao] = await Promise.all([
    fetchRadarItems(),
    fetchMudancas(),
    fetchResumosSemanais(),
    fetchUltimaExecucao(),
  ]);
  return { items, mudancas, resumos, ultimaExecucao };
}
