# ADR-0002 — Tokens de design provisórios

- **Status:** aceito (P0 aprovada em 10/12/2026) · **Data:** 10/12/2026 · **Fase:** P0
- **Implementação de referência:** `prototype/src/styles/tokens.css` · **Contraste:** `docs/p0/contraste.md` (gerado por `scripts/contrast.py`)

## Decisão proposta
Tokens semânticos em CSS custom properties. Os componentes não usam HEX fixo. Na P1, os mesmos tokens alimentam o tema do Tailwind/shadcn (ADR-0003).

| Token | Valor | Origem | Uso |
|---|---|---|---|
| `--brand-primary` | `#781215` | logo original (medido) | sidebar, ação primária, identidade |
| `--brand-primary-hover` | `#5F0E11` | **derivado (aprovar)** | hover/pressed da ação primária |
| `--brand-on-primary` | `#FFFFFF` | DESIGN_SYSTEM | texto sobre vermelho (11,08:1) |
| `--brand-accent` | `#FFD03C` | logo original (medido) | destaques, indicador ativo, foco na sidebar |
| `--brand-on-accent` | `#211B19` | DESIGN_SYSTEM | texto sobre amarelo (11,61:1) |
| `--brand-red-ui` | `#C23631` | site oficial | links e realces secundários (branco 5,43:1) |
| `--campaign-red` | `#E03535` | artes + site | banners; texto branco **só grande** (4,44:1) |
| `--campaign-cream` | `#FFE0AA` | artes | fundos editoriais de campanha |
| `--cream` | `#F8E9DA` | site oficial | faixas editoriais e destaques suaves |
| `--campaign-dark` | `#26130F` | artes | contraste em campanha |
| `--canvas` | `#FAF9F7` | DESIGN_SYSTEM | fundo da aplicação |
| `--surface` | `#FFFFFF` | DESIGN_SYSTEM | cards e painéis |
| `--surface-muted` | `#F4F1EE` | **derivado (aprovar)** | áreas secundárias e linhas zebra |
| `--border` | `#E8E3DF` | DESIGN_SYSTEM | separadores **decorativos** (1,27:1) |
| `--border-control` | `#8A817C` | **derivado (aprovar)** | bordas de inputs e controles (3,81:1) |
| `--text-primary` | `#211B19` | DESIGN_SYSTEM | texto principal (17:1) |
| `--text-muted` | `#6B625E` | DESIGN_SYSTEM | texto secundário (≥5:1 em canvas e creme) |
| `--focus` | `#1D4ED8` | proposta | anel de foco em superfícies claras (6,7:1) |
| `--success` / `--warning` / `--danger` / `--info` | `#166534` / `#92400E` / `#B91C1C` / `#1D4ED8` | DESIGN_SYSTEM | feedback, sempre com rótulo ou ícone |

- **Tipografia:** 12/14/16/20/24/32px e display 40px; corpo 14–16px; títulos em Nunito 700/800.
- **Espaçamento:** 4/8/12/16/24/32/48px. **Raios:** 8, 12, 16px e pílula. **Elevação:** 2 níveis de sombra sutil.
- **Regras:** nunca texto branco sobre amarelo; `--campaign-red` não indica erro (erro usa `--danger`); estado nunca só por cor; `prefers-reduced-motion` respeitado; tema escuro fora de escopo até aprovação.

## Consequências e rollback
Toda a cor passa pelos tokens, então mudar a paleta após aprovação é alterar um arquivo. Os três valores derivados ficam pendentes de aprovação explícita.
