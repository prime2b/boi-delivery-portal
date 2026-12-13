# ADR-0014 — Galeria de criativos, Solicitação de material e Marketing Studio "Em breve"

**Data:** 13/12/2026 · **Status:** implementado na `claude/p9`; publicação depende de autorização (inclui migration).
**Pedido do responsável:** área de galeria de artes, criativos e vídeos feitos pela franqueadora para as franquias usarem; área para solicitar artes/material de marketing; Marketing Studio desabilitado, com o nome e a tag "Em breve".

## Decisões
1. **Galeria é um acervo de arquivos individuais**, separado da Central de Marketing (que continua sendo campanhas com peças, vigência e instruções). Itens: imagem, vídeo (com capa opcional) ou documento (PDF, PowerPoint, ZIP), com categoria, formato, até 8 etiquetas e descrição/como usar.
2. **Mesmas regras de conteúdo oficial:** o item nasce rascunho (`content.edit`), só `content.publish` publica (RPC `publish_gallery_item`, exige audiência), audiência por toda a rede, região, franquia ou papel (`content_audiences`), Storage privado (`gallery`) com download por URL assinada de 60 s e registro em `download_events` (entra nos relatórios). Favoritos reaproveitados. Selo "Novo" por 7 dias. Sem IA, sem autopublicação.
3. **Solicitação de material** (`material_requests`): qualquer membro ativo da franquia pede (tipo, título, descrição, formato/canal, prazo, referências). A franqueadora (permissão nova `material_requests.manage`: superadmin, gestor, marketing) atende numa fila ordenada por prazo. Status: nova → em análise ↔ aguardando informações → em produção → entregue; recusada (com motivo) e cancelada (só pela franquia, antes da produção). Entregar exige ao menos um arquivo de entrega. Conversa com notas internas invisíveis à franquia. Notificações para os dois lados. Toda mudança passa por RPC (`create_material_request`, `post_material_message`, `change_material_request_status`, `add_material_request_file`); tabelas só leitura para o cliente.
4. **Isolamento:** a franquia só enxerga pedidos e arquivos da própria franquia com vínculo ativo (revogação corta o acesso); acesso cruzado testado por tabela, RPC e Storage (pgTAP 11 e E2E).
5. **Marketing Studio "Em breve":** nome mantido no menu (portal e painel) com a tag, sem link e fora da ordem de foco; as rotas `/portal/studio*` e `/admin/studio*` mostram o aviso com atalhos para a galeria e as solicitações. Os atalhos "Personalizar no Studio" e "Aprovações Studio" saíram da interface. **O código e o backend do Studio foram preservados** (funções, tabelas, testes de API/unit/pgTAP); para religar, basta restaurar as rotas e o item do menu. O roteiro E2E da P5 só roda com `STUDIO_UI=1`.

## Fora do escopo / riscos
- Sem verificação de vírus (decisão anterior do responsável): os arquivos mostram "verificação não configurada".
- O tipo do arquivo é validado pelo tipo informado no envio e pelo bucket; não há inspeção do conteúdo.
- Em produção, o backend do Studio continua ligado nas Configurações (só a interface foi desligada). Desligar o módulo lá é uma mudança de configuração de produção e precisa de autorização.
- Download de vídeo grande usa o limite de 100 MB por arquivo do bucket.

## Rollback
Migration aditiva (`20261220100000_galeria_e_solicitacoes.sql`): tabelas, buckets e funções novos; ampliou os `check` de `content_audiences`, `favorites` e `download_events`. Reverter a interface é um `git revert`; as tabelas novas podem ficar sem uso.
