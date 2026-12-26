"""Painel Streamlit do Radar da Reforma Tributária."""

from __future__ import annotations

import os
from typing import Any

import pandas as pd
import streamlit as st
from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

st.set_page_config(
    page_title="Radar da Reforma Tributária",
    page_icon=":material/radar:",
    layout="wide",
)

STATUS_CONFIG: dict[str, dict[str, str]] = {
    "oficial": {
        "badge": "OFICIAL",
        "filtro": "Oficial",
        "color": "green",
        "icon": ":material/verified:",
    },
    "analise": {
        "badge": "ANÁLISE TÉCNICA",
        "filtro": "Análise técnica",
        "color": "blue",
        "icon": ":material/analytics:",
    },
    "especulacao": {
        "badge": "ESPECULAÇÃO",
        "filtro": "Especulação",
        "color": "orange",
        "icon": ":material/help:",
    },
}

STATUS_ORDEM = ["oficial", "analise", "especulacao"]


def obter_credenciais_supabase() -> tuple[str | None, str | None]:
    """Lê credenciais do .env ou de st.secrets (Streamlit Cloud)."""
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_KEY")

    if not url or not key:
        try:
            url = url or st.secrets.get("SUPABASE_URL")
            key = key or st.secrets.get("SUPABASE_KEY")
        except Exception:
            pass

    return url, key


@st.cache_resource
def obter_cliente_supabase(url: str, key: str) -> Client:
    """Mantém o cliente do Supabase em cache entre reruns."""
    return create_client(url, key)


@st.cache_data(ttl=300)
def carregar_itens(url: str, key: str) -> list[dict[str, Any]]:
    """Carrega até 200 itens mais recentes com join em fontes(nome, tier)."""
    client = obter_cliente_supabase(url, key)
    resposta = (
        client.table("itens")
        .select(
            "id, url, titulo, resumo_ia, status_certeza, temas, "
            "impacto_pratico, publicado_em, coletado_em, fontes(nome, tier)"
        )
        .order("publicado_em", desc=True)
        .limit(200)
        .execute()
    )
    return resposta.data or []


def formatar_data(valor: Any) -> str:
    """Formata timestamp ISO para exibição em horário de Brasília."""
    if not valor:
        return "Data não informada"
    ts = pd.to_datetime(valor, utc=True, errors="coerce")
    if pd.isna(ts):
        return "Data não informada"
    try:
        ts_br = ts.tz_convert("America/Sao_Paulo")
        return ts_br.strftime("%d/%m/%Y %H:%M")
    except Exception:
        return ts.strftime("%d/%m/%Y %H:%M UTC")


def montar_dataframe(itens: list[dict[str, Any]]) -> pd.DataFrame:
    """Normaliza os registros retornados pelo Supabase para filtragem rápida."""
    registros: list[dict[str, Any]] = []
    for item in itens:
        fonte = item.get("fontes") or {}
        if isinstance(fonte, list):
            fonte = fonte[0] if fonte else {}
        registros.append(
            {
                "id": item.get("id"),
                "url": item.get("url") or "",
                "titulo": item.get("titulo") or "(Sem título)",
                "resumo_ia": item.get("resumo_ia") or "",
                "status_certeza": item.get("status_certeza") or "analise",
                "temas": item.get("temas") or [],
                "impacto_pratico": item.get("impacto_pratico") or "",
                "publicado_em": item.get("publicado_em"),
                "fonte_nome": fonte.get("nome") or "Fonte não identificada",
                "fonte_tier": fonte.get("tier"),
            }
        )
    return pd.DataFrame(registros)


# --- Barra lateral (filtros globais) ---
with st.sidebar:
    st.header("Filtros", icon=":material/filter_list:")

    status_selecionados = st.pills(
        "Nível de certeza",
        options=STATUS_ORDEM,
        default=STATUS_ORDEM,
        selection_mode="multi",
        format_func=lambda s: STATUS_CONFIG[s]["filtro"],
    )

    busca_texto = st.text_input(
        "Buscar por texto",
        type="search",
        live="300ms",
        placeholder="Título ou resumo (ex.: CBS, Split Payment)...",
    )

    st.space("small")

    if st.button("Atualizar dados", icon=":material/refresh:", width="stretch"):
        carregar_itens.clear()
        st.rerun()

    st.divider()
    st.caption(
        "Tiers de fonte: **Tier 1** órgão oficial · "
        "**Tier 2** portal técnico · **Tier 3** agregador/imprensa."
    )


# --- Cabeçalho principal ---
st.title("Radar da Reforma Tributária", icon=":material/radar:")
st.caption(
    "Acompanhamento estruturado de normas, análises técnicas e sinalizações "
    "sobre CBS, IBS, Imposto Seletivo, Split Payment e LC 214."
)

supabase_url, supabase_key = obter_credenciais_supabase()

if not supabase_url or not supabase_key:
    st.error(
        "Defina `SUPABASE_URL` e `SUPABASE_KEY` no arquivo `.env` (ou em "
        "`st.secrets`) para conectar o painel ao banco de dados.",
        title="Credenciais do Supabase não configuradas",
        icon=":material/error:",
    )
    st.stop()

try:
    itens_brutos = carregar_itens(supabase_url, supabase_key)
except Exception as exc:
    st.error(
        f"Não foi possível consultar a tabela `itens` no Supabase: {exc}",
        title="Erro ao carregar notícias",
        icon=":material/error:",
    )
    st.stop()

if not itens_brutos:
    st.info(
        "Nenhum item coletado ainda. Execute `python coletor.py` após criar "
        "as tabelas com `schema.sql` no Supabase.",
        title="Base vazia",
        icon=":material/info:",
    )
    st.stop()

df = montar_dataframe(itens_brutos)

# Aplica filtros de status_certeza e busca textual (título ou resumo)
mascara = df["status_certeza"].isin(status_selecionados)
termo = (busca_texto or "").strip()
if termo:
    termo_lower = termo.lower()
    mascara_texto = (
        df["titulo"].str.lower().str.contains(termo_lower, regex=False, na=False)
        | df["resumo_ia"].str.lower().str.contains(termo_lower, regex=False, na=False)
    )
    mascara = mascara & mascara_texto

df_filtrado = df[mascara]

# --- Métricas ---
col_total, col_oficial, col_analise, col_especulacao = st.columns(4)
col_total.metric("Itens exibidos", len(df_filtrado), border=True)
col_oficial.metric(
    "Oficial",
    int((df_filtrado["status_certeza"] == "oficial").sum()),
    border=True,
)
col_analise.metric(
    "Análise técnica",
    int((df_filtrado["status_certeza"] == "analise").sum()),
    border=True,
)
col_especulacao.metric(
    "Especulação",
    int((df_filtrado["status_certeza"] == "especulacao").sum()),
    border=True,
)

st.space("small")

if df_filtrado.empty:
    st.info(
        "Nenhum item corresponde aos filtros atuais. Ajuste o nível de certeza "
        "ou limpe o campo de busca na barra lateral.",
        title="Sem resultados",
        icon=":material/search_off:",
    )
    st.stop()

# --- Cards de notícias ---
for row in df_filtrado.itertuples(index=False):
    cfg = STATUS_CONFIG.get(row.status_certeza, STATUS_CONFIG["analise"])
    tier_texto = f"Tier {row.fonte_tier}" if row.fonte_tier is not None else "Tier N/D"
    data_formatada = formatar_data(row.publicado_em)

    with st.container(border=True):
        with st.container(horizontal=True, vertical_alignment="center"):
            st.badge(cfg["badge"], icon=cfg["icon"], color=cfg["color"])
            st.caption(f"{row.fonte_nome} · {tier_texto} · {data_formatada}")

        st.subheader(row.titulo)

        if row.resumo_ia:
            st.markdown(row.resumo_ia)

        if row.impacto_pratico:
            st.markdown(f"**Impacto prático:** {row.impacto_pratico}")

        with st.container(
            horizontal=True,
            vertical_alignment="center",
            horizontal_alignment="distribute",
        ):
            with st.container(horizontal=True, vertical_alignment="center"):
                for tag in row.temas or []:
                    st.badge(str(tag), color="gray")

            if row.url:
                st.link_button(
                    "Abrir fonte original",
                    row.url,
                    icon=":material/open_in_new:",
                    width="content",
                )
