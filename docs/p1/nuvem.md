# Supabase em nuvem — ambiente de desenvolvimento/homologação

**Criado em 10/12/2026** com autorização do responsável (custo estimado ≈ US$ 10/mês, compute Micro, organização Prime2B, plano Pro).

| Item | Valor |
|---|---|
| Projeto | `boi-delivery-portal-dev` |
| Ref | `ceaztzknfzncwtgmtisi` |
| Região | `sa-east-1` (São Paulo) |
| URL da API | `https://ceaztzknfzncwtgmtisi.supabase.co` |
| Chave pública (front) | publishable key em Settings → API; localmente em `.env.cloud-dev` (não versionado) |
| Senha do banco | gerada aleatoriamente e não registrada; redefinir no painel (Database → Settings) se for necessária |

## Configurado

- **Migrations:** 6 aplicadas via Management API (`scripts/cloud-migrate.mjs`), com histórico em `supabase_migrations.schema_migrations`.
- **Auth:** cadastro público desligado; senha ≥ 10 com maiúscula, minúscula e número; MFA TOTP (cadastro e verificação) ativo e incluído no plano; modelos de e-mail de convite e recuperação em pt-BR; `site_url` e redirects apontando para o app local (`http://127.0.0.1:5173`) até existir um front publicado.
- **Edge Function:** `invite-member` v1 ativa (`verify_jwt: false`, o token é validado na própria função). Secrets: `APP_SITE_URL` e `APP_ALLOWED_ORIGINS`.
- **Storage:** bucket privado `banners` (5 MB; WebP, PNG, JPG), criado pela migration.

## Verificação (10/12/2026)

- Função sem token → **401**; cadastro público → **422 signup_disabled**; anônimo lendo `franchises` → **permissão negada**.
- **Paridade de segurança local × nuvem** (`scripts/cloud-parity.mjs`): RLS, políticas, funções, grants de tabelas e funções, papéis, permissões e bucket **idênticos**. Os 45 testes pgTAP e os 16 testes de API executados localmente cobrem exatamente o mesmo schema.
- **Achado corrigido:** a nuvem concede por padrão ALL a `anon`/`authenticated` em tabelas novas. O RLS já barrava os acessos, mas a migration `20261210195000_harden_grants.sql` tornou os grants explícitos e iguais em todos os ambientes.

## Pendências

1. **Primeiro superadmin:** precisa do e-mail de quem administrará o painel.
2. **E-mail:** o SMTP padrão da Supabase só entrega para membros da equipe da organização e tem limite baixo. Para convidar franqueados é preciso um SMTP próprio (ex.: Resend), com domínio verificado e autorização.
3. **Front publicado:** os links de convite e recuperação apontam para `127.0.0.1:5173`. Um deploy de homologação (ex.: Netlify) exige autorização. Depois dele, atualizar `site_url`, redirects e `APP_SITE_URL`.
4. **Rotação do token de acesso:** o token pessoal salvo no ambiente tem acesso a toda a organização Prime2B. Recomenda-se revogá-lo no painel ao fim da configuração, ou usar um token de escopo menor quando disponível.
