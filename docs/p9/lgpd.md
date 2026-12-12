# P9 — Mapa de dados pessoais (LGPD)

Levantamento técnico do que o portal guarda sobre pessoas, para apoiar a política de privacidade e o registro de operações (LGPD art. 37). **Não é parecer jurídico**: bases legais, prazos de retenção e textos ao titular precisam ser definidos pelo responsável/jurídico (Bloco C).

Todos os dados ficam no projeto Supabase (Postgres e Storage privado) da região configurada no projeto. Acesso protegido por RLS; equipe da franqueadora exige MFA.

## Titulares e dados

| Titular | Dados | Onde | Finalidade | Quem acessa |
|---|---|---|---|---|
| Usuário (franqueado, equipe, franqueadora) | E-mail, senha (hash, no Auth), fatores MFA, último acesso | `auth.users`, `auth.mfa_factors` | Autenticação | Próprio usuário; serviço de autenticação |
| Usuário | Nome, telefone | `profiles` | Identificação no portal | Próprio; gestão da rede |
| Usuário | Vínculos (franquia, papel, status), convites | `memberships`, `invitations`, `staff_departments` | Autorização e escopo | Próprio; titular da franquia (equipe); gestão da rede |
| Usuário | Leituras, downloads, favoritos, progresso, tentativas de avaliação, certificados | `document_reads`, `feed_reads`, `download_events`, `favorites`, `lesson_progress`, `assessment_attempts`, `certificates` | Leitura obrigatória, relatórios de uso, trilhas de treinamento | Próprio; gestão/treinamento conforme permissão; relatórios agregados |
| Usuário | Chamados, mensagens e anexos | `tickets`, `ticket_messages`, `ticket_attachments`, bucket `tickets` | Atendimento | Solicitante e sua franquia; atendimento |
| Usuário | Sugestões, mensagens e anexos | `suggestions`, `suggestion_messages`, `suggestion_attachments`, bucket `suggestions` | Canal de sugestões | Autor; gestão da rede |
| Usuário | Evidências e notas do onboarding | `onboarding_progress`, bucket `onboarding` | Acompanhamento da implantação | Franquia; onboarding |
| Usuário | Conversas com o Boi IA (texto enviado e respostas) | `ai_conversations`, `ai_messages`, `ai_usage_events` | Assistente e controle de custos | Próprio; uso agregado para administração |
| Usuário | Projetos, gerações e exportações do Studio | `studio_projects`, `studio_versions`, `studio_generations`, `studio_exports`, buckets `studio*` | Criação de peças | Autor; revisão da franqueadora |
| Usuário | Notas, favoritos e listas do mapa | `opportunity_notes`, `opportunity_favorites`, `visit_lists`, `map_usage_events` | Prospecção | Franquia; uso agregado |
| Usuário | Notificações, preferências e registro de entrega | `notifications`, `notification_preferences`, `notification_deliveries` | Avisos no portal | Próprio; histórico agregado para gestão |
| Usuário | Trilhas de auditoria (ações administrativas) | `audit_logs` | Segurança e responsabilização | Gestão da rede (`audit.read`) |
| Terceiros (estabelecimentos) | Nome e dados públicos de comércios | Não armazenados: só IDs do Google em `opportunity_sightings` | Mapa de oportunidades | Servidor |

## Operadores (suboperadores) externos

| Serviço | Dados enviados | Observação |
|---|---|---|
| Supabase | Todos os acima | Hospedagem do banco, Auth e Storage |
| Netlify | Nenhum dado pessoal persistido (site estático) | Logs de acesso da hospedagem |
| OpenAI (Boi IA, automação editorial) | Texto das perguntas e trechos de documentos oficiais | Política de retenção do provedor a confirmar no contrato |
| Google (Gemini/Nano Banana; Places) | Instruções e imagens do Studio; buscas de lugares por área | Idem |

## Pendências para o responsável (Bloco C)

1. Base legal de cada finalidade e texto do aviso de privacidade.
2. Prazos de retenção (ex.: conversas do Boi IA, registros de download e de entrega, auditoria) e rotina de exclusão.
3. Procedimento para pedidos do titular (acesso, correção, exclusão) e encarregado (DPO).
4. Confirmação de região de dados e cláusulas dos provedores de IA.
