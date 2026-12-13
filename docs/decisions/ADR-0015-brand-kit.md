# ADR-0015 — Brand Kit (biblioteca de ativos de marca)

**Data:** 13/12/2026 · **Status:** implementado e validado localmente com os arquivos oficiais (catálogo v1.2); **publicado em produção em 13/12/2026**; a importação dos arquivos é feita pelo painel.

## Contexto
Pedido: central oficial de identidade visual dentro de Marketing, com Brand Book, logotipos, mascote, identidade, campanhas históricas, franquias, banco de imagens e templates, gerenciada pela franqueadora e preparada para o Marketing Studio. Fontes: catálogo `Boi_Delivery_Catalogo_Ativos_v1.2.json` (247 registros, 3 pacotes) e Brand Book 1.1.

## Diagnóstico (fatos verificados nos arquivos recebidos)
- Recebidos: pacote principal (68 registros) e acervo (160 registros). **Não recebido:** `Boi_Delivery_Materiais_Franquias_v1.2.zip` (19 registros: proposta em PDF/PPTX e 16 lâminas).
- 227 de 228 arquivos conferem byte a byte pelo SHA-256; 1 `LEIA-ME.md` do acervo não tem origem no catálogo.
- No acervo, o `path` do catálogo não existe no ZIP (o ZIP usa "Boi Delivery <mês>/…"); a ligação correta é pelo campo `source`, sempre validada pelo SHA-256.
- 15 arquivos aparecem duplicados (mesmo conteúdo em duas categorias): guardados uma vez e ligados a vários registros.
- 685 MB no catálogo; o maior arquivo tem 78 MB (< limite de 100 MB do bucket).

## Decisões
1. **Rotas** `/portal/brand-kit` e `/admin/brand-kit` (o portal usa os prefixos `/portal` e `/admin`; "/marketing/brand-kit" não existe). Item "Brand Kit" no grupo Marketing dos dois menus.
2. **Banco** (`20261221100000_brand_kit.sql`): `brand_kit_categories` (com subcategorias de banco de imagens e templates), `brand_kit_assets` (campos do pedido + `catalog_id` para idempotência e `metadata`), `brand_kit_asset_versions`, `brand_kit_activity_logs`. Convive com o Brand Kit do Studio (`brand_kit_versions`), que é configuração do editor e não foi alterado.
3. **Permissões:** edição = `content.edit`; aprovar, liberar, arquivar, excluir e marcar referência de IA = `content.publish`, só por RPC (colunas protegidas por grant). Visibilidade `hidden` / `franchisor` / `franchisees`; o franqueado só lê ativos aprovados (ou referência histórica / em desenvolvimento) liberados para a rede. Aplicado em RLS e Storage, não só na interface.
4. **Storage** privado `brand-kit`: `files/{sha256}/{arquivo}` e `thumbs/{sha256}.webp`; URLs assinadas; originais sem recompressão; miniaturas WebP de 640 px geradas no envio. Downloads entram em `download_events`.
5. **Importador no navegador** (aba "Importar catálogo" do painel): lê o JSON e os ZIPs sem descompactar tudo, confere caminho/`source` e SHA-256, mostra prévia (pacote ausente, duplicatas, divergências), envia em lotes, registra, reutiliza arquivos idênticos e gera relatório. Usa a sessão do próprio admin (RLS): **nenhuma chave de serviço é necessária**. Idempotente por `catalog_id` + SHA (mesmo SHA = ignora; SHA novo = nova versão). Itens importados entram **ocultos e em revisão**; "Liberar conforme o catálogo" aplica o status e o acesso sugeridos (históricos como referência histórica; materiais técnicos ficam em revisão).
6. **Interface** (DAM + editorial): cabeçalho com logo e mascote oficiais, acesso rápido, 9 abas com contadores, cartão padrão de ativo, visualizador com navegação (setas) e tela cheia, seletor de fundo (só visualização), filtros de campanhas (linha, mês, formato, busca), grade/lista, seleção múltipla com ZIP montado no navegador, estados "em desenvolvimento" sem conteúdo inventado (character sheet, grafismos vetoriais, banco de imagens, templates). Cores publicitárias são tratadas como aproximadas e sem CMYK definitivo.
7. **Studio:** RPC `brand_kit_ai_references` + `src/lib/brandKitReferences.ts` (referências aprovadas e marcadas pela franqueadora; regras de consistência). Sem dependência do Studio, que segue "Em breve".

## Pastas, download e ações em lote (acrescentado em 13/12/2026)
- **Aba "Pastas":** explorador com trilha, busca em todas as pastas e as mesmas ações dos demais blocos. Pastas virtuais, sem tabela nova: vêm do campo `metadata.folder` (definido no painel; use `/` para subpastas) ou do caminho de origem do catálogo. O acervo histórico vira **Posts**, organizado por mês; há também Logotipos (Logo Dark/Light/Ícone), Mascote, Brand Book (Páginas), Identidade visual, Franquias, Digital e Documentação. Arquivos sem caminho caem na pasta da categoria.
- **Download:** botão "Baixar" com texto em cada cartão, "Baixar todos (N)" por seção (ZIP montado no navegador, limite de 80 arquivos ou 200 MB) e botão na lista do painel.
- **Seleção em lote:** "Selecionar todos (N)" e "Limpar seleção" na vitrine (baixar em ZIP) e no painel (checkbox da página e "Selecionar todos os filtrados": aprovar/liberar, arquivar, referência de IA).

## Fora do que foi entregue / pendente
- Materiais de franquias: aguardam o ZIP `Materiais_Franquias` (a aba mostra estado vazio; o importador reporta os 19 itens como sem arquivo).
- Página de documentação da fase 7 de performance (paginação do servidor): a listagem lê os metadados por completo (centenas de linhas, em cache de 5 min) e só as miniaturas da página; cresce bem até alguns milhares de ativos.
- Upload com retomada de partes (resumable) não foi implementado; há progresso, validação, tratamento de falha e repetição segura (idempotente).

## Rollback
Migration aditiva (tabelas, bucket e funções novos; ampliou o `check` de `download_events`). Reverter a interface é `git revert`; o Storage pode ser esvaziado pelo painel.
