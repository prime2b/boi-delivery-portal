# Progresso

## Pré-P0 — preparação do ambiente (10/12/2026)
- [x] Documentos de especificação copiados (CLAUDE.md, README.md, docs/PRD.md v1.4, docs/DESIGN_SYSTEM.md).
- [x] Inventário CSV e pré-visualizações de referências organizados em `references/`.
- [x] Site oficial inspecionado em Chromium (Inter + Nunito via Google Fonts; ver relatório da sessão). Registro formal em `docs/decisions/` fica para a P0.
- [x] Repositório privado `prime2b/boi-delivery-portal` criado pelo responsável e vinculado à sessão.
- [x] PNG originais dos logotipos/ícone recebidos e versionados (10/12/2026).
- [x] ZIP original recebido e extraído; 77/77 hashes conferem; 19 selecionadas versionadas em `references/marketing/selecionadas/`.
- [x] Esqueleto de diretórios conforme PRD §8 criado (sem código, sem dependências instaladas; stack a validar na P0).

## P0 — Produto e design (autorizada em 10/12/2026)
Branch `claude/p0`. Resumo, verificações, riscos, rollback e checklist em `docs/p0/README.md`.
- [x] Inventário de marca com o site renderizado e os ativos originais (`docs/p0/inventario-de-marca.md`, ADR-0001)
- [x] Tokens provisórios + contraste WCAG calculado (ADR-0002, `docs/p0/contraste.md`)
- [x] Protótipo navegável em `prototype/` + HTML único em `docs/p0/prototipo/index.html`
- [x] Capturas 360/768/1024/1440 (72 telas) + axe: 0 violações, 0 rolagem horizontal
- [x] Arquitetura (`docs/architecture.md`), ERD (`docs/p0/erd.md`), ADR-0003 (stack) e ADR-0004 (spikes)
- [x] Backlog P1–P9 (`docs/p0/backlog.md`)
- [x] **P0 aprovada pelo responsável** em 10/12/2026 (login revisado: imagem full em coluna, sem divisão ondulada)

## P1 — Fundação (autorizada em 10/12/2026)
Plano e critérios: `docs/p1/plano.md`. Ambiente: Supabase local (sem nuvem, sem custo).

- [x] Supabase local + 5 migrations (identidade, RLS, convites, notificações, banners, diretório)
- [x] Edge Function `invite-member` (sem dependências) + RPCs de vínculo com anti-elevação
- [x] App React: auth (login, convite, recuperação, MFA), portal (home, notificações, perfil, equipe) e painel (visão geral, franquias, territórios, usuários, banners, auditoria)
- [x] Testes: unit 7/7 · pgTAP 45/45 · API 16/16 · E2E 18/18 (axe 0 violações em 15 telas)
- [x] CI (`.github/workflows/ci.yml`) e guia `docs/desenvolvimento.md`
- [x] **P1 aprovada pelo responsável** em 10/12/2026
- [x] Projeto Supabase em nuvem `boi-delivery-portal-dev` (sa-east-1) criado com autorização; migrations, Auth, função e paridade de segurança verificados (`docs/p1/nuvem.md`)
- [x] Grants determinísticos (migration `harden_grants`) após achado de privilégios padrão na nuvem
- [x] SMTP Hostinger configurado; front de homologação na Netlify (https://boi-delivery-portal-hml.netlify.app); convite do primeiro superadmin enviado
- [x] Primeiro superadmin cadastrado pelo responsável em 10/12/2026 (aceite + MFA; informado pelo responsável, não verificado no banco após a revogação do token)

## P2 — Conteúdo e relacionamento (autorizada em 10/12/2026)
Branch `claude/p2`. Resultado: `docs/p2/README.md`. Decisões provisórias: ADR-0006.
- [x] 4 migrations: Documentos, Marketing, Boi Conecta (com pg_cron), Atendimento; favoritos e fan-out de notificações
- [x] Portal e painel dos quatro módulos
- [x] Testes: pgTAP 122/122 · unit + API 34/34 · E2E P2 12/12 · regressão E2E P1 18/18 (axe sem violações)
- [x] **P2 aprovada pelo responsável** em 10/12/2026, incluindo as decisões provisórias do ADR-0006
- [x] P2 na homologação: 5 migrations aplicadas na nuvem (inclui `function_grants`), paridade de segurança local × nuvem idêntica, pg_cron executando; front publicado via branch `claude/p1`

## P3 — Educação e jornada (autorizada em 10/12/2026)
Branch `claude/p3`. Resultado: `docs/p3/README.md`. Decisões provisórias: ADR-0007.
- [x] 2 migrations: Boi Ensina (cursos, aulas, progresso, avaliações versionadas, certificados) e Onboarding (modelos versionados, atribuição, evidências, status derivado)
- [x] Portal (catálogo, aula, avaliação, certificado, jornada, cards na home) e painel (cursos, conteúdo, avaliação, relatório, modelos, atribuição, validação)
- [x] Correção: datas sem hora exibidas um dia antes (`fmtDate`/`todaySP`), defeito herdado da P1/P2
- [x] Testes: pgTAP 183/183 · unit + API 46/46 · E2E P3 15/15 · regressão E2E P2 12/12 e P1 18/18 (axe sem violações)
- [x] **P3 aprovada pelo responsável** em 11/12/2026, incluindo as decisões do ADR-0007
- [x] P3 na homologação: 2 migrations aplicadas na nuvem, paridade de segurança local × nuvem idêntica (14/14), limite global de upload elevado para 500 MB; front publicado via branch `claude/p1`

## P4 — Boi IA (autorizada em 11/12/2026)
Branch `claude/p4`. Resultado: `docs/p4/README.md`. Decisões provisórias: ADR-0008.
- [x] 2 migrations: `boi_ia` (pgvector, trechos com ACL pela visibilidade da fonte, conversas privadas, uso, orçamento e limite diário atômicos, gatilhos de revogação, retenção via pg_cron) e `boi_ia_eval` (busca de avaliação só para o servidor)
- [x] Edge Functions `ai-chat` (SSE, citações, sem fonte sem chamar o modelo, parar, modo avaliação) e `ai-index` (revalida permissão e versão vigente); adaptador OpenAI sem SDK
- [x] Portal `/portal/ia` com abertura contextual (documento, curso, aula) e painel `/admin/ia` (configuração, artigos, índice com pdf.js no navegador, uso e custos, testes)
- [x] Testes com provedor falso **somente em teste**: pgTAP 224/224 · unit + API 63/63 · E2E P4 13/13 · regressão E2E P1 18/18, P2 12/12, P3 15/15 (axe sem violações)
- [x] **P4 aprovada pelo responsável** em 11/12/2026
- [x] Autorização de custo da OpenAI (chave em Secrets, modelo e preços) e validação com o modelo real
- [x] P4 na homologação (11/12/2026, autorizada): 2 migrations aplicadas na nuvem (`boi_ia`, `boi_ia_eval`; pgvector 0.8.2, pg_cron `boi-ia-retencao`), paridade de segurança local × nuvem idêntica (14/14), Edge Functions `ai-chat` e `ai-index` v1 ativas, front publicado via branch `claude/p1`. Boi IA **desligado**; smoke: funções e RPCs recusam anônimo, worker do pdf.js servido como JavaScript
- [x] Secret `OPENAI_API_KEY` cadastrado pelo responsável no projeto da homologação (conferido pelo nome, sem ler o valor)
- [x] Boi IA ligado na homologação em 11/12/2026, com uso pago autorizado: modelo `gpt-5.4-mini` escolhido pelo responsável; preços da página oficial (https://developers.openai.com/api/docs/pricing): US$ 0,75 de entrada e US$ 4,50 de saída por 1M tokens, embeddings US$ 0,02; orçamento US$ 30/mês e 40 perguntas por usuário por dia. Alteração feita via Management API, por isso a auditoria registra `updated_by` vazio
- [x] Validação com o modelo real na homologação (11/12/2026): 10/10 passos com dados fictícios `[TESTE P4]` (removidos ao final). Inclui PDF indexado pelo navegador, citação com versão e página, injeção na fonte e na pergunta, pergunta sem fonte e isolamento entre franquias. Custo total US$ 0,0032. Correção: o prompt não cita fontes quando não encontra a resposta (`ai-chat` republicada). Ver `docs/p4/validacao-hml.md`
- [ ] Depois de publicar o conteúdo oficial: indexar, rodar casos sem resposta e ajustar o limiar de similaridade se preciso


## P5 — Marketing Studio (autorizada em 11/12/2026)
Branch `claude/p5`. Resultado: `docs/p5/README.md`. Decisões: ADR-0009.
- [x] 4 migrations: `studio` (Brand Kit e templates versionados, projetos, versões com hash, aprovações, exportações, ativos, configurações, reserva atômica de orçamento e limite diário), `studio_can_create`, `studio_layers` e `studio_expire_on_reserve`
- [x] Edge Functions `studio-generate` (Nano Banana 3 pela Interactions API, adaptador sem SDK), `studio-layers` (separação em camadas, em segundo plano) e `studio-export` (render no servidor com resvg-wasm, PNG/JPG, URL assinada)
- [x] Portal `/portal/studio` (projetos, editor, template, criação livre, IA) e painel `/admin/studio` (Brand Kit, templates, IA visual, aprovações); "Abrir no Studio" na campanha
- [x] Testes com provedor falso **somente em teste**: pgTAP 301/301 · unit 33/33 · API 71/71 · E2E P5 13/13 (11 telas) · regressão E2E P1 18/18, P2 12/12, P3 15/15, P4 13/13 (axe sem violações)
- [x] Fora desta rodada (decisão do responsável no gate, 11/12/2026): QR Code, dimensões personalizadas e briefing estruturado ficam como melhoria posterior
- [x] Chave Gemini criada e cadastrada pelo responsável em Secrets da homologação (conferido pelo nome, sem ler o valor), com uso pago autorizado
- [x] Separação de imagem em camadas com IA, a pedido do responsável (a rede não tem PSDs)
- [x] Homologação (11/12/2026): 3 migrations do Studio aplicadas via `scripts/cloud-migrate.mjs`; paridade de segurança local × nuvem idêntica (14/14). IA visual desligada por padrão
- [x] Homologação (11/12/2026, autorizada): Edge Functions `studio-export`, `studio-generate` e `studio-layers` publicadas; front publicado via `claude/p1`
- [x] Validação sem IA na homologação: 6/6 (fluxo de aprovação, prévia e exportação renderizadas na nuvem em 7,9 s e 5,8 s, isolamento), custo zero. Ver `docs/p5/validacao-hml.md`
- [x] Validação com IA bloqueada pelo Google: chave sem faturamento (Free Tier, cota zero para o Nano Banana 3). Falhas registradas sem custo; mensagem ao usuário corrigida para português acionável
- [x] Faturamento ativado pelo responsável; validação com o Nano Banana 3 real em 3 rodadas. Defeitos achados e corrigidos: memória na separação (`56436b7`), CPU do render (`4436bb4`, limite de carga decidido pelo responsável, ADR-0009) e reserva órfã (`b924a74`). Rodada 3: **8/8**. Custo total registrado US$ 0,87
- [ ] Conferir a fatura do Google (esperado ≤ ~US$ 1,01)
- [x] **Aprovado pelo responsável em 11/12/2026.** Limite de carga do render no Supabase aceito (ADR-0009)

## P6 — Mapa de oportunidades (autorizada em 11/12/2026)
Branch `claude/p6`. Plano: `docs/p6/plano.md`. Decisões: ADR-0010. Resultado: `docs/p6/README.md`.
- [x] Migration `mapa`: área do território (centro e raio), configuração com preços/orçamento/limite diário, categorias, uso com reserva atômica, lugares vistos (só IDs), favoritos, notas e listas de visitas
- [x] Edge Function `places` (adaptador Google Places API (New) sem SDK): busca, ficha e roteiro de abordagem pelo Boi IA; escopo conferido com o JWT antes de qualquer custo
- [x] Portal `/portal/oportunidades` e painel (`/admin/mapa`, área em `/admin/territorios`)
- [x] Testes: pgTAP 62/62 · API 8/8 · unit 3/3 · E2E P6 9/9 (9 telas, axe sem violações, 360 px sem rolagem) — provedores falsos
- [x] Custo do Google autorizado (o responsável criou o projeto com faturamento e as chaves). Validação real na homologação: **7/7** depois de corrigir a CSP (`0e06d0d`); cerca de US$ 0,13 por execução; mapa deixado desligado
- [x] Homologação com o mapa desligado: migrations, função `places`, front, paridade 14/14 e roteiro 13/13 (`docs/p6/validacao-hml.md`)
- [x] **Aprovado pelo responsável em 12/12/2026.**
- [x] Orçamento diário da rede (pedido do responsável: US$ 2 por dia): migration `mapa_orcamento_diario`, campo no painel, pgTAP 411/411. Mapa ligado na homologação com teto diário de US$ 2

## P7 — Sugestões (autorizada em 11/12/2026, em paralelo à P6)
Branch `claude/p6` (commits próprios). Plano: `docs/p7/plano.md`. Resultado: `docs/p7/README.md`.
- [x] Migration `sugestoes`: categorias, sugestões privadas (prioridade e responsável internos por grant de coluna), mensagens, eventos, anexos em bucket privado, permissão `suggestions.manage` (superadmin e gestor) e notificações
- [x] Portal `/portal/sugestoes` (enviar, acompanhar, complementar) e painel `/admin/sugestoes` (fila, triagem, status com justificativa, categorias)
- [x] Testes: pgTAP 47/47 · API 4/4 · E2E P7 8/8 (7 telas, axe sem violações, 360 px sem rolagem)
- [x] Homologação: migration, front e roteiro (`docs/p6/validacao-hml.md`)
- [x] **Aprovado pelo responsável em 12/12/2026.**

## P8 — Automação editorial (autorizada em 12/12/2026)
Branch `claude/p8`. Plano: `docs/p8/plano.md`. Decisões: ADR-0011. Resultado: `docs/p8/README.md`.
- [x] Migration `automacao`: configurações por tipo (desligadas por padrão), tarefas com chave única por janela, tentativas, orçamento mensal, aprovação por hash de campanhas geradas, agendador pg_cron + pg_net com segredo no Vault
- [x] Edge Function `editorial-worker`: claim com lease, reserva de orçamento, JSON estruturado, validação de campos proibidos e similaridade, retentativas limitadas, peças renderizadas a partir de templates oficiais
- [x] Painel: aba "Automação" no Boi Conecta e no Marketing; revisão humana de campanha gerada (aprovar versão, pedir ajustes, rejeitar, reenviar)
- [x] Testes: pgTAP 71/71 (482/482 no total) · API 7/7 · unit 21/21 · E2E P8 6/6 (6 telas, axe sem violações, 360 px sem rolagem) — provedor falso
- [x] Homologação com a automação desligada (autorizada em 12/12/2026): migration, segredo no Vault e nos Secrets, função `editorial-worker`, front e paridade 14/14
- [x] **Aprovado pelo responsável em 12/12/2026.**

## P9 — Homologação final e release (autorizada em 12/12/2026; **aprovada pelo responsável, com autorização de lançamento, em 13/12/2026**)
Branch `claude/p9`. Plano: `docs/p9/plano.md`. Defeitos: `docs/p9/defeitos.md`.
- [x] Bloco A — Relatórios (`/admin/relatorios`, permissão `reports.view`), Configurações (`/admin/configuracoes` + função `platform-health`), registro de downloads, busca global no cabeçalho (`global_search`, RLS do usuário), preferências de notificação no perfil e histórico de entrega (`/admin/notificacoes`), manifesto do PWA (sem service worker)
- [x] Testes do Bloco A: pgTAP 41/41 (523/523 no total, base zerada) · API 8/8 (vitest 155/155) · E2E P9 8/8 (10 telas, axe sem violações, 360 px sem rolagem)
- [x] Regressão na base zerada: pgTAP 523/523 · vitest 157/157 · E2E P1–P9 todos ok (92 passos, 88 telas com axe sem violações)
- [x] Homologação: 5 migrations (inclui 97 índices de FK), função `platform-health`, front, paridade 14/14, roteiro 8/8 (`docs/p9/validacao-hml.md`)
- [x] Revisão de segurança (`docs/p9/seguranca.md`), mapa LGPD (`docs/p9/lgpd.md`), runbook (`docs/runbook.md`)
- [x] Lighthouse na homologação (`docs/p9/lighthouse-hml.json`): acessibilidade e boas práticas 100 em todas; desempenho 99–100, login mobile 88 (D6–D9 corrigidos)
- [x] Telas sob demanda (D11): bundle inicial 938 → 790 KB; regressão E2E P1–P9 completa: 102 passos, 0 problemas de a11y/overflow
- [x] Preço zerado não conta como definido (D10): migration `20261218150000` aplicada na homologação, paridade 14/14
- [x] Acessibilidade 768/1024 e teclado (`tests/e2e/p9-a11y.cjs`): 68 telas (portal e painel) sem violações do axe nem rolagem; fluxo só com teclado (login, pular para o conteúdo, busca, documento, preferência) ok após corrigir D12
- [x] Custos (`docs/p9/custos.md`): consumo real ≈ US$ 1,14 na homologação; projeção e tetos
- [x] Backup e restauração (`docs/p9/backup.md`): homologação com backup diário (3 concluídos), sem PITR; restauração local com diferença zero (122 tabelas, 2.857 linhas), E2E P1 e P9 ok sobre a base restaurada
- [x] Base zerada de novo: pgTAP 524/524 · unit 59/59 · lint e typecheck limpos
- [x] Bloco C, itens 1 a 3 autorizados em 12/12/2026: produção criada e publicada (`docs/p9/producao.md`): Supabase `khhjhhorzcmjbdzfbjsi` (29 migrations, paridade 14/14, módulos desligados, 9 funções) e https://boi-delivery-portal.netlify.app; script de cópia do Storage
- [x] PITR: não contratar (decisão do responsável)
- [x] Menu do painel redesenhado a pedido do responsável (`docs/decisions/ADR-0012-menu-do-painel.md`): 5 grupos que abrem um por vez (o da página atual abre sozinho), sem barra de rolagem a 1366×640, 1920×1080 e 390 px; recolhido vira ícones com submenu. Verificação: `tests/e2e/p9-menu.cjs` 8/8 (axe 0), regressão E2E P1–P9 completa e varredura 768/1024 (68 telas) sem problemas. Publicado na homologação e, com autorização do responsável, na produção (13/12/2026, commit `07e14f9`).
- [x] Decisões do Bloco C em 13/12/2026 (`docs/p9/producao.md`): preço do Studio gravado (US$ 0,062), LGPD decidida e página `/privacidade`, piloto: franquia "Boi Delivery | Catanduva" cadastrada em produção (sem titular nem convite por ora), domínio franqueado.boidelivery.com.br como última etapa (passos prontos; falta DNS)
- [x] Dados de demonstração [DEMO] em Catanduva (produção), pedidos pelo responsável: todos os módulos sem serviço pago; remoção por `scripts/demo-catanduva.mjs --remove` (`docs/p9/producao.md`)
- [x] Mapa e Boi IA ligados em produção, com os preços e tetos da homologação (autorizado em 13/12/2026); Studio e automação seguem desligados
- [x] Base do Boi IA: 3 artigos com os manuais e a documentação oficial de boidelivery.com.br (falta clicar em "Indexar pendentes" em `/admin/ia`); site de captação de franquias não importado (`docs/p9/producao.md`)
- [x] Todos os serviços do portal ligados em produção (Mapa, Boi IA, Studio e a automação editorial do Conecta e do Marketing), com tetos que somam US$ 132/mês (autorizado em 13/12/2026)
- [x] Testes reais dos provedores em produção (Boi IA, Mapa e as duas automações) e Boi IA com tom natural e sem fontes na tela (`docs/p9/producao.md`)
- [x] Dados de demonstração removidos de produção e conferidos (13/12/2026); a franquia de Catanduva fica sem titular e sem território até o lançamento
- [x] Cadastro de franquias completo e premium a pedido do responsável (`docs/decisions/ADR-0013-cadastro-de-franquias.md`): assistente em 4 etapas com ficha viva, dados cadastrais validados no banco (CNPJ), criação atômica franquia + territórios, convite do titular e jornada, ficha da franquia e lista com indicadores. Corrigido de passagem um defeito da automação editorial para horários depois das 21h (`20261219110000`). Publicado em homologação e, com autorização do responsável, em produção (13/12/2026, commit `90dc739`). Verificação: pgTAP 561, API e unit 173, E2E P1–P9 + menu + franquias 14/14 + varredura 768/1024 em 70 telas, todos verdes (uma violação intermitente de tamanho de alvo nos rádios de audiência do curso, P3, apareceu uma vez e não se repetiu)
- [x] Descartados pelo responsável em 13/12/2026 (riscos aceitos em `docs/p9/producao.md`): rotinas de retenção da LGPD (exceto Boi IA), antivírus nos arquivos, teste de restauração na nuvem e cópia agendada do Storage
- [x] Galeria de criativos, Solicitação de material e Marketing Studio "Em breve" (13/12/2026, `docs/decisions/ADR-0014-galeria-solicitacoes-studio-em-breve.md`): migration `20261220100000`, pgTAP 11 (630 testes no total), E2E `p9-galeria.cjs` 16/16, regressão P1–P9, menu e franquias verdes. **Publicado em homologação e produção em 13/12/2026** (autorizado): migration `20261220100000` aplicada nos dois (paridade 14/14), site de produção por cópia limpa do commit `6893e51` junto com o Brand Book 1.1 (tokens `#791215`/`#FED03C`). Produção sem itens na galeria e sem pedidos; Studio segue ligado só no backend.
- [x] Aviso de privacidade (`/privacidade`) confirmado pelo jurídico da franqueadora (informado pelo responsável); razão social, CNPJ e endereço da controladora (Boi Delivery Franchising LTDA) incluídos no aviso.
- [x] Brand Kit (Marketing) implementado e validado com os arquivos oficiais (`docs/decisions/ADR-0015-brand-kit.md`): migration `20261221100000`, pgTAP 12, E2E `p9-brandkit.cjs` 13/13 com importação real (227 arquivos conferidos por SHA-256, 233 registros, 15 duplicatas reaproveitadas, idempotente). **Publicado em homologação e produção em 13/12/2026** (autorizado): migration `20261221100000` aplicada nos dois (paridade 14/14), site de produção por cópia limpa do commit `7aebe32`. Produção com 25 categorias e 0 ativos: a importação dos ZIPs é feita pelo painel (`/admin/brand-kit`). Pendente: ZIP `Materiais_Franquias` não recebido.
- [x] **Gate da P9 aprovado e lançamento autorizado pelo responsável em 13/12/2026** (`docs/p9/gate.md`). Sem ressalvas informadas; pendências operacionais seguem listadas no dossiê (seção 4).
- [ ] Pendente: completar a ficha e o território de Catanduva, Brand Kit, revisão dos contratos dos provedores (OpenAI e Google; o aviso de privacidade já foi confirmado pelo jurídico), domínio oficial como última etapa, convite ao titular e autorização formal de lançamento. Projeto descartável de restauração ainda existe (apagar)

- 13/12/2026 · Contrato da franquia no cadastro (ADR-0016): upload no assistente e na ficha, versões, bucket privado `franchise-contracts`. Testado localmente (pgTAP, E2E). **Em produção desde 13/12/2026** (migration `20261222100000` aplicada com autorização; bucket privado, sem acesso anônimo). Leitura automática do contrato no cadastro incluída.
