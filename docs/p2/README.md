# P2 — Conteúdo e relacionamento: resultado para aprovação (gate)

**Data:** 10/12/2026 · **Branch:** `claude/p2` · **Ambiente:** Supabase local. A homologação (Netlify/Supabase em nuvem) **não** recebeu a P2: sobe após a aprovação.

## Entregue

| Módulo | Portal (franqueado) | Painel (franqueadora) |
|---|---|---|
| **Documentos (FR-03)** | Biblioteca por categoria, busca e favoritos; sempre a versão vigente; alerta de leitura obrigatória pendente; confirmação por versão; download por URL assinada de 60 s | Criar documento, enviar versões imutáveis (PDF, imagens, Office até 50 MB), vigência, "exigir leitura", audiência, publicar a versão vigente, arquivar, contagem real de leituras × audiência |
| **Marketing (FR-04)** | Catálogo B2C/B2B/institucional com capas, favoritos; página da campanha com peças (prévia e download privado), objetivo, instruções e legendas com "copiar" | Criar campanha, vigência, audiência, peças (até 100 MB), publicar e arquivar |
| **Boi Conecta (FR-08)** | Feed oficial na home e na página do Conecta, fixados primeiro, leitura obrigatória com confirmação por versão; sem curtidas, comentários ou posts de franqueados | Rascunho (cada salvamento é uma versão imutável) → revisão → aprovação humana da versão → publicar agora ou agendar (Brasília); editar invalida a aprovação; a versão no ar continua visível durante a revisão de uma nova; fixar, arquivar e ver leituras |
| **Atendimento (FR-07)** | Abrir chamado (categoria, departamento, prioridade), timeline, anexos, reabrir em até 7 dias, encerrar e avaliar de 1 a 5 | Fila com filtros, alerta de atrasados, SLA de primeira resposta e resolução, nota interna invisível ao solicitante, atribuição, mudança de status, equipe por departamento |
| **Notificações (FR-12)** | Novo comunicado, leitura obrigatória, documento novo/atualizado, nova campanha, resposta e status de chamado | Novo chamado e mensagens para a equipe do departamento; atribuição |

## Verificações executadas (resultados reais)

| Comando | Resultado |
|---|---|
| `npm run typecheck` · `npm run lint` · `npm run build` | sem erros · build ok |
| `npx supabase test db` (pgTAP) | **122/122** (45 da P1 + 77 da P2) |
| `npx vitest run` (unit + API contra o stack local) | **34/34** (7 unit, 16 API P1, 11 API P2) |
| `node tests/e2e/p2.cjs` (Chromium) | **12/12 passos**; 12 telas com axe: **0 violações, 0 px de rolagem horizontal** |
| `npm run test:e2e` (regressão P1) | **18/18 passos**; 15 telas sem problemas |

Capturas: `docs/p2/capturas/` (relatório bruto em `relatorio-e2e.json`).

## Critérios de aceite (gate P2)

- [x] Documento publicado para uma franquia: elegível abre, confirma leitura e baixa; outra franquia não obtém nem por URL assinada, REST ou RPC
- [x] Nova versão substitui a vigente; o arquivo antigo deixa de ser acessível ao franqueado; leitura registrada por versão
- [x] Campanha publicada para uma região chega só a ela; rascunho e fora da vigência ficam invisíveis
- [x] Conecta: post só aparece após aprovação + publicação, para a audiência; edição invalida aprovação; agendamento efetivado no horário; franqueado não cria post (tabela e RPC recusam)
- [x] Chamado completo: criar, atribuir, responder, nota interna invisível (UI, REST e eventos), resolver e avaliar; SLA e atrasos visíveis; outro franqueado não vê; revogação corta o acesso
- [x] Notificações geradas uma vez por usuário elegível (republicar não duplica)
- [x] Lint, typecheck, build e testes passando
- [ ] **Aprovação do responsável**, incluindo as decisões provisórias do ADR-0006

## Pendências e riscos

- **Antivírus:** não há provedor contratado; os arquivos ficam como `not_configured` (ADR-0006 §1).
- **SLA:** conta horas corridas; falta definir horário útil e pausas (ADR-0006 §2).
- **Permissões editoriais:** aprovar e publicar ficam só com o superadmin por padrão; delegar à equipe de Marketing é decisão sua (ADR-0006 §4).
- **Pacote do app:** cresceu com as telas novas. As telas do painel são carregadas sob demanda; a otimização geral fica para a P9.
- **Homologação:** subir a P2 exige aplicar 4 migrations e um token novo da Supabase (o anterior foi revogado). Depois, juntar a `claude/p2` à branch de deploy.

## Rollback

Tudo está versionado na branch `claude/p2`, separada da homologação. As migrations são aditivas. Para reverter localmente: `npm run db:reset` na branch `claude/p1`. Na nuvem nada foi aplicado.
