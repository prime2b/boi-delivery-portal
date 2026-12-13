# Runbook de operação — Portal do Franqueado

Procedimentos para publicar, desfazer e conter incidentes. Ambientes: **homologação** (Netlify `boi-delivery-portal-hml`, Supabase `ceaztzknfzncwtgmtisi`) e **produção** (a criar, Bloco C da P9). Toda ação em produção exige autorização do responsável.

## 1. Publicar uma versão

Ordem: **banco → funções → front**. Migrations são aditivas; o front antigo continua funcionando com o banco novo.

1. Testes locais na base zerada: `npx supabase db reset`, `npx supabase test db`, `npx vitest run`, E2E da fase.
2. Migrations: `NODE_USE_ENV_PROXY=1 node scripts/cloud-migrate.mjs <ref> --dry-run`, conferir a lista, depois sem `--dry-run`.
3. Funções alteradas: `npx supabase functions deploy <nome> --use-api --no-verify-jwt --project-ref <ref> --yes` (a autorização é conferida dentro de cada função).
4. Front: push para a branch ligada ao site no Netlify (homologação: `claude/p1`). O build roda no Netlify.
5. Paridade: `NODE_USE_ENV_PROXY=1 node scripts/cloud-parity.mjs <ref>` (requer Supabase local rodando) deve dar 14/14.
6. Fumaça no site: login, home, um documento, Configurações → "Testar conexões".

## 2. Desfazer (rollback)

| O que | Como | Observação |
|---|---|---|
| Front | Netlify → Deploys → deploy anterior → "Publish deploy" | Imediato; não mexe em dados |
| Função | Deploy de novo a partir do commit anterior (`git checkout <commit> -- supabase/functions/<nome>`) | Segundos |
| Migration | Nova migration que reverte (nunca editar migration aplicada) | Migrations aditivas raramente exigem reversão: basta voltar o front |
| Dados | Restauração de backup do Supabase (seção 5) | Último recurso; perde o que foi gravado depois do ponto restaurado |

## 3. Chaves de desligamento (sem deploy)

Pelo painel, com superadmin e MFA. Cada uma interrompe custo e uso imediatamente:

| Módulo | Onde | Efeito |
|---|---|---|
| Boi IA | `/admin/ia` → "Boi IA ligado para a rede" | Chat recusa novas perguntas |
| Marketing Studio (Nano Banana 3) | `/admin/studio` → "IA visual ligada para a rede" | Novas gerações recusadas; exportações de aprovados seguem |
| Mapa de oportunidades | `/admin/mapa` → "Mapa de oportunidades ligado para a rede" | Buscas recusadas; orçamento diário também bloqueia sozinho |
| Automação editorial | Aba "Automação" em `/admin/conecta` e `/admin/marketing` → "Automação ligada" | Desligar cancela tarefas na fila |

Equivalente em SQL (emergência, pelo SQL Editor): `update ai_settings set enabled = false;` e o mesmo em `studio_settings`, `map_settings`, `editorial_configs`.

## 4. Segredos

- Ficam só em Supabase → Edge Functions → Secrets: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `EDITORIAL_WORKER_SECRET`. No Vault: `editorial_worker_url` e `editorial_worker_secret` (mesmo valor do secret).
- Na Netlify só variáveis públicas: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GOOGLE_MAPS_BROWSER_KEY` (restrita por domínio).
- **Trocar uma chave vazada:** revogar no provedor → cadastrar a nova no painel do Supabase → "Testar conexões" em `/admin/configuracoes`. Para o segredo do worker: gerar novo, `supabase secrets set ... --yes` e `select vault.update_secret(...)` com o mesmo valor.
- Nunca colar chave em chat, issue ou commit.

## 5. Backup e restauração

- Supabase Pro faz backup diário (retenção conforme o plano). PITR não contratado (decisão de 12/12/2026): perda máxima de até 24 horas.
- Restaurar: painel do Supabase → Database → Backups → escolher o ponto. Afeta o projeto inteiro.
- Teste de restauração: ver `docs/p9/backup.md` (feito localmente: dump de dados + migrations, diferença zero; na nuvem, recomendado restaurar num projeto descartável).
- Fora do dump do banco: segredos do Vault, segredos das Edge Functions e arquivos do Storage. Manter inventário e cópia própria. (Decisão de 13/12/2026: cópia agendada dos arquivos do Storage descartada; o script abaixo serve para cópia manual.)
- Cópia dos arquivos do Storage: `SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/storage-backup.mjs <destino>` (incremental, com `manifest.json`). Restaurar: reenviar os arquivos com o mesmo caminho em cada bucket.

## 6. Agendamentos (pg_cron)

| Job | Frequência | Função |
|---|---|---|
| `boi-conecta-publicar-agendados` | a cada minuto | Publica comunicados agendados |
| `editorial-tick` | a cada minuto | Enfileira e dispara a automação editorial (só faz algo se estiver ligada) |
| `boi-ia-retencao` | diário 03:17 UTC | Limpeza conforme retenção do Boi IA |

Estado e falhas das últimas 24 h: `/admin/configuracoes` → Agendamentos. Pausar um job: `select cron.alter_job(jobid, active := false) from cron.job where jobname = '<nome>';`

## 7. Incidentes

1. **Acesso indevido ou vazamento:** revogar o vínculo em `/admin/usuarios` (efeito imediato pela RLS), trocar segredos envolvidos, consultar `/admin/auditoria`, registrar o ocorrido. Avaliar comunicação à ANPD e aos titulares (LGPD art. 48) com o jurídico.
2. **Custo anormal de IA ou mapa:** desligar o módulo (seção 3); conferir `/admin/relatorios` → custos.
3. **Provedor fora do ar:** "Testar conexões" mostra qual; os módulos exibem indisponibilidade ao usuário e o restante do portal segue.
4. **Site fora do ar:** status do Netlify e do Supabase; rollback do front se a causa for o último deploy.
