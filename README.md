# Radar da Reforma Tributária

Monitoramento automatizado de notícias, normas e análises técnicas sobre a Reforma Tributária brasileira (EC 132/2023, LC 214/2025, CBS, IBS, Imposto Seletivo, Split Payment e obrigações acessórias).

## Arquitetura

- **Coletor (`coletor.py`)**: lê feeds RSS das fontes ativas no Supabase, aplica deduplicação por URL e filtro determinístico por palavras-chave, classifica cada notícia com Gemini (`gemini-3.5-flash-lite` com saída estruturada em JSON via Pydantic) nos níveis `oficial`, `analise` ou `especulacao`, e grava no PostgreSQL (Supabase).
- **Banco (`schema.sql`)**: tabelas `public.fontes` e `public.itens` com índices (`fonte_id`, `status_certeza`, `publicado_em DESC`, `GIN` em `temas`) e Row-Level Security (leitura pública; escrita restrita à chave secreta/`service_role`).
- **Painel (`app.py`)**: interface Streamlit (`layout="wide"`) com filtros por nível de certeza e busca textual, métricas e cards com badges, tags e link para a fonte original.
- **Automação (`.github/workflows/radar.yml`)**: execução agendada via GitHub Actions às 11h e 21h UTC (`0 11,21 * * *`) e disparo manual via `workflow_dispatch`.

## Uso local

```bash
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # preencha SUPABASE_URL, SUPABASE_KEY e GEMINI_API_KEY
python coletor.py
streamlit run app.py
```

## Deploy do painel (Streamlit Community Cloud)

1. Conecte este repositório em https://share.streamlit.io apontando para `app.py`.
2. Em **Settings → Secrets**, configure `SUPABASE_URL` e `SUPABASE_KEY` (para o painel somente-leitura, use a **publishable key** do Supabase).
