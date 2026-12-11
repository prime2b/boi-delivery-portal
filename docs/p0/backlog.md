# Backlog por fase (P1–P9)

Rastreado aos requisitos do PRD 1.4 (FR-01…FR-12, §6–§9). **Sem estimativas de prazo:** serão feitas após a aprovação da P0 e o dimensionamento da equipe e dos provedores. Cada fase termina num gate com testes, evidências e aprovação.

## P1 — Fundação
- [x] Repositório app (`src/`), CI (lint, typecheck, build, testes), lockfile; TS 6.0.x (ADR-0003)
- [x] Migrations versionadas e Supabase **local** · [ ] projeto em nuvem (requer autorização de criação/custo)
- [x] Identidade: `profiles`, `franchises`, `regions`, `memberships`, `roles`, `permissions`, `invitations`, `territories`, `audit_logs` + RLS
- [x] Auth: convite, login, recuperar/redefinir senha, MFA para admins, revogação efetiva
- [x] Layout portal/admin com design system aprovado (tokens P0 + Radix, ADR-0005)
- [x] Home estrutural (FR-01) com banners e segmentação
- [x] Notificações base (FR-12): inbox, lido/não lido, deduplicação
- [x] Testes de acesso cruzado A/B e de revogação (SQL + API)
- **Gate:** login e convite reais; acesso cruzado e revogação aprovados; build limpo

## P2 — Conteúdo e relacionamento
- [x] FR-03 Documentos: versões imutáveis, vigência, leitura por versão, Storage privado, URL assinada · varredura de malware preparada (`scan_status`), provedor pendente — ADR-0006
- [x] FR-04 Marketing manual: campanhas, peças, B2C/B2B/institucional, vigência, audiência
- [x] FR-08 Boi Conecta: CRUD só da franqueadora, versões, aprovação, agendamento, leituras; POST de franqueado recusado no backend
- [x] FR-07 Atendimento: chamados, estados, SLA, notas internas, satisfação
- [x] Notificações dos eventos acima
- **Gate:** CRUD admin, segmentação, download privado, leitura, chamado completo, feed sem interação social

## P3 — Educação e jornada
- [x] FR-06 Boi Ensina: cursos, módulos, aulas, progresso, avaliações corrigidas no servidor, certificados; vídeo por adaptador, provedor inicial Storage — ADR-0007
- [x] FR-10 Onboarding: templates versionados, atribuição, evidências, integração com cursos e leituras
- **Gate:** curso → avaliação → certificado e jornada completos; relatórios corretos

## P4 — Boi IA
- [x] Ingestão de versões autorizadas, chunking com ACL, pgvector, revogação remove do índice — ADR-0008
- [x] Assistente com streaming, citações, "sem fonte", histórico, exclusão; defesa contra prompt injection (validação com o modelo real pendente de autorização de custo)
- [x] Admin: base, modelo, limites, custos, testes de perguntas
- **Gate:** respostas com fonte vigente; recusa entre franquias; conteúdo revogado ausente

## P5 — Marketing Studio
- [ ] Spike editor (Fabric vs. Konva) e Nano Banana 3 (conta, custo, máscara)
- [ ] Brand Kit versionado, templates com campos permitidos (validação no servidor)
- [ ] Projetos, versões, autosave, exportação no servidor, fila de aprovação, revogação
- **Gate:** template exportável; criação livre só após aprovação da versão; falha de API não gera arquivo

## P6 — Mapa
- [ ] Provedor de mapa, busca territorial, fichas com fonte/horário, favoritos, notas, listas de visita, roteiro por IA
- **Gate:** resultados reais autorizados; termos de armazenamento e atribuição validados

## P7 — Sugestões
- [ ] FR-11 canal privado, status com justificativa, respostas, alertas
- **Gate:** fluxo ponta a ponta sem comunidade ou gamificação

## P8 — Automação editorial (somente Conecta e Marketing)
- [ ] `editorial_configs` (desligado por padrão), scheduler, jobs idempotentes, validação de saída, orçamento interno
- **Gate:** duplicidade, falha, pausa, orçamento, revisão humana, timezone e segmentação testados

## P9 — Homologação
- [ ] E2E, segurança, acessibilidade (incl. leitor de tela), performance (LCP/INP/CLS), custos, backup/restore, piloto, documentação
- **Gate:** zero defeitos críticos/altos; autorização explícita de lançamento

## Fora do escopo (não entra em nenhuma fase)
Boi Content Engine, central de agentes, Central Comercial, clube de benefícios, agenda da rede, comunidade/social, gamificação, rankings, carteira/compra de créditos, checkout/pagamentos, gestão operacional (pedidos, estoque, logística, faturamento, repasses, royalties), autopublicação externa.
