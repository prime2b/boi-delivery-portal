# P8 — Automação editorial (PRD §7): plano

Autorizada pelo responsável em 12/12/2026. Decisões técnicas: ADR-0011. Branch `claude/p8`.

## Escopo (somente Boi Conecta e Central de Marketing)
- **Configuração** em `/admin/conecta` e `/admin/marketing`, aba "Automação": liga/desliga (desligado por padrão), dias da semana e horário (America/Sao_Paulo), limite por semana, temas permitidos, tom, instruções, audiência, orçamento mensal e, no Marketing, público (B2C/B2B/institucional) e templates oficiais para as peças.
- **"Gerar rascunho agora"**, histórico de tarefas (tentativas, custo, duração, modelo, erro) e cancelamento de tarefas pendentes.
- **Saída sempre em revisão humana:**
  - Feed: título, texto, categoria e CTA interno → publicação `in_review` com origem IA e a audiência da configuração.
  - Marketing: conceito, briefing, legenda, CTA e instruções → campanha em rascunho com origem IA, em revisão; peças renderizadas no servidor a partir dos templates oficiais escolhidos (texto gerado só nos campos editáveis; logo e Brand Kit pela composição do template).
- **Aprovação de campanha gerada:** aprovação humana da versão (hash do conteúdo); editar depois invalida a aprovação e tira a campanha do ar; publicar exige aprovação vigente. Campanhas manuais seguem como hoje.

## Dados (migration `20261217100000_automacao`)
- `editorial_configs` (uma por tipo: `feed_post`, `marketing_campaign`).
- `generation_jobs` (chave única por configuração + janela agendada, estados `queued/running/succeeded/failed/cancelled`, lease, tentativas, backoff, custo, modelo, versão do prompt, saída).
- `generation_attempts` (uma linha por tentativa: duração, tokens, custo, erro sanitizado).
- `feed_posts.generation_job_id` e `campaigns.origin/generation_job_id/review_*` (únicos: um rascunho por tarefa).
- Agendador pg_cron a cada minuto: cria as tarefas devidas e acorda o worker por pg_net com segredo do Vault.

## Edge Function `editorial-worker`
- Acionada pelo agendador (segredo compartilhado) ou por "Gerar agora" (JWT com `content.edit`).
- Claim atômico com lease → reserva de orçamento → OpenAI (texto, JSON estruturado) → validação (schema, temas, campos proibidos, CTA interno, similaridade com conteúdo recente) → rascunho em revisão. Falha transitória: até 3 tentativas com backoff; terminal: visível com erro.
- Peças do Marketing numa segunda etapa da mesma tarefa (render no servidor, sem custo de IA).

## Critérios de aceite (PRD §7.3 e §11)
1. Simulação dos dois tipos gera rascunhos em revisão.
2. Disparo duplicado do agendamento não duplica tarefa nem rascunho; retry não duplica.
3. Falha do provedor é registrada; nada é publicado; provedor indisponível não cria placeholder.
4. Conteúdo em revisão nunca chega ao portal; versão alterada precisa de nova aprovação.
5. Desligar a automação impede novas tarefas e cancela as pendentes; tarefa em execução não publica.
6. Orçamento esgotado recusa antes de chamar o provedor.
7. Publicação agendada respeita timezone e audiência (fluxo do P2).

## Dependências para o gate
- Usa a chave OpenAI já configurada (Boi IA). Na homologação: criar no Vault a URL e o segredo do worker e o mesmo segredo nas Edge Functions (gerado sem passar pelo chat). Automação fica desligada até autorização.
