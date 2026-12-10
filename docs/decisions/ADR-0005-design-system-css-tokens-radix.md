# ADR-0005 — Design system da P1: CSS com tokens + primitivas Radix (revisa ADR-0003 item 2)

- **Status:** aceito para a P1 · **Data:** 10/12/2026

## Contexto
O ADR-0003 previa migrar para Tailwind v4 + shadcn/ui na P1. A P0 foi aprovada com um design system em CSS puro sobre tokens (`tokens.css` e `base.css`), já auditado: 0 violações axe em 72 telas e sem rolagem horizontal.

## Decisão
Promover o CSS aprovado da P0 a design system do app (`src/styles/`), sem reescrever em Tailwind. As lacunas de acessibilidade (foco preso em diálogos, menus com setas) ficam com **primitivas Radix** (`@radix-ui/react-dialog`, `react-dropdown-menu`), estilizadas pelos mesmos tokens.

## Motivos
Reescrever em Tailwind seria uma "reescrita ampla não justificada" (CLAUDE.md, item 4): mesmo visual aprovado, novo risco de regressão e nenhum ganho funcional. O shadcn/ui depende de um registro externo de componentes, enquanto as primitivas Radix entregam a acessibilidade necessária diretamente.

## Consequências
O visual aprovado fica idêntico. Adotar Tailwind no futuro continua possível, porque os tokens são a fonte única. **Rollback:** adicionar Tailwind e mapear os tokens em `@theme`, sem mudança de schema ou API.
