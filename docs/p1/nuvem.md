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

## Front de homologação

- URL: https://boi-delivery-portal-hml.netlify.app · variáveis públicas `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` definidas na Netlify (escopo de build).
- Verificado: rota SPA (`/convite` → 200), cabeçalhos de segurança e login conectado ao Supabase sem erros de console.

## Configurado

- **Migrations:** 6 aplicadas via Management API (`scripts/cloud-migrate.mjs`), com histórico em `supabase_migrations.schema_migrations`.
- **Auth:** cadastro público desligado; senha ≥ 10 com maiúscula, minúscula e número; MFA TOTP (cadastro e verificação) ativo e incluído no plano; modelos de e-mail de convite e recuperação em pt-BR; `site_url` e redirects apontando para o app local (`http://127.0.0.1:5173`) até existir um front publicado.
- **Edge Function:** `invite-member` v1 ativa (`verify_jwt: false`, o token é validado na própria função). Secrets: `APP_SITE_URL` e `APP_ALLOWED_ORIGINS`.
- **E-mail (SMTP próprio):** Hostinger, `smtp.hostinger.com:465` (SSL), remetente `nao-responda@boidelivery.com.br`, nome "Portal do Franqueado Boi Delivery", até 60 e-mails/hora. A senha fica só na configuração do Auth, nunca no repositório. Domínio verificado por DNS público: SPF `include:_spf.mail.hostinger.com` ✔, DKIM `hostingermail-a/b/c` ✔, DMARC `p=none` (só monitoramento).
- **Storage:** bucket privado `banners` (5 MB; WebP, PNG, JPG), criado pela migration.

## Verificação (10/12/2026)

- Função sem token → **401**; cadastro público → **422 signup_disabled**; anônimo lendo `franchises` → **permissão negada**.
- **Paridade de segurança local × nuvem** (`scripts/cloud-parity.mjs`): RLS, políticas, funções, grants de tabelas e funções, papéis, permissões e bucket **idênticos**. Os 45 testes pgTAP e os 16 testes de API executados localmente cobrem exatamente o mesmo schema.
- **Achado corrigido:** a nuvem concede por padrão ALL a `anon`/`authenticated` em tabelas novas. O RLS já barrava os acessos, mas a migration `20261210195000_harden_grants.sql` tornou os grants explícitos e iguais em todos os ambientes.

## Pendências

1. **Primeiro superadmin:** convite enviado em 10/12/2026 para o e-mail indicado pelo responsável (`scripts/bootstrap-superadmin.mjs`). O Auth aceitou o envio pelo SMTP da Hostinger. Vínculo e convite ficam pendentes até o aceite (expira em 17/12/2026); o MFA é exigido no primeiro acesso ao painel.
2. **E-mail:** SMTP da Hostinger configurado em 10/12/2026. Falta um envio real de teste (primeiro convite). Recomendações: trocar a senha da caixa, que foi enviada pelo chat, e redigitá-la direto no painel da Supabase (Authentication → Emails → SMTP); evoluir o DMARC para `p=quarantine` após monitorar a entrega.
3. **Front de homologação publicado** (autorizado em 10/12/2026): https://boi-delivery-portal-hml.netlify.app (Netlify, equipe "Prime2B Dev.", projeto `boi-delivery-portal-hml`). `site_url`, redirects e `APP_SITE_URL`/`APP_ALLOWED_ORIGINS` apontam para ele. Cabeçalhos: CSP, HSTS, X-Frame-Options DENY, nosniff, noindex (`netlify.toml`). Deploy contínuo ligado pelo responsável em 10/12/2026: cada push na branch `claude/p1` publica automaticamente (build com `netlify.toml`). Verificado: build da Netlify idêntico ao local (mesmo hash de bundle), cabeçalhos e login OK.
4. **Token de acesso da Supabase revogado** pelo responsável em 10/12/2026. Para a próxima mudança na nuvem (migrations, funções, Auth), solicitar um token novo pelo formulário seguro do ambiente e revogá-lo ao final.
5. **Senha do SMTP trocada** pelo responsável após a confirmação de entrega. Conferir se a nova senha também foi salva em Authentication → Emails → SMTP Settings; caso contrário, os e-mails não saem.

## Atualização P2 (10/12/2026)
- Migrations da P2 aplicadas: `content_base_documents`, `marketing`, `boi_conecta` (pg_cron a cada minuto), `atendimento` e `function_grants`.
- Paridade local × nuvem (`scripts/cloud-parity.mjs`, impressão digital ampliada: políticas de Storage, funções, grants de colunas, buckets, cron e dados de referência): **idêntica**.
- Agendador confirmado na nuvem (`cron.job_run_details` com execuções bem-sucedidas).

## P4 — Boi IA (11/12/2026, autorizada)
- Migrations `boi_ia` e `boi_ia_eval` aplicadas via `scripts/cloud-migrate.mjs`; paridade `scripts/cloud-parity.mjs` 14/14 idêntica.
- Edge Functions `ai-chat` e `ai-index` publicadas com `supabase functions deploy --use-api --no-verify-jwt` (o token é validado dentro das funções). Token de Management temporário fornecido pelo mecanismo seguro do ambiente.
- `ai_settings.enabled = false` na nuvem. Para ligar: secret `OPENAI_API_KEY` em Edge Functions > Secrets **deste projeto**, preços no painel `/admin/ia` e o liga/desliga.
- Smoke: `ai-chat` e `ai-index` sem login → 401; `knowledge_chunks` e `ai_status` anônimos → permissão negada; worker do pdf.js com `application/javascript`.

