# P3 — Educação e jornada: resultado para aprovação (gate)

**Data:** 11/12/2026 · **Branch:** `claude/p3` · **Ambiente:** Supabase local. Aprovada e publicada na homologação em 11/12/2026.

## Entregue

| Módulo | Portal (franqueado) | Painel (franqueadora) |
|---|---|---|
| **Boi Ensina (FR-06)** | Catálogo com filtro por trilha, obrigatórios e progresso; curso com módulos, pré-requisitos e certificado; aula com vídeo privado (URL assinada de 2 h), legendas WebVTT, texto e materiais; progresso salvo a cada 15 s e conclusão aos 90% assistidos ou manual; avaliação sem gabarito, correção no servidor e tentativas limitadas; certificado imprimível (o navegador gera o PDF) com código `BD-XXXXXXXXXX` | Cursos com trilha, ordem, obrigatoriedade, capa, audiência e pré-requisitos; módulos e aulas; upload de vídeo (MP4/WebM), legendas (.vtt) e materiais; avaliação **versionada**: cada publicação gera nova versão e preserva as tentativas antigas; publicar/arquivar; relatório por pessoa (aulas, melhor nota, tentativas, certificado) |
| **Onboarding (FR-10)** | "Minha jornada" por fase, com prazos, status (pendente, atrasada, aguardando validação, recusada, concluída), conclusão manual, envio de evidência e conclusão automática das etapas de leitura e de curso; card na home | Modelos versionados (fase, título, prazo em dias, obrigatória, manual / leitura de documento / certificado de curso, exige evidência); atribuição à franquia (uma jornada ativa); resumo com progresso, atrasos e evidências a validar; detalhe com download da evidência, validar ou recusar com motivo, cancelar ou reativar |
| **Notificações (FR-12)** | Novo curso, certificado emitido, jornada atribuída, evidência validada ou recusada, jornada concluída | Evidência enviada (equipe de onboarding) |

Sem pontuação, ranking ou gamificação (fora de escopo).

## Verificações executadas (resultados reais)

| Comando | Resultado |
|---|---|
| `npm run typecheck` · `npm run lint` · `npm run build` | sem erros · build ok (pacote principal 248 KB gzip; telas do painel sob demanda, 5–6 KB cada) |
| `npx supabase test db` (pgTAP) | **183/183** (45 P1 + 77 P2 + 61 P3) |
| `npx vitest run` (unit + API contra o stack local) | **46/46** (10 unit, 16 API P1, 11 API P2, 9 API P3) |
| `node tests/e2e/p3.cjs` (Chromium, vídeo sintético gerado no teste) | **15/15 passos**; 17 telas com axe: **0 violações, 0 px de rolagem horizontal** |
| `node tests/e2e/p2.cjs` · `npm run test:e2e` (regressão) | **12/12** e **18/18** passos; 27 telas sem problemas |

Capturas: `docs/p3/capturas/` (relatório bruto em `relatorio-e2e.json`).

## Critérios de aceite (gate P3)

- [x] Concluir aulas, ser aprovado na avaliação e receber certificado válido; reprovação respeita o limite de tentativas; gabarito nunca exposto (coluna sem grant, RPC negada ao aluno, respostas brutas ilegíveis), testado em SQL, API e navegador
- [x] Administrador acompanha resultados; titular vê só a própria equipe; outro franqueado não acessa histórico individual, certificado nem mídia (URL assinada recusada)
- [x] Nova jornada percorrida pelo franqueado até a conclusão; etapa com evidência obrigatória não pode ser concluída sem validação; leitura e curso concluem etapas automaticamente
- [x] Atualizar o modelo de jornada não altera jornadas já atribuídas (versão e etapas preservadas)
- [x] Lint, typecheck, build e testes passando
- [x] **Aprovação do responsável** (11/12/2026), incluindo as decisões do ADR-0007 (vídeo no Storage, verificação com login, permissões)

## Correção feita durante a P3

Datas sem hora (início da jornada, prazos, vigência de documentos, ativação de franquias) apareciam **um dia antes**: eram interpretadas como meia-noite UTC e exibidas no fuso de São Paulo. Corrigido em `fmtDate`, com um novo `todaySP()` para comparações e valores padrão. Há testes unitários cobrindo os dois. O defeito vinha da P1/P2 e também afetava a homologação.

## Decisões para você (ADR-0007)

1. **Vídeo:** hoje os arquivos ficam no Storage privado do Supabase, sem custo adicional. Não há transcodificação nem streaming adaptativo, então vídeos longos pedem boa conexão. Mux ou Cloudflare Stream (pagos, cobrados por minuto) podem ser ligados depois, trocando só o adaptador. **Recomendação:** começar no Storage e decidir com base no volume real de vídeos.
2. **Certificado:** a verificação do código exige login, para preservar nome e curso (LGPD). Uma página pública de verificação pode ser aberta depois.
3. **Permissões:** `onboarding.manage` para superadmin e gestor; `courses.manage` para superadmin e treinamento.

## Pendências e riscos

- **Limite de upload na nuvem:** o limite global do projeto na nuvem precisa subir para 500 MB para aceitar vídeos. Isso é configuração do projeto Supabase e será feito na subida, com sua autorização.
- **Evidências:** como nos documentos, não há antivírus contratado (ADR-0006 §1).
- **Homologação:** subir a P3 exige aplicar 2 migrations (`boi_ensina`, `onboarding`), verificar a paridade de segurança e usar um token novo e temporário da Supabase. Depois, avançar a branch de deploy `claude/p1`.

## Rollback

Tudo está versionado na branch `claude/p3`, separada da homologação. As migrations são aditivas. Localmente, `npm run db:reset` na branch `claude/p2` volta ao estado anterior. Na nuvem nada foi aplicado.
