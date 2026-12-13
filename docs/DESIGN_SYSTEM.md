# Direcionamento visual e Brand Kit — Boi Delivery

**Revisão:** complemento visual A do PRD 1.4 | 10/12/2026  
**Status:** proposta para P0; **atualizado em 13/12/2026 com o Brand Book 1.1 oficial** (`references/brand-book/`), que confirma cores e fontes (ver ADR-0002, atualização). Onde houver divergência, vale o Brand Book.  
**Escopo:** somente identidade e referências, sem alteração dos 12 módulos, regras editoriais ou arquitetura aprovada.

## 1. Fontes e hierarquia

1. Site oficial indicado pelo responsável: https://boidelivery.com.br/ — referência primária de identidade e linguagem digital.
2. Logotipos e ícone fornecidos pelo responsável, em `references/logotipos/`, preservar os arquivos originais.
3. Artes oficiais fornecidas no ZIP `artes-boi-delivery.zip`: 73 imagens estáticas (70 PNG, 3 JPG) e 4 MP4. As imagens foram inspecionadas por catálogo visual; os vídeos foram inventariados, não analisados. O pacote atualizado inclui 19 imagens originais selecionadas, catálogo visual das 73 e inventário completo. O ZIP original não está duplicado no pacote; o responsável pode extrair todas as peças para `references/marketing/originais/` se desejado.
4. Documentação pública do produto: https://boidelivery.com.br/documentacao — fonte complementar para compreensão do negócio e futura base de conhecimento, sujeita a validação e vigência pela franqueadora.

O site foi consultado em versão textual; CSS, fontes, layout renderizado e estados interativos não foram inspecionados diretamente nesta etapa. Antes de fechar P0, Claude Code deve abrir o site em navegador, inspecionar estilos computados, fontes efetivamente carregadas, cores, espaçamentos, botões, responsividade e uso do logo. Registrar evidências e divergências em `docs/decisions/`. Não assumir que uma fonte sugerida é oficial. Não inventar tokens oficiais. Caso o acesso falhe, documentar o bloqueio e usar os materiais locais para protótipo provisório.

## 2. Identidade observada

- Logotipos branco/amarelo e vermelho/amarelo com fundo transparente; 1920 × 1080 px, grande área transparente externa. Preservar proporção, recorte interno característico e composição. Para header, ajustar a caixa de renderização ao conteúdo visível (ou criar derivado recortado exclusivamente da área transparente), sem distorção; preservar originais.
- Ícone 380 × 376 px, fundo vermelho com gradiente e marca central. Utilizar como referência para favicon/PWA, gerar tamanhos técnicos com padding adequado; não esticar.
- Artes com mascote bovino 3D, linguagem próxima e bem-humorada, fotografia de carnes e churrasco, composições quentes e chamadas de alto impacto. Encontram-se materiais B2C (consumidor), B2B (açougues) e institucionais de franquia.
- Tipografia publicitária visualmente condensada, pesada e expressiva; família exata não confirmada. Não reproduzir lettering do logo com texto comum.
- Referências de apresentação comercial contêm condições e números que podem estar desatualizados. Não transformar em regras contratuais, informações oficiais de IA ou valores públicos sem aprovação.

## 3. Tokens cromáticos propostos

Amostras de pixels opacos predominantes dos logotipos: `#791215` (vermelho), `#FED03C` (amarelo), `#FFFFFF` (branco). Complementares aproximadas das artes: `#E03535`, `#FFE0AA`, `#26130F`. Neutros são propostas de UI, não cores oficiais confirmadas.

| Token semântico | Valor inicial | Uso |
|---|---|---|
| brand-primary | #791215 | Navegação ativa, ações primárias, identidade |
| brand-on-primary | #FFFFFF | Texto sobre vermelho institucional |
| brand-accent | #FED03C | Destaques, detalhes, ações selecionadas |
| brand-on-accent | #211B19 | Texto sobre amarelo |
| campaign-red | #E03535 | Banners e criativos, não erro semântico padrão |
| campaign-cream | #FFE0AA | Destaques editoriais e fundos de campanhas |
| campaign-dark | #26130F | Contraste em campanhas |
| canvas | #FAF9F7 | Fundo principal proposto |
| surface | #FFFFFF | Cards e painéis |
| border | #E8E3DF | Separadores decorativos; bordas de controles precisam contraste adequado |
| text-primary | #211B19 | Texto principal |
| text-muted | #6B625E | Texto secundário proposto |
| success | #166534 | Feedback de sucesso |
| warning | #92400E | Feedback de atenção |
| danger | #B91C1C | Erro e ações destrutivas |
| info | #1D4ED8 | Informação funcional |

Testar WCAG 2.2 AA para combinações reais (texto normal 4,5:1, texto grande 3:1; elementos não textuais relevantes 3:1). Não usar branco sobre amarelo para texto comum. Não depender somente de cor para estados; combinar rótulos/ícones. Definir tokens de foco, hover, disabled, dark theme se aprovado, e não espalhar HEX fixos pelos componentes.

## 4. Tipografia, layout e componentes

- Identificar fontes oficiais via site e manual. Até validação, usar uma sans de interface legível (por exemplo Inter ou system-ui), com fallback local; não afirmar que é oficial nem adquirir licença sem aprovação. Tipografia publicitária somente em banners e artes aprovadas.
- Proposta de escala: 12/14/16/20/24/32 px; corpo 14–16 px; hierarquia editorial com títulos bem marcados. Espaçamento 4/8/12/16/24/32/48 px; cantos moderados (8–16 px); sombra sutil e bordas discretas.
- Portal: sidebar desktop recolhível, header com busca, notificações e perfil; sem saldo de créditos. Layout mobile adaptativo com navegação acessível, evitando rolagem horizontal.
- Home: uma área de destaque editorial, feed oficial da franqueadora, ações rápidas, pendências e aprendizado. Sem métricas operacionais inventadas, gamificação ou anúncios de compra de créditos.
- Admin: mesma identidade, maior densidade informacional; tabelas, filtros, estados, modais, aprovação e auditoria. Menu lateral em grupos que abrem um por vez (o da página atual abre sozinho), sem barra de rolagem; recolhido, cada grupo vira um ícone com submenu (ADR-0012).
- Studio: editor com canvas, painel de ferramentas e biblioteca, preview multiformato; Brand Kit bloqueado; aprovação humana de novas criações.
- Boi Ensina: catálogo visual, progresso e player, sem gamificação. Boi IA: conversa clara, referências autorizadas, acesso contextual.
- Mapa: mapa/lista com marcadores diferenciados e legendas; estados sem integração claramente informados.
- Usar mascote nas áreas editoriais, onboarding, estados vazios seletivos e educação. Não saturar navegação, tabelas ou formulários com personagens.
- Priorizar imagens reais fornecidas para mockups, sem substituir logotipo por texto, sem marca de terceiros, sem inventar dados de campanhas. Otimizar derivados de exibição (WebP/AVIF quando adequado), manter originais privados, usar lazy loading. Não embarcar toda a biblioteca como bundle público.

## 5. Brand Kit do Marketing Studio

- Importar somente os ativos aprovados pelo administrador, versionados e com permissões.
- Aplicar logotipo, textos obrigatórios e QR Codes como camadas controladas, não depender de IA para redesenhar marca ou gerar QR válido.
- Templates oficiais: campos editáveis delimitados; preservar elementos fixos. Novos materiais ficam privados em revisão até aprovação, conforme PRD.
- Usar referências de campanhas e mascote para orientar briefing e composição, não para presumir que arquivos achatados PNG/JPG são templates editáveis. Reconstrução em camadas ou arquivos-fonte requer validação.
- Gerar imagens com identidade consistente e verificar produto, ortografia, chamadas, preços, promessas e autorização de uso. Nunca publicar automaticamente; aprovação humana no Boi Conecta e Marketing.
- Campanhas B2C, B2B e institucional devem possuir categorias distintas. Imagens de oferta e apresentação comercial não são fonte confiável de preço/condição atual sem revisão.

## 6. P0 — Entregáveis e aceite visual

1. Inventário de marca com site oficial e ativos; fontes confirmadas ou explicitamente provisórias.
2. Proposta de tokens e componentes com exemplos de estados, contraste e responsividade.
3. Protótipos navegáveis de login, home, admin, documentos, marketing, Studio, Boi Ensina, Boi IA e mapa; demais módulos representados na arquitetura de navegação.
4. Capturas desktop e mobile (360/768/1024/1440 px) e revisão de acessibilidade.
5. Demonstração de feed unilateral, fila de aprovação, biblioteca e Brand Kit.
6. Apresentar proposta ao responsável antes de aplicar design definitivo ou começar P1. Não alterar logo, criar identidade nova ou modificar design aprovado sem autorização.

## 7. Pendências de materiais

Manual oficial e fontes licenciadas; arquivos-fonte editáveis das peças; ativos separados do mascote, quando existentes; documentos internos, treinamentos, regras territoriais e materiais de onboarding. Os vídeos ainda precisam de análise se forem utilizados. Não inserir documentos privados ou condições comerciais na base de IA sem validação de conteúdo e permissões.
