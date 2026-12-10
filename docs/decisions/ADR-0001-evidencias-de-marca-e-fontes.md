# ADR-0001 — Evidências de marca e fontes provisórias

- **Status:** proposto (aguarda aprovação do responsável)
- **Data:** 10/12/2026 · **Fase:** P0

## Contexto
O DESIGN_SYSTEM pede que, antes de fechar a P0, o site oficial seja inspecionado em navegador (estilos computados, fontes carregadas, cores) e que divergências sejam registradas. Não há manual de marca nem fontes licenciadas.

## Evidências
- Site renderizado em Chromium em 10/12/2026: títulos em **Nunito** 700/800 e texto em **Inter** 300–600, ambas via Google Fonts. Vermelhos `#E03535`, `#C23631` e `#A01F1F`; cremes `#F8E9DA` e `#FBF5EF`. Detalhes em `docs/p0/inventario-de-marca.md` e capturas em `docs/p0/evidencias/`.
- PNG originais dos logotipos: cores opacas `#781215` e `#FFD03C`. O DESIGN_SYSTEM cita `#791215` e `#FED03C`.

## Decisão proposta
1. Fontes provisórias do portal: **Nunito** para títulos e **Inter** para texto e UI, servidas localmente (pacotes `@fontsource-variable`, licença SIL OFL 1.1), com fallback `system-ui`. **Não se afirma que sejam oficiais.** São as fontes do site.
2. A tipografia publicitária condensada continua só nas artes aprovadas, nunca recriada com texto comum.
3. Os valores de cor da marca seguem os originais medidos: `#781215` e `#FFD03C`.

## Consequências
- O portal fica coerente com o site sem custo de licença. Se o manual indicar outras fontes, a troca é feita só nos tokens (`--font-heading`, `--font-body`).
- **Rollback:** reverter os tokens de fonte para `system-ui`, sem impacto em componentes.
