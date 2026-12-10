# P1 — Fundação: resultado para aprovação (gate)

**Data:** 10/12/2026 · **Branch:** `claude/p1` · **Ambiente:** Supabase local (CLI 3.6.0 + Docker), sem nuvem e sem custo. Nenhum deploy.

## Entregue

| Área | Implementação |
|---|---|
| Banco | 6 migrations versionadas (incluindo `harden_grants`, adicionada após a verificação na nuvem): identidade, rede, papéis/permissões, vínculos, convites, territórios, auditoria, notificações, banners com audiência e Storage privado (`supabase/migrations/`) |
| Autorização | RLS em todas as tabelas expostas; funções no schema `authz` (não exposto); **papéis da franqueadora só têm permissão com MFA (aal2), checado no banco**; anti-elevação (`can_manage_role`); escrita de vínculos só por RPC com checagem de escopo; grants explícitos (`auto_expose_new_tables: false`) |
| Auth | Sem cadastro público; convite por e-mail; aceite com criação de senha; recuperação/redefinição; senha ≥ 10 com maiúscula, minúscula e número; MFA TOTP (cadastro e verificação) |
| Edge Function | `invite-member` sem dependências externas: valida o token no Auth, checa permissão, cria/encontra o usuário e registra o convite com o JWT do solicitante (autoria na auditoria); erros sanitizados com correlation ID |
| App (`src/`) | React 19 + TS strict + Vite, TanStack Query, React Hook Form + Zod, Radix (diálogos/menus acessíveis), tipos gerados do schema; design system aprovado na P0 |
| Portal | Login (design aprovado), convite, recuperação, MFA, sem acesso, home com banners reais segmentados, notificações (inbox, lida/não lida, marcar todas), perfil, equipe do titular (convidar, suspender, reativar, revogar) |
| Painel | Visão geral com contagens reais, franquias + regiões, territórios + atribuição, usuários e convites (todos os papéis, com anti-elevação), banners (imagem privada, vigência no fuso de Brasília, audiência por rede/região/franquia/papel), auditoria paginada |
| Módulos futuros | Itens de menu levam a uma página "Disponível na fase Pn", sem botões falsos nem dados de exemplo |
| CI | `.github/workflows/ci.yml`: qualidade + pgTAP + API com Supabase local no runner (em pull requests e sob demanda) |

## Verificações executadas (resultados reais)

| Comando | Resultado |
|---|---|
| `npm run typecheck` | sem erros |
| `npm run lint` | sem erros |
| `npm run build` | ok (bundle principal ≈ 799 kB / 240 kB gzip; telas do painel em chunks separados) |
| `npx vitest run tests/unit` | **7/7** |
| `npx supabase test db` (pgTAP) | **45/45** |
| `npx vitest run tests/api` (stack local real) | **16/16** |
| `npm run test:e2e` (Chromium) | **18/18 passos**; 15 telas com axe: **0 violações, 0 px de rolagem horizontal** |

Capturas do E2E em `docs/p1/capturas/` (relatório bruto em `relatorio-e2e.json`).

## Critérios de aceite (PRD §10, gate P1)

- [x] Login e convite reais: e-mail entregue no Mailpit → link → senha → acesso; cadastro público recusado
- [x] Acesso cruzado A/B bloqueado por SQL (pgTAP), REST (API) e Storage (URL assinada recusada)
- [x] Colaborador sem permissão é recusado mesmo por chamada direta (RPC/Edge Function)
- [x] Revogação e suspensão cortam o acesso imediatamente, inclusive na sessão já aberta
- [x] Franqueadora sem MFA não obtém permissões administrativas (aal1 → nada; aal2 → acesso)
- [x] Banner alterado no painel aparece só para os elegíveis; arquivar remove da home na hora
- [x] Lint, typecheck, build e testes passando
- [x] **Aprovação do responsável** (10/12/2026)

## Decisões e pendências

- **Ambiente em nuvem:** criar os projetos Supabase de desenvolvimento/homologação depende da sua conta e autorização (plano e custo). Também falta configurar o SMTP de produção (o local usa Mailpit) e confirmar se o MFA TOTP é incluído no plano escolhido.
- **Regras de negócio (PRD §13), com padrão provisório implementado:** territórios exclusivos por padrão; titular convida apenas colaboradores; colaborador não vê a lista da equipe; papéis "delegados" da matriz não são concedidos por padrão.
- **Desempenho:** o bundle principal ainda é grande (supabase-js, Radix, Zod). Fica a otimização para depois (P9) ou junto com os módulos da P2.
- **E2E fora do CI:** o E2E usa o Chromium pré-instalado deste ambiente. Levá-lo ao CI requer fixar a versão do `@playwright/test`.
- **Lista de usuários:** sem paginação no servidor por enquanto (volume pequeno). Paginar quando a rede crescer.
- **Itens desta fase não feitos:** perfil de colaborador com permissões delegadas granulares; preferências de notificação e e-mail transacional (P2).

## Riscos

| Risco | Mitigação |
|---|---|
| Diferenças entre o Supabase local e a nuvem (e-mail, MFA, rate limits) | Homologar no projeto em nuvem antes de produção; config versionada |
| Falha parcial ao salvar a audiência do banner | Falha fechada: sem audiência, o banner fica invisível; RPC transacional prevista para a P2 |
| Usuário criado no Auth sem vínculo se a RPC falhar após o convite | Ele não tem acesso nenhum (sem vínculo ativo); limpeza administrativa futura |

## Rollback

Tudo está versionado na branch `claude/p1`. Para reverter, descarte a branch: não há infraestrutura externa a desfazer. O banco local é recriado com `npm run db:reset`.
