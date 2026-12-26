# Radar da Reforma Tributária

Monitoramento automatizado de notícias, normas e análises técnicas sobre a Reforma Tributária brasileira (EC 132/2023, LC 214/2025, CBS, IBS, Imposto Seletivo, Split Payment e obrigações acessórias).

## Arquitetura

- **Frontend Web (`web/`)**: aplicação responsiva (mobile-first e desktop) em **Next.js 15 + React 19 + Tailwind CSS v4**, consumindo diretamente a API pública do Supabase com RLS (somente leitura), modo Claro/Escuro, KPIs clicáveis, filtros de Tier e Temas, alternância Grade/Lista e gaveta de detalhes com cópia rápida de resumo.
- **Coletor (`coletor.py`)**: lê feeds RSS das fontes ativas no Supabase, aplica deduplicação por URL e filtro determinístico por palavras-chave, classifica cada notícia com Gemini (`gemini-3.5-flash-lite` com saída estruturada em JSON via Pydantic) nos níveis `oficial`, `analise` ou `especulacao`, e grava no PostgreSQL (Supabase).
- **Banco (`schema.sql`)**: tabelas `public.fontes` e `public.itens` com índices (`fonte_id`, `status_certeza`, `publicado_em DESC`, `GIN` em `temas`) e Row-Level Security (leitura pública; escrita restrita à chave secreta/`service_role`).
- **Painel Streamlit legado (`app.py`)**: alternativa rápida em Python puro.
- **Automação (`.github/workflows/radar.yml`)**: execução agendada via GitHub Actions às 11h e 21h UTC (`0 11,21 * * *`) e disparo manual via `workflow_dispatch`.

## Uso local

### 1. Coletor Python
```bash
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # preencha SUPABASE_URL, SUPABASE_KEY e GEMINI_API_KEY
python coletor.py
```

### 2. Frontend Web (Next.js)
```bash
cd web
cp .env.example .env.local  # preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev
```

## Deploy do frontend na Vercel

1. Importe este repositório em https://vercel.com/new e defina **Root Directory** como `web`.
2. Configure as variáveis de ambiente públicas:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
