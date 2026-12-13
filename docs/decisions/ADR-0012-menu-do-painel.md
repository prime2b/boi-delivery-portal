# ADR-0012 — Menu lateral em grupos, sem barra de rolagem (painel e portal)

Data: 12/12/2026 · Status: aceita (pedido do responsável) · Escopo: apresentação; sem mudança de permissões, rotas, logo ou paleta.

## Problema
O painel da franqueadora tinha 17 itens em lista única, em 3 seções. Em tela de notebook (altura útil ≈ 640 px) a barra lateral inteira, inclusive o logo, passava a rolar. Itens de naturezas diferentes ficavam misturados (Marketing, Studio e Boi Ensina na mesma seção "Conteúdo"; Atendimento ao lado de Auditoria).

## Decisão
1. **Reagrupar por tarefa**, com rótulos que dizem o que há dentro: Visão geral · **Rede** (Franquias, Territórios, Mapa de oportunidades, Usuários e convites) · **Conteúdo** (Home e banners, Boi Conecta, Documentos, Boi Ensina, Onboarding) · **Marketing** (Marketing, Marketing Studio, Aprovações Studio) · **Relacionamento** (Atendimento, Sugestões) · **Plataforma** (Boi IA, Relatórios, Notificações, Auditoria, Configurações). Nomes dos itens e rotas não mudam.
2. **Grupos que abrem um por vez.** Só os cabeçalhos ficam sempre visíveis; o grupo da página atual abre sozinho (inclusive ao entrar por um link direto). O pior caso são 5 cabeçalhos + 5 itens, e cabe em 640 px com folga. Sem barra de rolagem.
3. **Pista de onde estou:** o item atual tem fundo, peso e faixa na cor de destaque; se o grupo dele estiver fechado, o cabeçalho mostra um ponto de destaque (e "contém a página atual" para leitor de tela). Entre dois itens com prefixo comum (Marketing Studio × Aprovações Studio), só o mais específico é marcado.
4. **Menu recolhido (só ícones):** cada grupo vira um ícone que abre um submenu ao lado (Radix `DropdownMenu`: setas, Esc, foco devolvido). Menu recolhido existe só no desktop; no celular a gaveta é sempre completa.
5. **Teclado e leitor de tela:** cabeçalho é um botão com `aria-expanded`/`aria-controls`; o conteúdo de um grupo fechado fica `inert` (fora da ordem de Tab e da leitura). Animação respeita `prefers-reduced-motion`.
6. **Saída de emergência:** a lista só rola se a janela for muito baixa ou com zoom muito alto (exigência de reflow da WCAG), e então sem exibir barra.
7. **Portal do franqueado (13/12/2026, a pedido do responsável):** mesmo componente e mesmo comportamento. Início, Boi Conecta e Minha jornada ficam sempre visíveis; **Recursos** (Oportunidades, Documentos, Marketing, Marketing Studio, Boi Ensina, Boi IA) e **Minha franquia** (Equipe, Atendimento, Sugestões) são grupos. Como os módulos de uso diário estão em Recursos, esse grupo abre por padrão quando a página atual não pertence a nenhum grupo (ex.: o início). Na primeira versão o portal mantinha as seções sempre abertas, e o responsável apontou a inconsistência com o painel.

## Alternativas descartadas
- *Trilho de ícones + painel secundário fixo:* gasta ~290 px de largura o tempo todo; ruim a 1024 px.
- *Barra superior:* não escala para 17 itens e conflita com a busca e o perfil.
- *Só reduzir espaçamentos:* resolve a 768 px e volta a rolar em 640 px ou com zoom.

## Verificação
`tests/e2e/p9-menu.cjs`: cada uma das 19 páginas abre só o seu grupo e destaca só o seu item, sem rolagem a 1366×640; um grupo por vez; teclado; menu recolhido; celular 390 px; 1920×1080; axe. Regressão E2E P1–P9 e pgTAP sem alteração.

## Rollback
Reverter `src/components/SideNav.tsx`, o bloco `Grupos do menu do painel` de `src/styles/base.css` e `adminNav` em `Shell.tsx` (um commit).
