import { fetchRadarSnapshot } from "@/lib/supabase";
import { RadarDashboard } from "@/components/RadarDashboard";
import type {
  ExecucaoColeta,
  MudancaRegulatoria,
  RadarItem,
  ResumoSemanal,
} from "@/types/radar";

export const revalidate = 60;

export default async function HomePage() {
  let initialItems: RadarItem[] = [];
  let initialMudancas: MudancaRegulatoria[] = [];
  let initialResumos: ResumoSemanal[] = [];
  let initialExecucao: ExecucaoColeta | null = null;
  let initialError: string | null = null;

  try {
    const snapshot = await fetchRadarSnapshot();
    initialItems = snapshot.items;
    initialMudancas = snapshot.mudancas;
    initialResumos = snapshot.resumos;
    initialExecucao = snapshot.ultimaExecucao;
  } catch (err) {
    initialError =
      err instanceof Error ? err.message : "Erro ao conectar ao Supabase.";
  }

  return (
    <RadarDashboard
      initialItems={initialItems}
      initialMudancas={initialMudancas}
      initialResumos={initialResumos}
      initialExecucao={initialExecucao}
      initialError={initialError}
    />
  );
}
