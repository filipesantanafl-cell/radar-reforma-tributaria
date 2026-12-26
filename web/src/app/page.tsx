import { fetchRadarItems } from "@/lib/supabase";
import { RadarDashboard } from "@/components/RadarDashboard";
import type { RadarItem } from "@/types/radar";

export const revalidate = 60;

export default async function HomePage() {
  let initialItems: RadarItem[] = [];
  let initialError: string | null = null;

  try {
    initialItems = await fetchRadarItems();
  } catch (err) {
    initialError =
      err instanceof Error ? err.message : "Erro ao conectar ao Supabase.";
  }

  return <RadarDashboard initialItems={initialItems} initialError={initialError} />;
}
