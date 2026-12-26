"""Coletor e classificador de notícias do Radar da Reforma Tributária."""

from __future__ import annotations

import argparse
import calendar
import html
import os
import re
import sys
import time
from datetime import datetime, timezone
from typing import Literal

import feedparser
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from supabase import Client, create_client

MAX_ITENS_POR_FEED = 20
MODELO_GEMINI = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
INTERVALO_ENTRE_CHAMADAS_IA = 4.2  # Mantém abaixo do limite de 15 RPM do Free Tier
MAX_TENTATIVAS_IA = 3

PALAVRAS_CHAVE: tuple[str, ...] = (
    "reforma tributária",
    "reforma tributaria",
    "cbs",
    "ibs",
    "split payment",
    "imposto seletivo",
    "comitê gestor",
    "comite gestor",
    "nota técnica",
    "nota tecnica",
    "ato conjunto",
    "nfs-e",
    "nf-e",
    "lc 214",
    "alíquota",
    "aliquota",
    "cashback tributário",
    "apuração assistida",
)


class ClassificacaoNoticia(BaseModel):
    resumo_ia: str = Field(
        description="Resumo objetivo e técnico da notícia em português (2 a 4 frases)."
    )
    status_certeza: Literal["oficial", "analise", "especulacao"] = Field(
        description=(
            "Nível de certeza da informação: 'oficial' para normas/publicações formais, "
            "'analise' para análises técnicas fundamentadas, ou 'especulacao' para "
            "projeções, estudos, rumores ou projetos ainda não publicados."
        )
    )
    temas: list[str] = Field(
        description="Lista de até 3 tags curtas representando os temas principais (ex.: CBS, IBS, Split Payment).",
        max_length=3,
    )
    impacto_pratico: str = Field(
        description="Impacto prático objetivo para empresas, contadores ou sistemas fiscais em português."
    )


def limpar_html(texto: str | None) -> str:
    """Remove tags HTML e normaliza espaços em branco."""
    if not texto:
        return ""
    sem_tags = re.sub(r"<[^>]+>", " ", texto)
    decodificado = html.unescape(sem_tags)
    return re.sub(r"\s+", " ", decodificado).strip()


def passa_filtro_deterministico(titulo: str, resumo: str) -> bool:
    """Verifica se título + resumo contêm alguma palavra-chave obrigatória."""
    texto = f"{titulo} {resumo}".lower()
    return any(chave in texto for chave in PALAVRAS_CHAVE)


def extrair_publicado_em(entry: feedparser.FeedParserDict) -> str:
    """Converte a data de publicação do item RSS para ISO 8601 UTC."""
    tempo_estruturado = entry.get("published_parsed") or entry.get("updated_parsed")
    if tempo_estruturado:
        try:
            timestamp = calendar.timegm(tempo_estruturado)
            return datetime.fromtimestamp(timestamp, tz=timezone.utc).isoformat()
        except (TypeError, ValueError, OverflowError):
            pass
    return datetime.now(timezone.utc).isoformat()


def url_ja_existe(supabase: Client, url: str) -> bool:
    """Consulta na tabela itens se a URL já foi coletada."""
    resposta = (
        supabase.table("itens")
        .select("id")
        .eq("url", url)
        .limit(1)
        .execute()
    )
    return bool(resposta.data)


def montar_prompt(
    nome_fonte: str,
    tier: int,
    titulo: str,
    resumo_bruto: str,
    url: str,
) -> str:
    """Constrói o prompt rigoroso de classificação para o Gemini."""
    return f"""Você é um analista tributário sênior especialista na Reforma Tributária brasileira (EC 132/2023, LC 214/2025, CBS, IBS, Imposto Seletivo, Split Payment e obrigações acessórias).

Analise a notícia abaixo e retorne estritamente um JSON seguindo o schema fornecido.

DADOS DA NOTÍCIA:
- Fonte: {nome_fonte}
- Tier da Fonte: {tier} (Tier 1 = órgão oficial; Tier 2 = portal técnico/contábil; Tier 3 = agregador/imprensa geral)
- Título: {titulo}
- Resumo/Trecho: {resumo_bruto or "(sem resumo no feed)"}
- URL: {url}

REGRAS RIGOROSAS DE CLASSIFICAÇÃO (`status_certeza`):
1. `oficial`: SOMENTE quando se tratar de norma, comunicado ou publicação formal já efetivada (ex.: Diário Oficial da União/DOU, Nota Técnica publicada, Ato Conjunto, Instrução Normativa, Lei Complementar, Decreto, Portaria).
   - REGRA CRÍTICA: NUNCA classifique como `oficial` se a fonte for Tier 3 sem que o texto cite explicitamente uma publicação formal concreta (DOU, Nota Técnica, Ato Conjunto, Lei Complementar).
2. `especulacao`: OBRIGATÓRIO classificar como `especulacao` se o texto contiver termos ou tom de incerteza, proposta ou rumor como "pode", "estuda", "segundo fontes", "cogita", "projeto", "em discussão", "deve propor" ou cenários hipotéticos sem ato formal publicado.
3. `analise`: Análises técnicas, interpretações jurídicas/contábeis, orientações práticas ou reportagens explicativas sobre regras já definidas ou em tramitação conhecida que não sejam ato oficial direto nem mera especulação.

INSTRUÇÕES PARA OS DEMAIS CAMPOS:
- `resumo_ia`: Resumo claro, neutro e factual em português (2 a 4 frases), sem inventar dados fora do texto.
- `temas`: Lista com no máximo 3 tags curtas e padronizadas em português (ex.: ["CBS", "IBS", "Split Payment"]).
- `impacto_pratico`: Descreva em 1 a 3 frases o que muda na prática para empresas, áreas fiscais, contadores ou sistemas ERP/emissores. Se for especulação, deixe claro que ainda não há obrigação imediata.
"""


def classificar_com_ia(
    client_genai: genai.Client,
    nome_fonte: str,
    tier: int,
    titulo: str,
    resumo_bruto: str,
    url: str,
) -> ClassificacaoNoticia:
    """Chama o Gemini com saída estruturada via Pydantic e retry para 429/503."""
    prompt = montar_prompt(nome_fonte, tier, titulo, resumo_bruto, url)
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
                    response_schema=ClassificacaoNoticia,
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
            espera = (
                15 * tentativa
                if "429" in mensagem or "RESOURCE_EXHAUSTED" in mensagem
                else 5 * tentativa
            )
            print(
                f"  [RETRY IA {tentativa}/{MAX_TENTATIVAS_IA}] Aguardando {espera}s ({exc.__class__.__name__})..."
            )
            time.sleep(espera)

    if response is None:
        raise RuntimeError("Resposta vazia do modelo Gemini.")

    if response.parsed is not None and isinstance(response.parsed, ClassificacaoNoticia):
        resultado = response.parsed
    else:
        resultado = ClassificacaoNoticia.model_validate_json(response.text)

    resultado.temas = [tag.strip() for tag in resultado.temas if tag and tag.strip()][:3]
    return resultado


def obter_clientes() -> tuple[Client, genai.Client]:
    """Carrega .env e inicializa clientes do Supabase e Google GenAI."""
    load_dotenv()

    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_KEY")
    gemini_api_key = os.getenv("GEMINI_API_KEY")

    faltando = [
        nome
        for nome, valor in (
            ("SUPABASE_URL", supabase_url),
            ("SUPABASE_KEY", supabase_key),
            ("GEMINI_API_KEY", gemini_api_key),
        )
        if not valor
    ]
    if faltando:
        raise RuntimeError(
            f"Variáveis de ambiente ausentes: {', '.join(faltando)}. "
            "Configure o arquivo .env (ou secrets no GitHub Actions)."
        )

    supabase = create_client(supabase_url, supabase_key)
    client_genai = genai.Client(api_key=gemini_api_key)
    return supabase, client_genai


def iniciar_execucao(supabase: Client, origem: str) -> int | None:
    """Registra o início de uma execução na tabela execucoes_coleta."""
    try:
        resp = (
            supabase.table("execucoes_coleta")
            .insert({"origem": origem, "status": "em_andamento"})
            .execute()
        )
        if resp.data:
            return int(resp.data[0]["id"])
    except Exception as exc:
        print(f"[AVISO] Não foi possível registrar início em execucoes_coleta: {exc}")
    return None


def finalizar_execucao(
    supabase: Client,
    execucao_id: int | None,
    *,
    status: str,
    fontes_total: int,
    fontes_ok: int,
    fontes_erro: list[str],
    itens_salvos: int,
    itens_duplicados: int,
    itens_barrados: int,
    mensagem: str,
) -> None:
    """Atualiza o registro da execução com o resultado final."""
    if execucao_id is None:
        return
    try:
        (
            supabase.table("execucoes_coleta")
            .update(
                {
                    "status": status,
                    "finalizado_em": datetime.now(timezone.utc).isoformat(),
                    "fontes_total": fontes_total,
                    "fontes_ok": fontes_ok,
                    "fontes_erro": fontes_erro,
                    "itens_salvos": itens_salvos,
                    "itens_duplicados": itens_duplicados,
                    "itens_barrados": itens_barrados,
                    "mensagem": mensagem,
                }
            )
            .eq("id", execucao_id)
            .execute()
        )
    except Exception as exc:
        print(f"[AVISO] Não foi possível atualizar execucoes_coleta #{execucao_id}: {exc}")


def resolver_origem(origem_cli: str | None) -> str:
    """Resolve origem válida para registro em execucoes_coleta."""
    candidata = (
        origem_cli
        or os.getenv("COLETA_ORIGEM")
        or ("automatica" if os.getenv("GITHUB_ACTIONS") == "true" else "manual_cli")
    )
    if candidata not in ("automatica", "manual_app", "manual_cli"):
        return "automatica"
    return candidata


def executar_coleta(origem: str = "manual_cli") -> dict[str, int | None]:
    """Executa o fluxo completo de coleta, filtragem, classificação e persistência."""
    supabase, client_genai = obter_clientes()
    execucao_id = iniciar_execucao(supabase, origem)

    fontes_total = 0
    fontes_ok = 0
    fontes_erro: list[str] = []
    total_salvos = 0
    total_duplicados = 0
    total_barrados = 0
    total_erros_itens = 0

    try:
        resposta_fontes = (
            supabase.table("fontes")
            .select("id, nome, dominio, url_feed, tier")
            .eq("ativo", True)
            .execute()
        )
        fontes = resposta_fontes.data or []
        fontes_total = len(fontes)

        if not fontes:
            msg = "Nenhuma fonte ativa encontrada na tabela 'fontes'."
            print(msg)
            finalizar_execucao(
                supabase,
                execucao_id,
                status="concluida",
                fontes_total=0,
                fontes_ok=0,
                fontes_erro=[],
                itens_salvos=0,
                itens_duplicados=0,
                itens_barrados=0,
                mensagem=msg,
            )
            return {"execucao_id": execucao_id, "itens_salvos": 0}

        urls_vistas_na_execucao: set[str] = set()

        for fonte in fontes:
            fonte_id = fonte["id"]
            nome_fonte = fonte["nome"]
            url_feed = fonte["url_feed"]
            tier = int(fonte["tier"])

            print(f"\n[Fonte] {nome_fonte} (Tier {tier}) -> {url_feed}")

            try:
                feed = feedparser.parse(url_feed)
                status_http = getattr(feed, "status", 200)
                entradas_brutas = feed.entries or []
                if (status_http and int(status_http) >= 400) or (
                    getattr(feed, "bozo", False) and not entradas_brutas
                ):
                    raise RuntimeError(
                        f"HTTP {status_http} / feed inválido ({getattr(feed, 'bozo_exception', 'sem itens')})"
                    )
                fontes_ok += 1
            except Exception as exc:
                print(f"  [ERRO] Falha ao ler feed '{nome_fonte}': {exc}")
                fontes_erro.append(nome_fonte)
                continue

            entradas = entradas_brutas[:MAX_ITENS_POR_FEED]
            print(f"  Itens encontrados (limite {MAX_ITENS_POR_FEED}): {len(entradas)}")

            for entry in entradas:
                url = (entry.get("link") or "").strip()
                titulo = limpar_html(entry.get("title"))
                resumo_bruto = limpar_html(
                    entry.get("summary") or entry.get("description") or ""
                )

                if not url or not titulo:
                    continue

                # Trava 1: Deduplicação (execução atual + tabela itens)
                if url in urls_vistas_na_execucao or url_ja_existe(supabase, url):
                    total_duplicados += 1
                    continue

                urls_vistas_na_execucao.add(url)

                # Trava 2: Filtro determinístico por palavras-chave
                if not passa_filtro_deterministico(titulo, resumo_bruto):
                    total_barrados += 1
                    continue

                # Classificação com Gemini (respeitando limite de RPM)
                try:
                    classificacao = classificar_com_ia(
                        client_genai=client_genai,
                        nome_fonte=nome_fonte,
                        tier=tier,
                        titulo=titulo,
                        resumo_bruto=resumo_bruto,
                        url=url,
                    )
                    time.sleep(INTERVALO_ENTRE_CHAMADAS_IA)
                except Exception as exc:
                    print(f"  [ERRO IA] '{titulo[:60]}': {exc}")
                    total_erros_itens += 1
                    continue

                registro = {
                    "fonte_id": fonte_id,
                    "url": url,
                    "titulo": titulo,
                    "resumo_ia": classificacao.resumo_ia,
                    "status_certeza": classificacao.status_certeza,
                    "temas": classificacao.temas,
                    "impacto_pratico": classificacao.impacto_pratico,
                    "publicado_em": extrair_publicado_em(entry),
                }

                try:
                    supabase.table("itens").insert(registro).execute()
                    total_salvos += 1
                    print(
                        f"  [SALVO] [{classificacao.status_certeza.upper()}] {titulo[:80]}"
                    )
                except Exception as exc:
                    print(f"  [ERRO SUPABASE] '{titulo[:60]}': {exc}")
                    total_erros_itens += 1

        status_final = (
            "parcial" if (fontes_erro or total_erros_itens) else "concluida"
        )
        mensagem_final = (
            f"{fontes_ok}/{fontes_total} fontes OK · "
            f"+{total_salvos} novos · {total_duplicados} duplicados"
        )
        if fontes_erro:
            mensagem_final += f" · falha em: {', '.join(fontes_erro)}"

        finalizar_execucao(
            supabase,
            execucao_id,
            status=status_final,
            fontes_total=fontes_total,
            fontes_ok=fontes_ok,
            fontes_erro=fontes_erro,
            itens_salvos=total_salvos,
            itens_duplicados=total_duplicados,
            itens_barrados=total_barrados,
            mensagem=mensagem_final,
        )

        print("\n" + "=" * 50)
        print("RESUMO DA COLETA - RADAR DA REFORMA TRIBUTÁRIA")
        print("=" * 50)
        print(f"Execução ID:          {execucao_id}")
        print(f"Fontes OK:            {fontes_ok}/{fontes_total}")
        print(f"Total salvo:          {total_salvos}")
        print(f"Duplicados ignorados: {total_duplicados}")
        print(f"Barrados no filtro:   {total_barrados}")
        if total_erros_itens or fontes_erro:
            print(f"Erros (itens/fontes): {total_erros_itens} / {len(fontes_erro)}")
        print("=" * 50)
        return {"execucao_id": execucao_id, "itens_salvos": total_salvos}

    except Exception as exc:
        finalizar_execucao(
            supabase,
            execucao_id,
            status="erro",
            fontes_total=fontes_total,
            fontes_ok=fontes_ok,
            fontes_erro=fontes_erro,
            itens_salvos=total_salvos,
            itens_duplicados=total_duplicados,
            itens_barrados=total_barrados,
            mensagem=f"Erro fatal: {exc}",
        )
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Coletor do Radar da Reforma Tributária")
    parser.add_argument(
        "--origem",
        choices=("automatica", "manual_app", "manual_cli"),
        default=None,
        help="Origem da execução registrada em execucoes_coleta.",
    )
    args = parser.parse_args()

    try:
        executar_coleta(origem=resolver_origem(args.origem))
    except Exception as erro_fatal:
        print(f"[ERRO FATAL] {erro_fatal}", file=sys.stderr)
        sys.exit(1)
