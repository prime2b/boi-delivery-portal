# Produção (autorizada em 12/12/2026: itens 1 a 3 do Bloco C)

| Item | Valor |
|---|---|
| Supabase | projeto `boi-delivery-portal-prod`, ref `khhjhhorzcmjbdzfbjsi`, sa-east-1 (São Paulo), organização Prime2B (Pro), compute Micro (≈ US$ 10/mês) |
| Front | Netlify, equipe "Prime2B Dev.", projeto `boi-delivery-portal`: https://boi-delivery-portal.netlify.app |
| Código publicado | commit `07e14f9` (branch `claude/p9`, com o novo menu do painel, ADR-0012; publicado em 13/12/2026), enviado por cópia limpa (`git archive`, sem arquivos locais ignorados) |
| Senha do banco | gerada aleatoriamente, não registrada no repositório; redefinir no painel se for necessária |

## Feito e verificado

- **Banco:** 29 migrations aplicadas (`scripts/cloud-migrate.mjs`); paridade de segurança local × produção **14/14**. Só dados de referência das migrations, sem seed nem dados de teste: 0 usuários, 0 franquias.
- **Módulos pagos desligados:** Boi IA, Studio, Mapa e a automação editorial (Conecta e Marketing) com `enabled = false`. Agendamentos ativos (publicar agendados, retenção do Boi IA e `editorial-tick`, que não faz nada enquanto a automação estiver desligada).
- **Auth:** cadastro público desligado; senha ≥ 10 com maiúscula, minúscula e número; MFA TOTP; modelos de convite e recuperação em pt-BR; `site_url` e redirects **só** para o domínio de produção (sem localhost).
- **Edge Functions:** as 9 funções publicadas; todas respondem 401 sem login. Secrets: `APP_SITE_URL`, `APP_ALLOWED_ORIGINS` e `EDITORIAL_WORKER_SECRET` (gerado na sessão, sem passar pelo chat); Vault com `editorial_worker_url` e `editorial_worker_secret`.
- **Front:** `/login`, `/portal` e `/convite` respondem 200; manifesto `application/manifest+json`; CSP, HSTS, X-Frame-Options DENY, nosniff, noindex. O bundle aponta só para o projeto de produção, sem chave secreta (a única ocorrência de `sb_secret_` é o código da biblioteca que reconhece o prefixo).
- **Negativas:** anônimo lendo `franchises` → permissão negada; cadastro público → 422.

## Pendências que dependem do responsável (feitas no painel, nunca pelo chat)

1. ~~**SMTP do Auth**~~ configurado pelo responsável no painel em 12/12/2026; conferido pela API (host, porta 465, usuário, remetente e nome iguais aos da homologação, senha definida, sem ser lida). Limite de envio: 30/hora. Falta um envio real (o convite do primeiro superadmin).
2. **Chaves dos provedores:**
   - `VITE_GOOGLE_MAPS_BROWSER_KEY`: copiada do Netlify da homologação para o de produção em 12/12/2026, com novo deploy. Verificado: a Maps JavaScript API carrega com a origem de produção. Se a chave tiver restrição por site no Google Cloud, ela já aceita os dois domínios; se não tiver, convém restringir aos dois.
   - `OPENAI_API_KEY`, `GEMINI_API_KEY` e `GOOGLE_MAPS_API_KEY`: não dá para copiar da homologação (a API devolve só o hash SHA-256). O responsável cadastrou as três em produção em 12/12/2026. Comparação de hashes, sem ler os valores: Gemini e Google Maps **idênticas** às da homologação (já validadas lá); OpenAI **diferente** (chave nova). Falta testar a conexão da OpenAI com "Testar conexões" em `/admin/configuracoes`, que exige o primeiro superadmin.
3. ~~**Primeiro superadmin**~~: convite enviado em 12/12/2026 para o e-mail indicado pelo responsável (`scripts/bootstrap-superadmin.mjs`), aceito pelo Auth via SMTP da Hostinger (primeiro envio real em produção). Vínculo de superadmin **pendente** até o aceite; o convite expira em 19/12/2026. O MFA é exigido no primeiro acesso ao painel. Depois disso, usar "Testar conexões" em `/admin/configuracoes` para validar a chave nova da OpenAI.
4. **Deploy contínuo (opcional):** ligar o repositório ao projeto `boi-delivery-portal` na Netlify, numa branch própria de produção. Hoje o deploy é manual, por cópia limpa.
5. **Domínio próprio (opcional):** se usar um subdomínio de boidelivery.com.br, atualizar `site_url`, redirects, `APP_SITE_URL`/`APP_ALLOWED_ORIGINS` e a restrição da chave do Maps.

## Backup em produção

- Backup diário físico incluído no plano. **PITR não contratado** (decisão do responsável, 12/12/2026; custaria US$ 100/mês ou mais, mais compute Small): perda máxima de até 24 horas.
- Restaurar backup é feito **pelo painel** (Database → Backups): a API de restauração não está disponível nesta organização.
- **Arquivos do Storage:** `scripts/storage-backup.mjs` copia todos os buckets de forma incremental, com manifesto. Testado localmente: 2 objetos em pastas aninhadas, segunda execução pulou os já copiados, conteúdo idêntico. Falta definir **onde** a cópia fica e **quem** a agenda (ex.: tarefa diária num servidor ou CI, com a chave secreta no cofre dele).
- **Teste de restauração na nuvem** (projeto descartável): ver `docs/p9/backup.md`.

## Rollback

- Front: Netlify → Deploys → publicar o deploy anterior (sem build).
- Funções: `supabase functions deploy <nome>` a partir do commit anterior.
- Banco: as migrations são aditivas. Em desastre, restaurar o backup diário (afeta o projeto inteiro).
- Módulos: desligar em `/admin/configuracoes` ou por SQL (ver `docs/runbook.md`).
