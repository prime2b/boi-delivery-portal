# P3 — Educação e jornada: plano e critérios de aceite

**Autorizada em 10/12/2026.** Branch: `claude/p3` (a homologação só recebe a P3 após aprovação do gate).

## Escopo (PRD FR-06, FR-10)
1. **Boi Ensina:** cursos com capa, trilha, obrigatoriedade, audiência e pré-requisitos; módulos e aulas com vídeo (legendas WebVTT), texto e materiais; progresso por usuário salvo automaticamente; avaliação objetiva **versionada**, com correção no servidor, nota mínima e tentativas configuráveis, sem expor gabarito; certificado emitido só após as regras verificadas, com código único, página imprimível e verificação; relatórios individual e agregado conforme o papel.
2. **Onboarding:** modelos de jornada versionados (fases, etapas obrigatórias/opcionais, prazos relativos à ativação, vínculo com documento ou curso, evidência exigida); atribuição à franquia; progresso; envio de evidência e validação pela franqueadora; etapas de documento/curso concluídas automaticamente a partir das leituras e certificados (sem duplicar registros); conclusão da jornada quando todas as obrigatórias estiverem concluídas. Sem pontuação ou ranking.
3. **Notificações:** novo curso, certificado emitido, jornada atribuída, evidência enviada (equipe), evidência validada ou recusada, jornada concluída.

## Decisões provisórias (ADR-0007)
- Vídeo por adaptador; provedor inicial = Storage privado do Supabase com URL assinada (sem custo adicional). Mux/Cloudflare Stream: decisão do responsável.
- Certificado em página imprimível (o navegador gera o PDF); verificação do código só para usuários autenticados (LGPD).
- Permissões novas: `onboarding.manage` (superadmin, gestor); cursos usam `courses.manage` (superadmin, treinamento).

## Critérios de aceite (gate P3)
- [x] Concluir aulas, ser aprovado na avaliação e receber certificado válido; reprovação respeita o limite de tentativas; gabarito nunca exposto
- [x] Administrador acompanha resultados; titular vê só a própria equipe; outro franqueado não acessa histórico individual
- [x] Nova jornada percorrida pelo franqueado até a conclusão; etapa com evidência obrigatória não pode ser concluída sem validação; leitura e curso concluem etapas automaticamente
- [x] Atualizar o modelo de jornada não altera jornadas já atribuídas (versão preservada)
- [x] Lint, typecheck, build e testes passando

- [x] Aprovação do responsável (11/12/2026) (ver `docs/p3/README.md`)
