import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fetchUltimaExecucao } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOLDOWN_MS = 3 * 60_000; // 3 minutos entre disparos manuais
const STALE_RUNNING_MS = 8 * 60_000; // considera travada se passar de 8 min em_andamento

export async function GET() {
  try {
    const execucao = await fetchUltimaExecucao();
    return NextResponse.json({ execucao });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao consultar execuções." },
      { status: 500 }
    );
  }
}

function trySpawnLocalPipeline(): boolean {
  const rootDir = path.resolve(process.cwd(), "..");
  const coletorPath = path.join(rootDir, "coletor.py");
  const sintetizadorPath = path.join(rootDir, "sintetizador.py");

  if (!fs.existsSync(coletorPath) || !fs.existsSync(sintetizadorPath)) {
    return false;
  }

  const winPython = path.join(rootDir, ".venv", "Scripts", "python.exe");
  const unixPython = path.join(rootDir, ".venv", "bin", "python");
  const pythonBin = fs.existsSync(winPython)
    ? winPython
    : fs.existsSync(unixPython)
      ? unixPython
      : "python";

  const runnerScript =
    "import subprocess, sys; " +
    "r = subprocess.run([sys.executable, sys.argv[1], '--origem', 'manual_app']); " +
    "sys.exit(r.returncode) if r.returncode != 0 else None; " +
    "subprocess.run([sys.executable, sys.argv[2]], check=False)";

  const child = spawn(pythonBin, ["-c", runnerScript, coletorPath, sintetizadorPath], {
    cwd: rootDir,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
  return true;
}

export async function POST() {
  try {
    const ultima = await fetchUltimaExecucao();

    if (ultima) {
      const startedMs = new Date(ultima.iniciado_em).getTime();
      const finishedMs = ultima.finalizado_em
        ? new Date(ultima.finalizado_em).getTime()
        : startedMs;
      const now = Date.now();

      if (ultima.status === "em_andamento" && now - startedMs < STALE_RUNNING_MS) {
        return NextResponse.json(
          {
            ok: true,
            status: "em_andamento",
            message: "Já existe uma verificação de fontes em andamento.",
            execucao: ultima,
          },
          { status: 202 }
        );
      }

      const elapsed = now - finishedMs;
      if (elapsed < COOLDOWN_MS) {
        const waitSec = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
        return NextResponse.json(
          {
            error: `Fontes verificadas recentemente. Aguarde ${waitSec}s para disparar novamente.`,
            cooldownSeconds: waitSec,
            execucao: ultima,
          },
          { status: 429 }
        );
      }
    }

    // Modo 1 (produção/Vercel): dispara GitHub Actions via workflow_dispatch
    const githubToken = process.env.GITHUB_TOKEN;
    const githubRepo =
      process.env.GITHUB_REPO ?? "filipesantanafl-cell/radar-reforma-tributaria";

    if (githubToken) {
      const ghResp = await fetch(
        `https://api.github.com/repos/${githubRepo}/actions/workflows/radar.yml/dispatches`,
        {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${githubToken}`,
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ref: "main",
            inputs: { origem: "manual_app", forcar_sintese: "false" },
          }),
        }
      );

      if (!ghResp.ok) {
        const details = await ghResp.text();
        return NextResponse.json(
          { error: `Falha ao acionar GitHub Actions (${ghResp.status}): ${details}` },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          mode: "github_actions",
          message:
            "Coleta disparada no GitHub Actions. A tela atualizará automaticamente assim que concluir.",
        },
        { status: 202 }
      );
    }

    // Modo 2 (execução local): roda coletor.py + sintetizador.py no .venv local
    if (trySpawnLocalPipeline()) {
      return NextResponse.json(
        {
          ok: true,
          mode: "local",
          message:
            "Verificação iniciada localmente. A tela atualizará automaticamente ao concluir.",
        },
        { status: 202 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Configure GITHUB_TOKEN (com permissão Actions: Read & Write) nas variáveis de ambiente do servidor para disparar coletas na nuvem.",
      },
      { status: 501 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao iniciar coleta." },
      { status: 500 }
    );
  }
}
