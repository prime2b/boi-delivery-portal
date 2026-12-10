# Arquitetura proposta — Portal do Franqueado Boi Delivery

**Status:** proposta P0 (10/12/2026), sujeita à aprovação técnica. Fonte: PRD 1.4 §8–§9. Decisões em `docs/decisions/`.

## 1. Visão geral

```mermaid
flowchart LR
  subgraph Cliente["Navegador / PWA"]
    SPA["SPA React + TS (Vite)<br/>/portal · /admin"]
  end
  subgraph Netlify
    CDN["Hospedagem estática + headers de segurança"]
  end
  subgraph Supabase
    AUTH["Auth (convite, MFA admins)"]
    PG[("Postgres + RLS<br/>pgvector")]
    ST[("Storage privado<br/>URLs assinadas")]
    EF["Edge Functions / API server-side<br/>(operações privilegiadas)"]
    CRON["Cron + tabela de jobs"]
  end
  WORKER["Worker durável (se o spike exigir)"]
  subgraph Provedores["Provedores via adaptadores"]
    TXT["TextProvider (OpenAI)"]
    IMG["ImageProvider (Nano Banana 3)"]
    MAP["MapProvider (Google Places)"]
    VID["VideoProvider (Mux/Cloudflare)"]
    MAIL["MailProvider (Resend)"]
  end
  SPA --> CDN
  SPA -- "JWT (anon key)" --> AUTH
  SPA -- "consultas com RLS" --> PG
  SPA -- "URL assinada" --> ST
  SPA -- "ações sensíveis" --> EF
  EF --> PG & ST
  CRON --> EF
  EF --> TXT & IMG & MAP & VID & MAIL
  WORKER -. "claim com lease" .-> PG
  WORKER -.-> TXT & IMG
```

## 2. Camadas e responsabilidades

| Camada | Responsabilidade | Regra de segurança |
|---|---|---|
| SPA | UI, estado de servidor (TanStack Query), formulários (RHF + Zod), editor canvas (lib do spike) | nunca contém service-role nem chaves de provedor; esconder botão **não** é autorização |
| Postgres + RLS | dados, escopo por `memberships` ativas, audiências, versões imutáveis | RLS em todas as tabelas expostas (`USING` + `WITH CHECK`); views com `security_invoker`; RPCs com grants explícitos |
| Edge Functions / API | publicar, aprovar, convidar, revogar, exportar, gerar IA, assinar URLs, ingestão RAG | revalida membership, papel, versão e audiência **em transação**; correlation ID; erros sanitizados |
| Storage | arquivos privados por bucket (documentos, studio, campanhas, evidências) | sem URL pública para conteúdo privado; MIME/tamanho validados; quarentena e varredura antes de liberar |
| Jobs | automação editorial, ingestão, e-mails, alertas de SLA | idempotência (`UNIQUE` por config + janela), lease/heartbeat, até 3 tentativas com backoff, timeout, orçamento com reserva atômica, falha visível |
| Provedores | interfaces desacopladas (`TextProvider`, `ImageProvider`, `MapProvider`, `VideoProvider`, `MailProvider`) | sem fallback silencioso; indisponibilidade visível no admin; feature flags por ambiente |

## 3. Fluxos críticos

- **Publicação (Conecta/Marketing):** rascunho → revisão → aprovação da versão `vN` (por humano com permissão `content.approve`) → publicar/agendar (`content.publish`). Editar invalida a aprovação e cancela o agendamento. A publicação revalida tudo em transação. Feed: `getVisibleFeed` filtra por audiência, `publish_at <= now()` e status `published`.
- **Studio:** template → campos permitidos validados no servidor → exportação. Criação livre → `requestApproval(vN)` → decisão → `exportApprovedVersion` gera o arquivo no servidor (marca d'água em prévias). Revogação bloqueia novas exportações.
- **Boi IA (RAG):** filtro ACL (usuário, franquia, audiência, vigência) **antes** da busca vetorial → contexto sanitizado (texto de documento é dado, não instrução) → resposta com citação (documento, versão, trecho) → sem fonte, avisa e sugere chamado.
- **Acesso cruzado:** testes automatizados A/B por UI, REST/RPC, Storage e RAG em todas as fases (PRD §11).

## 4. Ambientes

`dev` (local + projeto Supabase de desenvolvimento) → `homologação` → `produção`. Cada um tem projeto, chaves e banco separados, migrations versionadas em `supabase/migrations/` e nunca usa o banco de produção para testes. Deploy produtivo só com autorização explícita (CLAUDE.md).

## 5. Estrutura do repositório

```
src/app        rotas, layouts, providers (P1)
src/features   um domínio por módulo (home, documentos, marketing, studio, ensina, ia, mapa, atendimento, onboarding, sugestoes, notificacoes, admin)
src/components design system (tokens da P0 → Tailwind @theme + shadcn/ui)
src/lib        clientes tipados, auth, validação, adaptadores de provedor (lado cliente só o que é público)
supabase/      migrations e functions
workers/       somente se o spike de jobs exigir
tests/         unitários (Vitest), RLS (SQL), E2E (Playwright)
prototype/     protótipo P0 isolado (descartável)
```
