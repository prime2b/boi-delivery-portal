# ADR-0003 — Versões da stack e abordagem do protótipo P0

- **Status:** aceito (P0 aprovada em 10/12/2026) · **Data:** 10/12/2026 · **Fase:** P0

## Contexto
O PRD propõe React + TypeScript + Vite, React Router, Tailwind + shadcn/ui, TanStack Query, React Hook Form + Zod, Supabase, Netlify, Vitest e Playwright, e pede validar versões antes de implementar.

## Versões verificadas no registro npm (10/12/2026)

| Pacote | Versão atual | Observação |
|---|---|---|
| react / react-dom | 19.3.1 | usado no protótipo |
| react-router-dom | 7.18.7 | usado no protótipo (HashRouter) |
| vite / @vitejs/plugin-react | 8.4.2 / 6.3.1 | usado no protótipo |
| **typescript** | **7.0.2** (latest) | **typescript-eslint 8.75 só suporta TS `<6.1`** → protótipo fixado em **TS 6.0.3** |
| eslint / typescript-eslint | 10.16.0 / 8.75.0 | usado no protótipo |
| tailwindcss | 4.3.5 | não usado no protótipo (ver decisão) |
| @supabase/supabase-js | 2.120.0 | P1 |
| @tanstack/react-query · react-hook-form · zod | 5.108.7 · 7.93.0 · 4.6.7 | P1 |
| fabric · konva | 7.4.0 · 10.14.0 | spike na P5 (ADR-0004) |
| vitest · @playwright/test | 5.1.2 · 1.65.2 | o ambiente tem Playwright 1.63 pré-instalado; fixar a versão de teste conforme o navegador disponível no CI |

## Decisão proposta
1. **Protótipo isolado** em `prototype/` (não é a base da P1): Vite + React + TS strict, **CSS puro com tokens** (sem Tailwind), dados fictícios rotulados e sem backend. O build gera um **HTML único autocontido** (`vite-plugin-singlefile`) que abre offline para revisão.
2. **P1** começa um app novo em `src/` conforme o PRD. Os tokens de `prototype/src/styles/tokens.css` viram o tema do Tailwind v4 (`@theme`) e dos componentes shadcn/ui, que trazem primitivas acessíveis (foco preso em diálogos, navegação por setas), lacuna registrada na revisão de acessibilidade.
3. TypeScript fica em **6.0.x** até o typescript-eslint suportar o 7.x. Reavaliar no início da P1.

## Consequências e rollback
O protótipo pode ser descartado sem afetar a P1. Os componentes visuais servem de referência e não são copiados sem revisão. Para remover: apagar `prototype/` e `scripts/capture-p0.cjs`.
