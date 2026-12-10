# P0 — Inventário de marca

**Data:** 10/12/2026 · **Status:** proposta para aprovação. Não é manual oficial.
**Fontes:** site oficial renderizado em Chromium (Playwright 1.63), PNGs originais dos logotipos e ZIP `artes-boi-delivery.zip` (77/77 hashes conferem com `references/marketing/inventario.csv`).

## 1. Site oficial — https://boidelivery.com.br/ (inspecionado em 10/12/2026)

| Aspecto | Observado (estilos computados) | Evidência |
|---|---|---|
| Tecnologia | SPA React/Vite (bundle `index-*.js`, badge bolt.new) | HTML servido |
| Fonte de títulos | **Nunito** 700/800 (Google Fonts), H1 80px/800, `letter-spacing -2px`; H2 48–60px/700 | `document.fonts` + CSS |
| Fonte de texto/botões | **Inter** 300–600 (Google Fonts), corpo 16px, botões 14–18px/600 | idem |
| Vermelhos de UI | `#E03535` (botões/destaque), `#C23631` e `#C42D2D` (H3, links), `#A01F1F` (H2), `#7A0A0A`/`#7F1D1D` (escuros) | CSS + contagem de cores computadas |
| Amarelos | `#FDC737`, `#F5B800` (fundos de destaque) | CSS |
| Cremes | `#F8E9DA`, `#FAEADA`, `#FBF5EF` (seções) | CSS |
| Neutros | escala Tailwind (`#111827`, `#1F2937`, `#4B5563`, `#9CA3AF`, `#E5E7EB`) | CSS |
| Raios | 8px (botões de navegação), 16px–48px (cards), 9999px (pílulas) | CSS |
| Logo no header | `logo.webp` exibido em 88×64px | DOM |
| Layout | hero com gradiente vermelho, mockups de celular, seções creme, estrelas de 4 pontas como ornamento | `evidencias/site-oficial-hero-1440.png`, `evidencias/site-oficial-mobile-390.png` |

Limitações: várias seções aparecem em branco na captura de página inteira porque são animadas com o scroll. Não há variáveis CSS `:root` de marca: o site usa utilitários Tailwind. **Nada disso confirma que Nunito e Inter são as fontes oficiais da marca.** São as fontes que o site usa.

## 2. Logotipos originais (`references/logotipos/`)

| Arquivo | Dimensão | Área visível (bbox) | Cores opacas dominantes |
|---|---|---|---|
| `icone-app.png` | 380×376 RGBA | quase total | fundo vermelho com gradiente, marca branca/amarela |
| `logo-branco-amarelo.png` | 1920×1080 RGBA | x 505–1415, y 42–1037 (910×995) | `#FFFFFF`, `#FFD03C` |
| `logo-vermelho-amarelo.png` | 1920×1080 RGBA | idem | `#781215`, `#FFD03C` |

**Divergência:** o DESIGN_SYSTEM lista `#791215` e `#FED03C`. Os PNG originais medem **`#781215`** e **`#FFD03C`** (diferença de 1 unidade, provavelmente de amostragem em derivado). O protótipo usa os valores medidos nos originais.

Derivados técnicos (gerados em `prototype/public/brand/`, sem alterar os originais): recorte exato da área transparente (bbox) para o header e favicon com padding. Nenhum redesenho.

## 3. Artes (`references/marketing/selecionadas/` — 19 originais)

- **Linguagem:** mascote bovino 3D (boné amarelo, avental vermelho, luvas pretas), fotos de carne e churrasco, tom bem-humorado, chamadas condensadas e pesadas em caixa alta, balões de fala brancos, estrela de 4 pontas, ondas amarelas na base.
- **Tipografia publicitária:** condensada e pesada, família não identificada. Não deve ser reproduzida com texto comum na UI.
- **Públicos:** B2C (consumidor: churrasco, datas comemorativas), B2B (açougues: "Seu açougue tem balcão", "Conquiste novos clientes") e institucional/franquia (apresentação comercial).
- **Atenção:** as 6 peças de "Proposta comercial" trazem valores (ex.: R$ 49.900, taxa R$ 35.900) e condições. **Não usar como fonte de preço ou regra** no portal nem na base da Boi IA sem validação da franqueadora (DESIGN_SYSTEM §2 e §5).
- **Vídeos:** 4 MP4 extraídos localmente, não analisados (fora do git).

## 4. O que precisa de aprovação

1. Usar **Nunito** (títulos) e **Inter** (texto) no portal, como no site. São licença OFL e gratuitas. Alternativa: aguardar o manual oficial.
2. Usar os valores medidos `#781215` e `#FFD03C` no lugar dos valores do DESIGN_SYSTEM.
3. Os tokens complementares e neutros de `docs/decisions/ADR-0002-tokens-provisorios.md`.
4. Uso do mascote: áreas editoriais, login, onboarding e estados vazios seletivos.

## 5. Pendências de material

Manual de marca oficial e fontes licenciadas; arquivos-fonte editáveis (PSD/AI/Figma) das peças; mascote em camadas separadas (PNG transparente); análise dos 4 vídeos; documentos, cursos e regras territoriais reais.
