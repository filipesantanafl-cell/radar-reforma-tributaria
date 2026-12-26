import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RadarItem, StatusCerteza } from "@/types/radar";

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
