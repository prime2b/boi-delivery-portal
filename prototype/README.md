# Protótipo P0 — Portal do Franqueado Boi Delivery

**Demonstração com dados fictícios, sem backend e sem autenticação real. Não é produção.** Descartável (ADR-0003).

```bash
npm ci
npm run dev         # servidor local
npm run typecheck && npm run lint
npm run build       # dist/index.html autocontido (SINGLE=0 para build multi-arquivo)
```

- Tokens: `src/styles/tokens.css` (ADR-0002). Componentes/estilos: `src/styles/base.css`, `src/components/`.
- Dados fictícios: `src/data/demo.ts`. Imagens: derivados WebP das artes oficiais (`references/marketing/selecionadas`), logotipos recortados da área transparente dos PNG originais, sem redesenho.
- Capturas e auditoria axe: `node ../scripts/capture-p0.cjs ../docs/p0/capturas` (após o build).
