# P9 — Mapa de dados pessoais (LGPD)

Levantamento técnico do que o portal guarda sobre pessoas, para apoiar a política de privacidade e o registro de operações (LGPD art. 37). **Não é parecer jurídico**: bases legais, prazos de retenção e textos ao titular precisam ser definidos pelo responsável/jurídico (Bloco C).

Todos os dados ficam no projeto Supabase (Postgres e Storage privado) da região configurada no projeto. Acesso protegido por RLS; equipe da franqueadora exige MFA.

## Titulares e dados

| Titular | Dados | Onde | Finalidade | Quem acessa |
|---|---|---|---|---|
| Usuário (franqueado, equipe, franqueadora) | E-mail, senha (hash, no Auth), fatores MFA, último acesso | `auth.users`, `auth.mfa_factors` | Autenticação | Próprio usuário; serviço de autenticação |
| Usuário | Nome, telefone | `profiles` | Identificação no portal | Próprio; gestão da rede |
| Usuário | Vínculos (franquia, papel, status), convites | `memberships`, `invitations`, `staff_departments` | Autorização e escopo | Próprio; titular da franquia (equipe); gestão da rede |
| Franquia (empresa; CNPJ de empresário individual pode ser dado pessoal) | Razão social, CNPJ, e-mail e telefone de contato, CEP, endereço, data do contrato | `franchises` | Cadastro da franquia e contato oficial | Gestão da rede; membros da **própria** franquia (nenhuma outra franquia) |
| CPF do franqueado (franquia em pessoa física) | CPF | `franchise_private` (RLS: só `network.manage`) | Identificar o franqueado no cadastro e no contrato | **Só a gestão da rede**; nem os membros da própria franquia leem. Sem cópia na auditoria |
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

## Decisões (13/12/2026, delegadas pelo responsável à equipe técnica)

**Encarregado (DPO, art. 41):** Administração Franquia Boi Delivery, adm@boidelivery.com.br (informado pelo responsável). O contato é divulgado em `/privacidade` (link na tela de login). **Controlador:** a franqueadora Boi Delivery; razão social e CNPJ precisam ser preenchidos pelo jurídico no aviso.

> Estas decisões são uma proposta técnica coerente com o que o sistema faz hoje. **Não são parecer jurídico**: recomenda-se revisão do aviso e das bases legais pelo jurídico da franqueadora antes de ampliar o uso além do piloto.

### Bases legais (proposta)

| Finalidade | Base |
|---|---|
| Autenticação, vínculos, permissões, notificações | Execução do contrato de franquia (art. 7, V) |
| Comunicados, documentos, campanhas, treinamentos, onboarding, atendimento, sugestões | Execução do contrato (art. 7, V) |
| Leitura obrigatória, certificados, relatórios de uso | Execução do contrato e legítimo interesse da rede (art. 7, V e IX) |
| Auditoria, limites de custo, segurança | Legítimo interesse e cumprimento de obrigação (art. 7, II e IX) |
| Boi IA, Marketing Studio, mapa (provedores externos) | Execução do contrato; minimização: só o necessário é enviado |

### Retenção

| Dado | Prazo definido | Situação técnica |
|---|---|---|
| Conversas e mensagens do Boi IA | 180 dias | **Automático** (`boi-ia-retencao`, diário; ajustável em `/admin/ia`, 7 a 730 dias) |
| Notificações e histórico de entrega | 12 meses | Rotina de exclusão **a implementar** |
| Leituras, downloads, favoritos, progresso | Vínculo ativo + 24 meses | Rotina **a implementar** |
| Chamados, sugestões e anexos | 5 anos após o encerramento | Rotina **a implementar** |
| Auditoria (`audit_logs`) | 5 anos | Rotina **a implementar** |
| Perfil e vínculos de quem saiu da rede | 24 meses; depois anonimizar | Rotina **a implementar** |
| Peças do Studio | Franquia ativa + 24 meses | Rotina **a implementar** |

Só a retenção do Boi IA é aplicada pelo sistema hoje. As demais exigem migrations com exclusão em lote (ação destrutiva): ficam para um pedido específico, com autorização, depois do piloto. Até lá, o aviso público promete apenas o que existe (180 dias para o Boi IA; demais dados enquanto a franquia estiver ativa e pelo prazo necessário, com eliminação a pedido).

### Pedidos do titular (art. 18)

1. O titular escreve para adm@boidelivery.com.br; resposta em até **15 dias**.
2. O encarregado confirma a identidade pelo e-mail cadastrado e registra o pedido (data, tipo, resposta).
3. Execução por um superadmin: **acesso/portabilidade** (consulta às tabelas da seção "Titulares e dados" filtrada pelo `user_id`, entregue em CSV); **correção** (nome e telefone pelo perfil ou por `/admin/usuarios`); **eliminação** (revogar o vínculo em `/admin/usuarios`, depois remover ou anonimizar `profiles` e dados associados, mantendo o que for obrigação legal ou probatório). Não há autoatendimento nem rotina automatizada de exclusão por titular: é procedimento manual.

### Dados fora do Brasil

Banco, autenticação e arquivos: Supabase em **São Paulo (sa-east-1)**. Boi IA e automação (OpenAI) e Studio/Mapa (Google) processam fora do Brasil quando usados: transferência internacional (art. 33), informada no aviso. **Pendente para o jurídico:** conferir as cláusulas/contrato (DPA) dos dois provedores e a política de retenção deles. Os módulos de IA seguem desligados em produção até essa conferência e a decisão do responsável.

## Pendências restantes

1. ~~Jurídico: revisar o aviso (`/privacidade`) e validar as bases legais.~~ **Confirmado pelo jurídico da franqueadora** (informado pelo responsável, dez/2026). A razão social e o CNPJ do controlador (Boi Delivery Franchising LTDA, CNPJ 67.590.817/0001-38, Rua Independência, 3582, Sala 04, São José do Rio Preto/SP) foram fornecidos pelo responsável e entraram no aviso em 14/12/2026. Segue em aberto a revisão dos contratos com OpenAI e Google (transferência internacional).
2. Contratos/DPA da OpenAI e do Google.
3. ~~Implementar as rotinas de retenção marcadas acima~~ **Descartado pelo responsável em 13/12/2026.** Os prazos ficam como política (acima), mas só a retenção do Boi IA (180 dias) é aplicada pelo sistema; os demais dados são mantidos até alguém pedir a exclusão (procedimento manual da seção "Pedidos do titular"). Risco aceito: dados antigos ficam guardados além do prazo definido. O aviso público já promete só o que existe. Pode ser retomado a qualquer momento.
