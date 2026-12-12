# P9 — Revisão de segurança

Data: 12/12/2026. Base: branch `claude/p9`, stack local com todas as migrations até a P9.

## Verificações automáticas (local)

| Verificação | Como | Resultado |
|---|---|---|
| Funções `security definer` executáveis por `anon` | `has_function_privilege('anon', …)` em `public` | Nenhuma |
| Funções `security definer` sem `search_path` fixo | `pg_proc.proconfig` em `public` e `authz` | Nenhuma |
| Tabelas de `public` sem RLS | `pg_class.relrowsecurity` | Nenhuma |
| Privilégios de tabela para `anon` em `public` | `information_schema.role_table_grants` | Nenhum |
| Buckets públicos no Storage | `storage.buckets.public` | Nenhum (10 buckets privados, com limite de tamanho e tipos permitidos) |
| Políticas de Storage para `anon`/`public` | `pg_policies` | Nenhuma |
| Segredos no bundle do front | busca por `sb_secret_`, `service_role`, `sk-…`, nomes de segredos em `dist/` | Só textos de ajuda e o código da biblioteca do Supabase; nenhum valor |
| Segredos no git | arquivos `.env*` rastreados e busca no histórico por padrões de chave | Só `.env.example` (sem valores); 0 ocorrências no histórico |
| Dependências | `npm audit` | 0 vulnerabilidades |
| Advisors de segurança da homologação | Management API | Só INFO `rls_enabled_no_policy` em `map_usage_events` e `opportunity_sightings` (proposital: acesso só pelo servidor) |

## Funcionalidades novas da P9

- `global_search` é `security invoker`: cada linha passa pela RLS do usuário. Pedir a área do painel não amplia o que um franqueado vê (pgTAP e API).
- `admin_usage_report` exige `reports.view` com MFA; custos só com `ai.configure` ou `settings.manage`.
- `platform_status` e a função `platform-health` exigem `settings.manage` com MFA; nunca devolvem valores de segredos (API confere contra o `.env` das funções).
- `download_events`: insert só em nome próprio e só de conteúdo visível pela RLS; sem leitura pelo usuário.
- `notification_preferences` e `notification_deliveries`: cada pessoa só lê e altera o que é seu; o histórico do painel é agregado por evento e exige `audit.read`.

## Pendente no Bloco B

- Acesso cruzado de ponta a ponta na homologação (dados de teste removidos ao final).
- Cabeçalhos e CSP conferidos no site publicado.
