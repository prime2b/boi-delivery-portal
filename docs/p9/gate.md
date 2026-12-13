# P9 — Dossiê do gate (homologação final e lançamento)

**Preparado em 13/12/2026 · branch `claude/p9` (último commit publicado em produção: `5e168b4`).**
Gate do PRD (§10): zero defeitos críticos/altos pendentes, fluxos essenciais aprovados e **autorização explícita de lançamento**. Este documento reúne as evidências; a decisão é do responsável.

## 1. Critérios do gate
| Critério | Situação | Evidência |
|---|---|---|
| Zero defeitos críticos e altos em aberto | Atendido | `docs/p9/defeitos.md`: D1–D12 corrigidos; nenhum crítico/alto |
| Fluxos essenciais aprovados | Atendido (testes automatizados) | Seção 2 |
| Segurança (acesso cruzado por tabela, RPC e Storage) | Atendido | `docs/p9/seguranca.md`; pgTAP 05/10/11/12; E2E de galeria e Brand Kit |
| Acessibilidade | Atendido | axe sem violações em 82 telas (768/1024), 390 px sem rolagem horizontal nas telas novas |
| Backup e rollback documentados | Atendido, com limites | `docs/p9/backup.md`, `docs/runbook.md` (sem PITR e sem teste de restauração em nuvem, por decisão) |
| **Autorização explícita de lançamento** | **Concedida em 13/12/2026** | Seção 7 |

## 2. Testes (última rodada, 13/12/2026)
- **Banco (pgTAP):** 12 arquivos, 674 testes. Um teste da automação editorial (08, nº 26) falha apenas dentro da janela das 9h às 12h (Brasília); fora dela passou. Não toca código alterado hoje; correção do teste fica como débito.
- **API e unitários (Vitest):** 173/173.
- **Navegador (Playwright + axe):** fluxo principal 18/18, P2–P8 verdes, P9 8/8, menu 8/8, franquias 14/14, galeria e solicitações 16/16, Brand Kit com os arquivos oficiais reais 14/14 (importação de 227 arquivos conferidos por SHA-256, 233 registros, idempotente), download/pastas 10/10, versão nova com aba aberta e resiliência 100%.
- **Tipos e lint:** sem erros.

## 3. Produção (`boi-delivery-portal.netlify.app`, Supabase `khhjhhorzcmjbdzfbjsi`)
- Paridade de segurança entre homologação e produção: 14/14. Migrations aplicadas até `20261221100000`.
- Deploys por cópia limpa do repositório (sem `.env`); bundle sem `service_role` e apontando só para produção; tabelas novas recusam acesso anônimo.
- Módulos ligados (autorizado): Mapa, Boi IA, automação editorial (Conecta seg/qua/sex 09:00; Marketing ter/qui 09:00; só rascunhos), com tetos que somam US$ 132/mês. Studio: interface "Em breve".
- Brand Kit importado (233 registros, 404 arquivos); 209 liberados à rede, 15 só à franqueadora, 6 "em desenvolvimento", 2 em revisão.

## 4. O que NÃO está pronto (não bloqueia o código, bloqueia ou condiciona o lançamento)
1. Domínio oficial `franqueado.boidelivery.com.br` (DNS no Cloudflare, chave do mapa, URLs de autenticação, novo deploy).
2. Franquia de Catanduva: ficha incompleta, sem território, sem e-mail do titular; convite **não enviado** por decisão.
3. Contratos com OpenAI e Google (jurídico); o aviso de privacidade já foi confirmado.
4. Conteúdo real: documentos oficiais, cursos, jornada de onboarding (estado em produção não verificado) e o pacote `Materiais_Franquias` (19 itens).
5. Rascunhos de teste nas filas das automações (4) e 2 arquivos técnicos do Brand Kit em revisão.
6. Verificação manual em produção, logado, das telas novas (não feita por mim).

## 5. Riscos aceitos pelo responsável
Antivírus de arquivos não configurado · sem teste de restauração em nuvem · sem cópia agendada do Storage · sem PITR (restauração pelo backup diário, perda de até 24 h) · retenção da LGPD aplicada só ao Boi IA (180 dias).

## 6. Rollback
- **Site:** republicar o deploy anterior na Netlify (um clique) ou `git revert` + novo deploy por cópia limpa. As telas novas ficam atrás de rotas próprias.
- **Banco:** migrations do dia são aditivas (galeria/solicitações `20261220100000`, Brand Kit `20261221100000`); reverter a interface não exige desfazê-las.
- **Dados:** backup diário do Supabase; Brand Kit pode ser esvaziado pelo painel e reimportado (importação idempotente).
- **Custos:** cada módulo pago tem teto e chave de desligar em `/admin/configuracoes`.

## 7. Aprovação
- [x] **"Aprovo a fase 9 e autorizo o lançamento em produção"** — declaração escrita do responsável na conversa de desenvolvimento, em 13/12/2026 (dada três vezes: por escolha explícita, por mensagem própria e reafirmada com "em produção").
- Ressalvas informadas pelo responsável: nenhuma. As pendências da seção 4 continuam abertas e não foram dispensadas: domínio oficial, ficha e convite da franquia de Catanduva (o convite só sai por decisão e comando do responsável), contratos com OpenAI e Google, conteúdo real e o pacote `Materiais_Franquias`.
- Esta aprovação não executa nenhuma ação: não envia convites, não muda o domínio e não altera configurações de produção. Cada uma dessas ações continua exigindo pedido próprio.
