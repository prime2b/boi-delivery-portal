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

## Verificações

| Comando | O que valida |
|---|---|
| `npm run typecheck` · `npm run lint` · `npm run build` | qualidade e build |
| `npx vitest run tests/unit` | utilitários (erros, fuso horário, regra de senha) |
| `npx supabase test db` | pgTAP: RLS, acesso cruzado A/B, anti-elevação, MFA (aal2), revogação, banners, auditoria |
| `npx vitest run tests/api` | API real: cadastro público bloqueado, convite por e-mail + aceite, isolamento REST, Storage, revogação |
| `npm run test:e2e` | navegador: login, convite pela UI, aceite, revogação, MFA do superadmin, painel, 360 px, axe |

## Segurança

- O navegador só recebe a URL e a **publishable key**. Service role e secret keys ficam apenas no servidor (Edge Functions) e nunca em `.env` versionado.
- Autorização: RLS + funções do schema `authz`. A interface só esconde o que o banco já recusaria.
- Tipos do banco: `npx supabase gen types typescript --local --schema public > src/lib/database.types.ts` após cada migration.
