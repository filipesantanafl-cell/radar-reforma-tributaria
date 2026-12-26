"""Sintetizador de mudanças regulatórias (Antes -> Agora) e resumo semanal."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import unicodedata
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from supabase import Client, create_client

MODELO_GEMINI = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
MAX_TENTATIVAS_IA = 3
JANELA_DIAS = 14
BRT = timezone(timedelta(hours=-3))


class MudancaExtraida(BaseModel):
    chave_regra: str = Field(
        description=(
            "Identificador slug curto em kebab-case ASCII (ex.: 'inicio-cobranca-cbs-ibs-is', "
            "'ambiente-beta-cbs', 'resolucao-cgsn-199'). Reutilize a chave existente se for "
            "atualização da mesma regra."
        )
    )
    titulo_regra: str = Field(
        description="Nome curto e claro da regra, obrigação ou prazo (máximo 90 caracteres)."
    )
    tipo_mudanca: Literal[
        "prazo_alterado",
        "nova_regra",
        "regra_alterada",
        "suspensa_ou_caiu",
        "em_disputa",
    ] = Field(description="Categoria da mudança regulatória.")
    status_vigencia: Literal["confirmada", "alterada", "suspensa", "em_disputa"] = Field(
        description=(
            "'confirmada' se ato oficial/norma publicada; 'alterada' se prazo/regra mudou "
            "por decisão ou ato; 'suspensa' se liminar/derrubada; 'em_disputa' se ainda pendente "
            "no STF/Congresso ou proposta sem publicação formal."
        )
    )
    antes: str | None = Field(
        default=None,
        description=(
            "Como era antes (SOMENTE se estiver explícito nas notícias ou no histórico anterior; "
            "caso contrário, retorne null)."
        ),
    )
    agora: str = Field(
        description="Como ficou agora, em 1 a 2 frases objetivas e factuais em português."
    )
    data_limite: str | None = Field(
        default=None,
        description=(
            "Data-chave concreta no formato YYYY-MM-DD (ex.: '2027-03-01') somente se uma data "
            "específica constar explicitamente nas notícias; caso contrário, null."
        ),
    )
    quem_afeta: list[str] = Field(
        default_factory=list,
        description="Até 3 públicos/áreas afetadas (ex.: 'Empresas', 'Simples Nacional', 'ERPs / NF-e').",
        max_length=3,
    )
    itens_fonte_ids: list[int] = Field(
        description="Lista com os IDs numéricos exatos das notícias fornecidas que comprovam esta mudança."
    )


class DestaqueSemanal(BaseModel):
    categoria: Literal["mudou", "caiu", "prazo", "atencao"] = Field(
        description="'mudou' (regra/prazo alterado), 'caiu' (suspensa/derrubada), 'prazo' (data crítica), 'atencao' (em disputa/monitorar)."
    )
    texto: str = Field(description="Bullet executivo direto em 1 frase objetiva.")
    item_ids: list[int] = Field(
        default_factory=list,
        description="IDs exatos das notícias fornecidas que fundamentam este destaque.",
    )


class SinteseRegulatoria(BaseModel):
    titulo_semana: str = Field(
        description="Manchete executiva da semana em até 90 caracteres."
    )
    sintese_executiva: str = Field(
        description="Parágrafo conciso (2 a 4 frases) resumindo o que realmente mudou na Reforma Tributária nesta semana."
    )
    destaques: list[DestaqueSemanal] = Field(
        description="De 3 a 6 destaques objetivos agrupados por categoria."
    )
    mudancas: list[MudancaExtraida] = Field(
        description=(
            "Lista consolidada de mudanças, regras, prazos ou suspensões distintas. "
            "Agrupe notícias repetidas sobre o mesmo fato em uma única entrada."
        )
    )


def normalizar_slug(texto: str) -> str:
    """Converte string em slug ASCII kebab-case seguro."""
    sem_acento = (
        unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode("ascii")
    )
    slug = re.sub(r"[^a-z0-9]+", "-", sem_acento.lower()).strip("-")
    return slug[:80] or "regra-sem-chave"


def validar_data_iso(valor: str | None) -> str | None:
    """Valida data no formato YYYY-MM-DD."""
    if not valor:
        return None
    limpo = valor.strip()[:10]
    try:
        return date.fromisoformat(limpo).isoformat()
    except ValueError:
        return None


def obter_clientes() -> tuple[Client, genai.Client]:
    """Carrega .env e inicializa clientes do Supabase e Google GenAI."""
    load_dotenv()

    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_KEY")
    gemini_api_key = os.getenv("GEMINI_API_KEY")

    if not supabase_url or not supabase_key or not gemini_api_key:
        raise RuntimeError(
            "Variáveis SUPABASE_URL, SUPABASE_KEY e GEMINI_API_KEY são obrigatórias."
        )

    return create_client(supabase_url, supabase_key), genai.Client(api_key=gemini_api_key)


def calcular_semana_atual() -> tuple[date, date]:
    """Retorna (segunda-feira, domingo) da semana atual em horário de Brasília."""
    hoje_brt = datetime.now(BRT).date()
    semana_inicio = hoje_brt - timedelta(days=hoje_brt.weekday())
    semana_fim = semana_inicio + timedelta(days=6)
    return semana_inicio, semana_fim


def montar_prompt_sintese(
    semana_inicio: date,
    semana_fim: date,
    itens: list[dict],
    mudancas_existentes: list[dict],
) -> str:
    """Monta o prompt anti-alucinação para consolidar mudanças (Antes -> Agora) e resumo semanal."""
    itens_resumidos = []
    for item in itens:
        fonte = item.get("fontes") or {}
        if isinstance(fonte, list):
            fonte = fonte[0] if fonte else {}
        pub = (item.get("publicado_em") or "")[:10]
        periodo = (
            "ESTA_SEMANA"
            if pub and semana_inicio.isoformat() <= pub <= semana_fim.isoformat()
            else "SEMANA_ANTERIOR"
        )
        itens_resumidos.append(
            {
                "id": item["id"],
                "periodo": periodo,
                "publicado_em": pub,
                "fonte": fonte.get("nome") or "Desconhecida",
                "tier": fonte.get("tier"),
                "status_certeza": item.get("status_certeza"),
                "titulo": item.get("titulo"),
                "resumo_ia": item.get("resumo_ia"),
                "impacto_pratico": item.get("impacto_pratico"),
                "temas": item.get("temas") or [],
            }
        )

    mudancas_previas = [
        {
            "chave_regra": m["chave_regra"],
            "titulo_regra": m["titulo_regra"],
            "tipo_mudanca": m["tipo_mudanca"],
            "status_vigencia": m["status_vigencia"],
            "antes": m.get("antes"),
            "agora": m.get("agora"),
            "data_limite": m.get("data_limite"),
        }
        for m in mudancas_existentes
    ]

    return f"""Você é um diretor técnico tributário responsável pelo "Radar de Mudanças" da Reforma Tributária brasileira.

Seu objetivo NÃO é repetir cada notícia isoladamente, mas responder de forma executiva e confiável:
1. O que MUDOU na semana de {semana_inicio.isoformat()} a {semana_fim.isoformat()}?
2. Qual prazo foi alterado, adiado ou aberto?
3. Qual regra/obrigação CAIU, foi suspensa ou entrou em disputa judicial/política?
4. Como era ANTES vs. como ficou AGORA?

REGRAS ESTRITAS ANTI-ALUCINAÇÃO:
- Use EXCLUSIVAMENTE fatos presentes nas notícias fornecidas abaixo e no histórico de regras existentes.
- NUNCA invente datas, números de normas ou alíquotas fora das notícias fornecidas.
- Para o campo `antes`: quando `tipo_mudanca` for `prazo_alterado`, `regra_alterada` ou `suspensa_ou_caiu`, PREENCHA `antes` descrevendo de forma curta o prazo/regra anterior explicitado ou diretamente implicado pela notícia (ex.: "adia em dois meses para 1º de março de 2027" → `antes`: "Início da cobrança previsto para 1º de janeiro de 2027"; "suspende inclusão de IBS e CBS na base do ISS" → `antes`: "Inclusão de IBS e CBS na base de cálculo do ISS"). Retorne `antes: null` apenas para `nova_regra` sem cenário anterior.
- CONSOLIDE notícias repetidas sobre o mesmo evento em UMA ÚNICA mudança (ex.: várias matérias sobre o adiamento de CBS/IBS para 1º de março de 2027 viram uma única entrada reunindo todos os IDs relevantes em `itens_fonte_ids`).
- Se uma notícia atualiza uma regra que já existe em `MUDANCAS_EXISTENTES`, REUTILIZE exatamente o mesmo `chave_regra`.
- Preencha `data_limite` (YYYY-MM-DD) apenas quando houver data concreta relevante (ex.: início de cobrança, reabertura de ambiente de testes, vigência).
- Em `itens_fonte_ids` e `item_ids`, cite SOMENTE IDs numéricos que existam em `NOTICIAS_DISPONIVEIS`.
- Diferencie com rigor `status_vigencia`:
  - `confirmada`: norma/ato/comunicado oficial publicado (ex.: Resolução CGSN, comunicado oficial RFB/CGIBS).
  - `alterada`: mudança de prazo ou regra formalmente homologada/publicada.
  - `suspensa`: regra ou inclusão suspensa por liminar/decisão judicial ou revogação.
  - `em_disputa`: decisão ainda pendente de plenário/julgamento definitivo (ex.: pedido de destaque no STF), ação judicial em curso ou proposta/estudo sem publicação formal.
- Escreva tudo em português claro, direto e profissional.

MUDANCAS_EXISTENTES NO BANCO:
{json.dumps(mudancas_previas, ensure_ascii=False)}

NOTICIAS_DISPONIVEIS (últimos {JANELA_DIAS} dias):
{json.dumps(itens_resumidos, ensure_ascii=False)}
"""


def chamar_gemini_sintese(client_genai: genai.Client, prompt: str) -> SinteseRegulatoria:
    """Chama Gemini com saída estruturada e retry para erros transitórios."""
    modelo = os.getenv("GEMINI_MODEL", MODELO_GEMINI)
    response = None

    for tentativa in range(1, MAX_TENTATIVAS_IA + 1):
        try:
            response = client_genai.models.generate_content(
                model=modelo,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.1,
                    response_mime_type="application/json",
                    response_schema=SinteseRegulatoria,
                ),
            )
            break
        except Exception as exc:
            mensagem = str(exc)
            transitorio = any(
                codigo in mensagem
                for codigo in ("429", "503", "RESOURCE_EXHAUSTED", "UNAVAILABLE")
            )
            if not transitorio or tentativa == MAX_TENTATIVAS_IA:
                raise
            espera = 15 * tentativa if "429" in mensagem else 5 * tentativa
            print(f"[RETRY SÍNTESE {tentativa}/{MAX_TENTATIVAS_IA}] Aguardando {espera}s...")
            time.sleep(espera)

    if response is None:
        raise RuntimeError("Resposta vazia ao sintetizar mudanças.")

    if response.parsed is not None and isinstance(response.parsed, SinteseRegulatoria):
        return response.parsed
    return SinteseRegulatoria.model_validate_json(response.text)


def atualizar_contagem_ultima_execucao(
    supabase: Client,
    mudancas_atualizadas: int,
    execucao_id: int | None = None,
) -> None:
    """Registra quantas mudanças foram consolidadas na última execução da coleta."""
    try:
        alvo_id = execucao_id
        if alvo_id is None:
            resp = (
                supabase.table("execucoes_coleta")
                .select("id")
                .order("iniciado_em", desc=True)
                .limit(1)
                .execute()
            )
            if resp.data:
                alvo_id = int(resp.data[0]["id"])
        if alvo_id is not None:
            (
                supabase.table("execucoes_coleta")
                .update({"mudancas_atualizadas": mudancas_atualizadas})
                .eq("id", alvo_id)
                .execute()
            )
    except Exception as exc:
        print(f"[AVISO] Falha ao atualizar mudancas_atualizadas: {exc}")


def executar_sintese(forcar: bool = False, execucao_id: int | None = None) -> int:
    """Consolida mudanças regulatórias (Antes -> Agora) e resumo executivo da semana."""
    supabase, client_genai = obter_clientes()
    semana_inicio, semana_fim = calcular_semana_atual()
    corte_utc = (datetime.now(timezone.utc) - timedelta(days=JANELA_DIAS)).isoformat()

    resp_itens = (
        supabase.table("itens")
        .select(
            "id, titulo, resumo_ia, status_certeza, temas, impacto_pratico, "
            "publicado_em, fontes(nome, tier)"
        )
        .gte("publicado_em", corte_utc)
        .order("publicado_em", desc=True)
        .limit(80)
        .execute()
    )
    itens = resp_itens.data or []

    if not itens:
        print("Nenhuma notícia recente nos últimos 14 dias para sintetizar.")
        return 0

    resp_mudancas = (
        supabase.table("mudancas")
        .select(
            "id, chave_regra, titulo_regra, tipo_mudanca, status_vigencia, "
            "antes, agora, data_limite, semana_referencia"
        )
        .order("atualizado_em", desc=True)
        .limit(50)
        .execute()
    )
    mudancas_existentes = resp_mudancas.data or []

    # Evita chamada desnecessária à IA se nada mudou desde o último resumo desta semana
    if not forcar and mudancas_existentes:
        resp_resumo = (
            supabase.table("resumos_semanais")
            .select("total_itens_analisados")
            .eq("semana_inicio", semana_inicio.isoformat())
            .limit(1)
            .execute()
        )
        if resp_resumo.data and int(resp_resumo.data[0]["total_itens_analisados"]) == len(itens):
            print(
                f"Resumo da semana {semana_inicio.isoformat()} já atualizado "
                f"({len(itens)} itens analisados). Use --forcar para regerar."
            )
            return 0

    print(
        f"Sintetizando mudanças da semana {semana_inicio.isoformat()} a "
        f"{semana_fim.isoformat()} com base em {len(itens)} notícias..."
    )

    prompt = montar_prompt_sintese(semana_inicio, semana_fim, itens, mudancas_existentes)
    sintese = chamar_gemini_sintese(client_genai, prompt)

    ids_validos = {int(item["id"]) for item in itens}
    agora_iso = datetime.now(timezone.utc).isoformat()

    mudancas_salvas = 0
    chaves_vistas: set[str] = set()

    for mudanca in sintese.mudancas:
        fonte_ids = sorted({int(i) for i in mudanca.itens_fonte_ids if int(i) in ids_validos})
        if not fonte_ids:
            continue

        chave = normalizar_slug(mudanca.chave_regra or mudanca.titulo_regra)
        if chave in chaves_vistas:
            continue
        chaves_vistas.add(chave)

        registro_mudanca = {
            "chave_regra": chave,
            "titulo_regra": mudanca.titulo_regra.strip()[:140],
            "tipo_mudanca": mudanca.tipo_mudanca,
            "status_vigencia": mudanca.status_vigencia,
            "antes": mudanca.antes.strip() if mudanca.antes and mudanca.antes.strip() else None,
            "agora": mudanca.agora.strip(),
            "data_limite": validar_data_iso(mudanca.data_limite),
            "quem_afeta": [q.strip() for q in mudanca.quem_afeta if q and q.strip()][:3],
            "itens_fonte_ids": fonte_ids,
            "semana_referencia": semana_inicio.isoformat(),
            "atualizado_em": agora_iso,
        }

        supabase.table("mudancas").upsert(
            registro_mudanca, on_conflict="chave_regra"
        ).execute()
        mudancas_salvas += 1
        print(
            f"  [MUDANÇA] [{registro_mudanca['tipo_mudanca'].upper()}] "
            f"{registro_mudanca['titulo_regra']} ({len(fonte_ids)} fontes)"
        )

    destaques_limpos = []
    for destaque in sintese.destaques[:6]:
        d_ids = sorted({int(i) for i in destaque.item_ids if int(i) in ids_validos})
        destaques_limpos.append(
            {
                "categoria": destaque.categoria,
                "texto": destaque.texto.strip(),
                "item_ids": d_ids,
            }
        )

    registro_resumo = {
        "semana_inicio": semana_inicio.isoformat(),
        "semana_fim": semana_fim.isoformat(),
        "titulo": sintese.titulo_semana.strip()[:160],
        "sintese_executiva": sintese.sintese_executiva.strip(),
        "destaques": destaques_limpos,
        "total_itens_analisados": len(itens),
        "atualizado_em": agora_iso,
    }
    supabase.table("resumos_semanais").upsert(
        registro_resumo, on_conflict="semana_inicio"
    ).execute()

    atualizar_contagem_ultima_execucao(supabase, mudancas_salvas, execucao_id=execucao_id)

    print("\n" + "=" * 50)
    print("SÍNTESE REGULATÓRIA CONCLUÍDA")
    print("=" * 50)
    print(f"Semana:               {semana_inicio.isoformat()} a {semana_fim.isoformat()}")
    print(f"Notícias analisadas:  {len(itens)}")
    print(f"Mudanças consolidadas:{mudancas_salvas}")
    print(f"Destaques semanais:   {len(destaques_limpos)}")
    print("=" * 50)
    return mudancas_salvas


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Sintetizador de mudanças regulatórias do Radar da Reforma Tributária"
    )
    parser.add_argument(
        "--forcar",
        action="store_true",
        help="Força reprocessamento mesmo se o número de notícias não mudou.",
    )
    parser.add_argument(
        "--execucao-id",
        type=int,
        default=None,
        help="ID da execução em execucoes_coleta para registrar contagem de mudanças.",
    )
    args = parser.parse_args()

    try:
        executar_sintese(forcar=args.forcar, execucao_id=args.execucao_id)
    except Exception as erro_fatal:
        print(f"[ERRO FATAL SINTETIZADOR] {erro_fatal}", file=sys.stderr)
        sys.exit(1)
