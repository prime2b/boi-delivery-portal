# P0 — Produto e design: resumo para aprovação

**Data:** 10/12/2026 · **Branch:** `claude/p0` · **Status:** concluída tecnicamente, **aguarda aprovação visual e técnica** do responsável. Nenhuma P1 iniciada, nenhum deploy, nenhum serviço pago ou recurso externo criado.

## Como revisar

- **Protótipo navegável (arquivo único, offline):** `docs/p0/prototipo/index.html`. Abra no navegador. Login simulado: qualquer e-mail abre o portal; um e-mail iniciando com `admin` abre o painel da franqueadora. O menu do perfil alterna entre portal e admin.
- **Capturas:** `docs/p0/capturas/<tela>-<largura>.webp` (18 telas × 360/768/1024/1440).
- **Código do protótipo:** `prototype/` (`npm ci && npm run dev`).

## Entregáveis (DESIGN_SYSTEM §6 e PRD §10/§15)

| # | Entregável | Onde | Status |
|---|---|---|---|
| 1 | Inventário de marca (site + ativos), fontes provisórias explícitas | `inventario-de-marca.md`, `decisions/ADR-0001` | feito |
| 2 | Tokens e componentes com estados, contraste e responsividade | `decisions/ADR-0002`, `contraste.md`, rota `#/design-system` | feito |
| 3 | Protótipos: login, home, admin, documentos, marketing, Studio, Boi Ensina, Boi IA, mapa; demais módulos na navegação | `prototype/`, `prototipo/index.html` | feito |
| 4 | Capturas 360/768/1024/1440 + revisão de acessibilidade | `capturas/`, `acessibilidade-e-responsividade.md` | feito (72 telas, 0 violações axe) |
| 5 | Feed unilateral, fila de aprovação, biblioteca e Brand Kit | Home, `#/admin/conecta`, `#/admin/studio/aprovacoes`, Marketing/Documentos, `#/admin/brand-kit` | feito |
| 6 | Arquitetura, ERD, ADRs, backlog | `../architecture.md`, `erd.md`, `../decisions/`, `backlog.md` | feito |

## Verificações executadas (resultados reais)

| Comando | Resultado |
|---|---|
| `npx tsc -b` (prototype) | sem erros |
| `npx eslint .` (prototype) | sem erros (exit 0) |
| `npm run build` (prototype) | ok · `dist/index.html` 1,71 MB (gzip 1,11 MB, inclui imagens e fontes embutidas) |
| `node scripts/capture-p0.cjs …` | 72 telas · 0 violações axe · 0 px de rolagem horizontal · 0 erros de console |
| `python3 scripts/contrast.py` | todos os pares de texto ≥ 4,5:1 (regra de texto grande para `--campaign-red`) |
| Validação dos diagramas Mermaid (mermaid 12.4.1 `parse`) | 5/5 diagramas válidos |

Não existem testes unitários nem E2E de comportamento: o protótipo não tem lógica de negócio nem backend. Testes reais começam na P1.

## Decisões que preciso de você

1. **Identidade:** aprovar Nunito (títulos) + Inter (texto) como fontes provisórias, as cores medidas `#781215` e `#FFD03C`, e os 3 tokens derivados (`--brand-primary-hover`, `--surface-muted`, `--border-control`).
2. **Layout:** sidebar vermelha institucional + conteúdo claro; uso do mascote em destaque editorial, login e estados vazios.
3. **Stack:** TS 6.0.x, Tailwind v4 + shadcn/ui na P1, protótipo descartável (ADR-0003).
4. **P1:** autorizar a criação do projeto Supabase de **desenvolvimento** (plano e custo a confirmar) e o início da fase.
5. **Regras de negócio pendentes (PRD §13):** territórios sobrepostos, convite direto pelo titular, visibilidade de chamados na franquia, retenção LGPD da Boi IA.

## Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Fontes e cores não oficiais (sem manual) | retrabalho visual | tudo centralizado em tokens; troca em um arquivo |
| Artes achatadas (PNG/JPG) como "templates" | Studio sem template editável real | pedir arquivos-fonte ou reconstruir em camadas antes da P5 |
| Peças comerciais com valores (ex.: R$ 49.900) | informação desatualizada na IA ou no portal | marcadas como não oficiais; excluídas da base da IA até validação |
| TS 7 × typescript-eslint | quebra de lint | fixar TS 6.0.x; reavaliar na P1 |
| Nano Banana 3 recém-lançado | indisponibilidade ou custo | spike com conta real na P5; sem chave, geração desabilitada |
| Termos do Google Places (cache, armazenamento) | restrição de funcionalidade | spike jurídico e técnico na P6 |
| Acessibilidade de componentes complexos (focus trap, setas) | WCAG parcial | primitivas Radix/shadcn na P1; teste com leitor de tela na P9 |

## Rollback

A P0 só adiciona arquivos (`docs/`, `prototype/`, `scripts/`) e não altera documentos de especificação nem referências. Para reverter, descarte a branch `claude/p0` ou reverta os commits dela. Não há dados, infraestrutura ou configuração externa a desfazer.

## Checklist de aceite da P0

- [ ] Identidade visual provisória aprovada (ou ajustes indicados)
- [ ] Navegação e escopo dos 12 módulos + painel validados no protótipo
- [ ] Fluxos-chave validados: feed unilateral, aprovação, Studio (template × criação livre), Boi IA com fonte, mapa sem integração
- [ ] Arquitetura, ERD e ADRs aprovados
- [ ] Backlog e ordem das fases confirmados
- [ ] Autorização para iniciar a P1 (e para criar o projeto Supabase dev)
