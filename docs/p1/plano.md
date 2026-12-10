# P1 — Fundação: plano e critérios de aceite

**Autorizada em 10/12/2026** pela aprovação da P0 ("aprovado, continue com a criação"). Branch: `claude/p1`.

## Ambiente
**Supabase local** (Supabase CLI 3.6.0 + Docker no container de desenvolvimento): Postgres 17, Auth, PostgREST, Storage, Edge Runtime e Mailpit. **Nenhum projeto em nuvem foi criado e não há custo.** O projeto Supabase de desenvolvimento/homologação na nuvem continua dependendo de autorização e da conta do responsável (ADR-0004).

## Escopo
1. Migrations versionadas: identidade (perfis, franquias, regiões, papéis, permissões, vínculos, convites), territórios, auditoria, banners da home com audiência, notificações (inbox) e Storage privado de banners.
2. Autorização no banco: RLS em todas as tabelas expostas, funções em schema `authz` não exposto, **papéis da franqueadora exigem MFA (aal2) no próprio banco**, revogação com efeito imediato.
3. Edge Function `invite-member` (checagem de escopo e anti-elevação). Revogar, suspender e reativar foram feitos como RPC transacional no banco (`set_membership_status`), igualmente server-side e auditada, sem precisar de service role.
4. App React + TS (`src/`): login, aceitar convite, recuperar/redefinir senha, MFA TOTP para a franqueadora, layouts portal/admin com o design system aprovado, home estrutural com banners reais, inbox de notificações, admin de franquias, territórios, usuários/convites, banners e auditoria.
5. Testes: pgTAP (RLS, acesso cruzado A/B, colaborador sem permissão, revogação), testes de API (Vitest + supabase-js contra o stack local), E2E (Playwright: convite por e-mail → criação de senha → home).
6. CI (GitHub Actions) com lint, typecheck, build e testes.

## Critérios de aceite (gate P1, PRD §10) — resultado em `docs/p1/README.md`
- [x] Login e convite reais (stack local), sem cadastro público
- [x] Usuário da franquia A não lê nem altera dados da franquia B (SQL e API)
- [x] Colaborador sem permissão tem a operação recusada mesmo por chamada direta
- [x] Vínculo revogado perde acesso imediatamente, mesmo com sessão anterior
- [x] Papéis da franqueadora sem MFA não obtêm permissões administrativas
- [x] Mudança de banner no admin aparece só para usuários elegíveis
- [x] Lint, typecheck, build e testes passando
