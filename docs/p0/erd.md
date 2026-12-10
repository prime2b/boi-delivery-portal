# P0 — Modelo de dados proposto (ERD)

**Status:** proposta para validação; **não é SQL final**. Base: PRD §8 "Modelagem inicial". Convenções: PK `id uuid`; `created_at`/`updated_at timestamptz` (UTC); status com `CHECK`; índices por escopo, status e data; RLS em todas as tabelas expostas.

## Princípios

1. **Escopo de dados.** Dados privados levam `franchise_id` e/ou `user_id`. Conteúdo nacional ou regional usa uma tabela de **audiência** explícita (`*_audiences`) com região, franquia, papel ou "todos".
2. **Autorização no servidor.** Fonte de verdade: `memberships` (ativa, papel, franquia). Nunca `user_metadata`. Funções `SECURITY DEFINER` mínimas, com checagem de escopo e grants restritos.
3. **Versões imutáveis.** Conteúdo publicável tem a tabela pai (identidade, estado) e a tabela `*_versions` (corpo imutável). Aprovação, leitura e publicação referenciam a **versão**.
4. **Deduplicação.** Chaves únicas, por exemplo `(user_id, document_version_id)` em leituras, `(event_key, user_id)` em notificações e `(config_id, scheduled_window)` em jobs.
5. **Auditoria.** `audit_logs` (ator, ação, entidade, antes/depois resumido, correlation_id), sem segredos.

## Núcleo: identidade, rede e governança

```mermaid
erDiagram
  profiles ||--o{ memberships : possui
  franchises ||--o{ memberships : tem
  roles ||--o{ memberships : define
  roles ||--o{ role_permissions : agrega
  permissions ||--o{ role_permissions : compoe
  franchises ||--o{ franchise_territories : atua
  territories ||--o{ franchise_territories : atribuido
  regions ||--o{ franchises : agrupa
  franchises ||--o{ invitations : emite
  profiles ||--o{ audit_logs : executa

  profiles {
    uuid id PK "= auth.users.id"
    text full_name
    text phone
    bool active
  }
  franchises {
    uuid id PK
    text name
    uuid region_id FK
    text status
    date activated_on
  }
  regions {
    uuid id PK
    text name
  }
  memberships {
    uuid id PK
    uuid user_id FK
    uuid franchise_id FK "null = franqueadora"
    uuid role_id FK
    text status "active|suspended|revoked"
    timestamptz revoked_at
  }
  roles {
    uuid id PK
    text key "superadmin|gestor|marketing|treinamento|atendimento|titular|equipe"
    text scope "network|franchise"
  }
  permissions {
    uuid id PK
    text key "content.edit, content.approve, content.publish, ..."
  }
  role_permissions {
    uuid role_id FK
    uuid permission_id FK
  }
  territories {
    uuid id PK
    text name
    geometry area
    text city
  }
  franchise_territories {
    uuid franchise_id FK
    uuid territory_id FK
    bool exclusive
  }
  invitations {
    uuid id PK
    text email_hash
    uuid franchise_id FK
    uuid role_id FK
    timestamptz expires_at
    text status
    uuid invited_by FK
  }
  audit_logs {
    uuid id PK
    uuid actor_id FK
    text action
    text entity
    text entity_id
    jsonb summary
    text correlation_id
  }
```

## Conteúdo: Home, Boi Conecta, Documentos, Marketing e Studio

```mermaid
erDiagram
  feed_posts ||--o{ feed_post_versions : versiona
  feed_post_versions ||--o{ feed_reads : lida
  feed_posts ||--o{ content_audiences : segmenta
  documents ||--o{ document_versions : versiona
  document_versions ||--o{ document_reads : confirma
  documents ||--o{ content_audiences : segmenta
  document_categories ||--o{ documents : classifica
  campaigns ||--o{ campaign_versions : versiona
  campaign_versions ||--o{ campaign_assets : contem
  campaigns ||--o{ content_audiences : segmenta
  brand_kits ||--o{ brand_kit_versions : versiona
  templates ||--o{ template_versions : versiona
  template_versions ||--o{ studio_projects : base
  studio_projects ||--o{ studio_versions : versiona
  studio_versions ||--o{ approvals : revisada
  studio_versions ||--o{ export_logs : exportada
  banners ||--o{ content_audiences : segmenta

  feed_posts {
    uuid id PK
    text status "draft..archived"
    bool pinned
    uuid current_version_id FK
    text origin "manual|ia"
    timestamptz publish_at
  }
  feed_post_versions {
    uuid id PK
    uuid post_id FK
    int version
    text title
    text body
    jsonb media
    text cta_route
    bool must_read
    uuid author_id FK
  }
  feed_reads {
    uuid user_id FK
    uuid post_version_id FK
    timestamptz read_at
  }
  content_audiences {
    uuid id PK
    text content_type
    uuid content_id
    text kind "all|region|franchise|role"
    uuid target_id
  }
  documents {
    uuid id PK
    uuid category_id FK
    text visibility "national|regional|private"
    uuid franchise_id FK "se privado"
    uuid current_version_id FK
    text status
  }
  document_versions {
    uuid id PK
    uuid document_id FK
    int version
    text storage_path
    text mime
    bigint size
    date valid_from
    bool requires_read
    text scan_status "pending|clean|infected"
    bool ai_indexable
  }
  document_reads {
    uuid user_id FK
    uuid document_version_id FK
    timestamptz confirmed_at
  }
  document_categories {
    uuid id PK
    text name
  }
  campaigns {
    uuid id PK
    text audience_type "B2C|B2B|institucional"
    text status
    uuid current_version_id FK
    date valid_until
  }
  campaign_versions {
    uuid id PK
    uuid campaign_id FK
    text title
    text objective
    text captions
    text instructions
    text origin "manual|ia"
  }
  campaign_assets {
    uuid id PK
    uuid campaign_version_id FK
    text storage_path
    text format
    uuid template_id FK
  }
  brand_kits {
    uuid id PK
    uuid current_version_id FK
  }
  brand_kit_versions {
    uuid id PK
    jsonb colors
    jsonb fonts
    jsonb logos
    jsonb protected_zones
    text status
  }
  templates {
    uuid id PK
    text name
    text status
  }
  template_versions {
    uuid id PK
    uuid template_id FK
    jsonb composition
    jsonb editable_fields "campos e limites"
    uuid brand_kit_version_id FK
  }
  studio_projects {
    uuid id PK
    uuid franchise_id FK
    uuid owner_id FK
    uuid template_version_id FK "null = criação livre"
    text kind "template|livre"
  }
  studio_versions {
    uuid id PK
    uuid project_id FK
    int version
    jsonb composition
    text preview_path
    text content_hash
    text status
  }
  approvals {
    uuid id PK
    text subject_type
    uuid subject_version_id
    text decision "approved|changes_requested|rejected"
    uuid reviewer_id FK
    text note
  }
  export_logs {
    uuid id PK
    uuid studio_version_id FK
    uuid user_id FK
    text format
    timestamptz exported_at
  }
  banners {
    uuid id PK
    text title
    text image_path
    text route
    int position
    timestamptz starts_at
    timestamptz ends_at
  }
```

## Ensino, onboarding, atendimento, sugestões e notificações

```mermaid
erDiagram
  courses ||--o{ course_modules : tem
  course_modules ||--o{ lessons : tem
  courses ||--o{ enrollments : matricula
  lessons ||--o{ lesson_progress : registra
  courses ||--o{ assessments : avalia
  assessments ||--o{ questions : contem
  assessments ||--o{ attempts : tentativas
  enrollments ||--o| certificates : emite
  onboarding_templates ||--o{ onboarding_template_versions : versiona
  onboarding_template_versions ||--o{ onboarding_steps : define
  onboarding_template_versions ||--o{ onboarding_assignments : atribui
  onboarding_assignments ||--o{ onboarding_progress : acompanha
  departments ||--o{ ticket_categories : agrupa
  ticket_categories ||--o{ sla_policies : regra
  tickets ||--o{ ticket_messages : conversa
  tickets ||--o{ ticket_events : historico
  tickets ||--o| satisfaction_reviews : avaliado
  suggestions ||--o{ suggestion_events : historico
  notifications }o--|| profiles : destinatario
  notifications ||--o{ delivery_attempts : entrega

  courses {
    uuid id PK
    text title
    bool required
    text status
  }
  lessons {
    uuid id PK
    uuid module_id FK
    text video_asset_id
    text transcript_path
    int position
  }
  lesson_progress {
    uuid user_id FK
    uuid lesson_id FK
    int seconds
    timestamptz completed_at
  }
  assessments {
    uuid id PK
    uuid course_id FK
    int version
    numeric min_score
    int max_attempts
  }
  attempts {
    uuid id PK
    uuid assessment_id FK
    uuid user_id FK
    numeric score "calculado no servidor"
    timestamptz submitted_at
  }
  certificates {
    uuid id PK
    uuid enrollment_id FK
    text code "identificador público"
    text file_path
  }
  onboarding_steps {
    uuid id PK
    text title
    bool required
    bool needs_evidence
    text link_type "document|course|none"
    uuid link_id
    int due_days
  }
  onboarding_progress {
    uuid assignment_id FK
    uuid step_id FK
    text status
    text evidence_path
    uuid validated_by FK
  }
  tickets {
    uuid id PK
    uuid franchise_id FK
    uuid requester_id FK
    uuid category_id FK
    text priority
    text status "aberto|em_atendimento|aguardando|resolvido|encerrado"
    uuid assignee_id FK
    timestamptz sla_due_at
  }
  ticket_messages {
    uuid id PK
    uuid ticket_id FK
    uuid author_id FK
    text body
    bool internal "nota interna"
  }
  suggestions {
    uuid id PK
    uuid author_id FK
    uuid franchise_id FK
    text category
    text status
    text title
  }
  notifications {
    uuid id PK
    uuid user_id FK
    text event_key "único por usuário"
    text title
    text deep_link
    timestamptz read_at
  }
  delivery_attempts {
    uuid id PK
    uuid notification_id FK
    text channel "email|push"
    text status
    int attempt
  }
```

## IA e automação editorial

```mermaid
erDiagram
  knowledge_sources ||--o{ knowledge_chunks : divide
  document_versions ||--o| knowledge_sources : origina
  conversations ||--o{ chat_messages : contem
  chat_messages ||--o{ message_citations : cita
  knowledge_chunks ||--o{ message_citations : citado
  editorial_configs ||--o{ generation_jobs : agenda
  generation_jobs ||--o{ generation_attempts : tenta
  generation_jobs ||--o| feed_post_versions : produz
  generation_jobs ||--o| campaign_versions : produz
  ai_usage_events }o--|| ai_limits : limita

  knowledge_sources {
    uuid id PK
    uuid document_version_id FK
    text status "indexed|revoked"
    jsonb acl "audiência herdada"
  }
  knowledge_chunks {
    uuid id PK
    uuid source_id FK
    text content
    vector embedding
    int page
    jsonb acl
  }
  conversations {
    uuid id PK
    uuid user_id FK
    text title
    timestamptz deleted_at
  }
  chat_messages {
    uuid id PK
    uuid conversation_id FK
    text role
    text content
    text model
    int tokens
  }
  message_citations {
    uuid message_id FK
    uuid chunk_id FK
    text doc_version
    text locator
  }
  editorial_configs {
    uuid id PK
    text kind "feed_post|marketing_campaign"
    bool enabled "default false"
    text cron
    text timezone "America/Sao_Paulo"
    jsonb themes
    numeric monthly_budget
  }
  generation_jobs {
    uuid id PK
    uuid config_id FK
    text idempotency_key "UNIQUE config+janela"
    text status "queued|running|succeeded|failed|cancelled"
    timestamptz lease_until
    int attempts
    text error_sanitized
    numeric cost_estimated
    numeric cost_actual
  }
  generation_attempts {
    uuid id PK
    uuid job_id FK
    int n
    text provider_request_id
    int duration_ms
    text error
  }
  ai_usage_events {
    uuid id PK
    text module
    uuid franchise_id FK
    text model
    int tokens
    int images
    numeric cost
  }
  ai_limits {
    uuid id PK
    text scope "network|franchise|module"
    numeric daily
    numeric monthly
  }
```

## Pontos a validar com o responsável

- Política de territórios sobrepostos (exclusivo vs. compartilhado).
- Se o titular convida a equipe diretamente ou só solicita (PRD §13).
- Visibilidade de chamados dentro da mesma franquia.
- Retenção de conversas da Boi IA e de logs (LGPD).
- Favoritos: tabela única polimórfica `favorites(user_id, content_type, content_id)` ou uma tabela por domínio (proposta: polimórfica, com RLS por `user_id`).
