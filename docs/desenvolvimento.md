# Desenvolvimento local

Pré-requisitos: Node 22, Docker. Tudo roda localmente; nenhum serviço em nuvem é necessário.

```bash
npm ci
npm run db:start          # Supabase local (Postgres, Auth, API, Storage, Edge Functions, Mailpit)
npm run db:reset          # aplica migrations do zero
npm run seed:dev          # dados FICTÍCIOS de desenvolvimento (recusa URLs não locais)
npx supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY)=' \
  | sed 's/^API_URL=/VITE_SUPABASE_URL=/; s/^PUBLISHABLE_KEY=/VITE_SUPABASE_PUBLISHABLE_KEY=/' > .env.local
npm run dev               # http://127.0.0.1:5173
```

- E-mails (convites, recuperação de senha): caixa de teste do Mailpit em http://127.0.0.1:54324.
- Usuários do seed (senha `DevBoiLocal2026`, **somente local**): `admin@dev.boi.local` (superadmin, exige MFA), `titular.a@dev.boi.local`, `titular.b@dev.boi.local`.
- O primeiro login do superadmin pede o cadastro de um aplicativo autenticador (TOTP).

### Boi IA local (sem custo)
Antes de `npm run db:start`, crie `supabase/functions/.env` (ignorado pelo git) apontando para o **provedor falso de testes**:

```bash
printf 'OPENAI_BASE_URL=http://host.docker.internal:54399/v1\nOPENAI_API_KEY=chave-falsa-apenas-teste-local\n' > supabase/functions/.env
node tests/fixtures/fake-openai.mjs 54399   # embeddings determinísticos e respostas sintéticas — SOMENTE TESTE
```

Os testes de API e o E2E da P4 sobem o provedor falso sozinhos. Mudou o `.env`? Reinicie com `npx supabase stop && npm run db:start`. Na nuvem, a chave real fica em Edge Functions > Secrets (`OPENAI_API_KEY`) e `OPENAI_BASE_URL` não é definido.

### Mapa de oportunidades local (sem custo)
Acrescente ao mesmo `supabase/functions/.env` o **provedor de lugares falso** (imita a Places API (New); nomes rotulados `[FALSO]`):

```bash
printf 'GOOGLE_PLACES_BASE_URL=http://host.docker.internal:54397/v1\nGOOGLE_MAPS_API_KEY=chave-falsa-apenas-teste-local\n' >> supabase/functions/.env
node tests/fixtures/fake-places.mjs 54397   # SOMENTE TESTE; textQuery com FALHA-PROVEDOR, COTA ou VAZIO simula erros
```

Os testes de API e o E2E da P6 sobem o provedor falso sozinhos. Sem `VITE_GOOGLE_MAPS_BROWSER_KEY` o portal mostra só a lista (sem mapa interativo). Na nuvem: `GOOGLE_MAPS_API_KEY` em Edge Functions > Secrets (restrita à Places API (New)), `GOOGLE_PLACES_BASE_URL` não é definido, e a chave de navegador (restrita por domínio e à Maps JavaScript API) fica na Netlify.

### Automação editorial local (sem custo)
Usa o mesmo provedor de texto falso do Boi IA. Acrescente um segredo aleatório ao `supabase/functions/.env` e grave no Vault local a URL do worker e o mesmo segredo (o `db reset` apaga o Vault; repita depois de cada reset):

```bash
printf 'EDITORIAL_WORKER_SECRET=%s\n' "$(openssl rand -hex 32)" >> supabase/functions/.env
```

```bash
S=$(grep '^EDITORIAL_WORKER_SECRET=' supabase/functions/.env | cut -d= -f2-); printf "%s\n" "select vault.create_secret('http://supabase_kong_boi-delivery-portal:8000/functions/v1/editorial-worker','editorial_worker_url');" "select vault.create_secret(:'s','editorial_worker_secret');" | psql -q -v s="$S" postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

Palavras nas instruções da configuração controlam o provedor falso: `FALHA_PROVEDOR` (500), `FALHA_CHAVE` (401), `PROIBIDO_TESTE` (texto com preço) e `REPETIDO_TESTE` (mesmo texto). O pgTAP espera a base zerada: rode `npx supabase db reset` antes de `npx supabase test db` quando a base tiver dados das suítes de API ou E2E. Na nuvem, o segredo fica em Edge Functions > Secrets (`EDITORIAL_WORKER_SECRET`) e no Vault (`editorial_worker_url`, `editorial_worker_secret`).

Função nova em `supabase/functions` (ex.: `platform-health`, P9): o runtime local só lista as funções na subida do stack. Rode `npx supabase stop && npm run db:start` (os dados ficam no volume); reiniciar só o container não basta.

## Verificações

| Comando | O que valida |
|---|---|
| `npm run typecheck` · `npm run lint` · `npm run build` | qualidade e build |
| `npx vitest run tests/unit` | utilitários (erros, fuso horário, regra de senha) |
| `npx supabase test db` | pgTAP: RLS, acesso cruzado A/B, anti-elevação, MFA (aal2), revogação, banners, auditoria |
| `npx vitest run tests/api` | API real: cadastro público bloqueado, convite por e-mail + aceite, isolamento REST, Storage, revogação |
| `npm run test:e2e` | navegador: login, convite pela UI, aceite, revogação, MFA do superadmin, painel, 360 px, axe |
| `node tests/e2e/p2.cjs` … `p8.cjs` | navegador por fase (P4: Boi IA com provedor falso e PDF real gerado no teste) |

## Segurança

- O navegador só recebe a URL e a **publishable key**. Service role e secret keys ficam apenas no servidor (Edge Functions) e nunca em `.env` versionado.
- Autorização: RLS + funções do schema `authz`. A interface só esconde o que o banco já recusaria.
- Tipos do banco: `npx supabase gen types typescript --local --schema public > src/lib/database.types.ts` após cada migration.
