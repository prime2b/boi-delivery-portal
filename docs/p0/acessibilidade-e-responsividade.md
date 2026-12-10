# P0 — Revisão de acessibilidade e responsividade

**Data:** 10/12/2026 · **Objeto:** protótipo `prototype/` (build `dist/index.html`) · **Meta:** WCAG 2.2 AA.

## 1. Automática (executada)

Comando: `node scripts/capture-p0.cjs docs/p0/capturas 360,768,1024,1440 all 1` (Playwright 1.63 + axe-core 4.14.1, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`).

| Verificação | Resultado |
|---|---|
| Telas auditadas | 72 (18 rotas × 4 larguras: 360, 768, 1024, 1440 px) |
| Violações axe | **0** (resultado bruto em `capturas/relatorio.json`) |
| Rolagem horizontal da página | **0 px** em todas as telas |
| Erros de console/JS | **0** |

Violações encontradas na primeira rodada e corrigidas antes da final:
- botão de perfil sem nome acessível em telas pequenas (`button-name`) e, depois, nome divergente do texto visível (`label-content-name-mismatch`): o texto passou a ficar só visualmente oculto;
- texto branco sobre `--campaign-red` em tamanho pequeno no Studio (`color-contrast`): trocado por `--brand-primary`;
- tabelas com rolagem sem foco por teclado (`scrollable-region-focusable`): ganharam `role="region"`, `aria-label` e `tabindex`;
- `aria-label` em `div` sem papel (`aria-prohibited-attr`);
- rolagem horizontal de 272 px na tabela de Documentos (texto `sr-only` escapava do contêiner) e de 7 px em Aprovações (grid com estilo inline).

## 2. Manual (executada no protótipo)

- Link "Pular para o conteúdo"; foco visível em superfícies claras (azul `#1D4ED8`, 6,7:1) e na sidebar (amarelo, 7,56:1).
- `Esc` fecha menus, notificações e o menu lateral móvel, devolvendo o foco ao botão que o abriu.
- Rótulos em todos os campos, `aria-invalid` + mensagem textual no erro, `aria-pressed` em filtros e favoritos, `aria-current` no item de menu ativo.
- Estados nunca só por cor: badges com texto, ícones com rótulo e pinos do mapa com ícone diferente por categoria, além da legenda.
- `prefers-reduced-motion` zera as transições e o shimmer.
- Contraste dos pares de tokens: `docs/p0/contraste.md` (todos os pares de texto ≥ 4,5:1; `--campaign-red` com texto branco só em texto grande).

## 3. Limitações conhecidas (para P1)

- Nenhum teste com leitor de tela real (NVDA/VoiceOver) foi feito; fica para a P1/P9.
- O menu lateral móvel não prende o foco dentro dele (focus trap); os popovers não têm navegação por setas; as listas `listbox` (camadas, fila) não navegam por setas. Na P1, usar primitivas acessíveis (Radix/shadcn).
- Zoom de 200% e modo de alto contraste do Windows não verificados.
- Mídia: não há vídeo real, então legendas e transcrições não foram testadas.

## 4. Responsividade

- ≥ 1024 px: sidebar fixa e recolhível (ícones com tooltip).
- < 1024 px: menu em gaveta com botão no header; layouts de duas colunas viram uma.
- < 768 px: grades de 1 coluna, atalhos em 2 colunas, nome do perfil só visualmente oculto, tabelas com rolagem interna acessível.
- Capturas de página inteira de todas as telas em `docs/p0/capturas/<rota>-<largura>.webp`.
