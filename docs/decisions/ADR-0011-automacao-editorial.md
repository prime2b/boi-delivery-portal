# ADR-0011 — Automação editorial: agendador, tarefas, worker e aprovação

- **Status:** proposto em 12/12/2026 (P8).
- **Data:** 12/12/2026
- **Escopo:** PRD §7, somente Boi Conecta (`feed_post`) e Central de Marketing (`marketing_campaign`). Sem central multiagente.

## 1. Agendador e fila
- **pg_cron a cada minuto** chama `authz.editorial_tick()`: cria as tarefas cuja janela chegou (dia da semana + horário em America/Sao_Paulo, até 3 h depois do horário, para não gerar atrasados ao religar) e, se houver trabalho, acorda o worker por **pg_net**.
- **Chave única** `(kind, window_key)`: a janela agendada é `AAAA-MM-DDTHH:MM`; o pedido manual é `manual:<uuid>`. Disparo duplicado não cria outra tarefa. Um pedido manual pendente por tipo (evita clique duplo).
- **Limite semanal** de produção por tipo (tarefas não canceladas nem falhas na semana de Brasília).
- A URL e o segredo do worker ficam no **Vault** (`editorial_worker_url`, `editorial_worker_secret`); o mesmo segredo fica nos Secrets das Edge Functions (`EDITORIAL_WORKER_SECRET`). Sem eles, as tarefas ficam na fila e o painel mostra a espera.

## 2. Worker (`editorial-worker`)
- **Claim atômico** (`for update skip locked`) com lease de 3 min; lease vencido é retomado como nova tentativa e a reserva órfã é liberada.
- **Até 3 tentativas** para falha transitória (429, 5xx, timeout, JSON inválido, validação), com backoff de 1, 2 e 4 min. Falha terminal fica visível com o erro sanitizado; "Repetir" no painel cria nova rodada com a configuração vigente.
- **Orçamento mensal por tipo** com reserva atômica antes de chamar o provedor (estimativa por tokens × preços do Boi IA). Custo real gravado por tentativa (tokens, modelo, latência, ID do provedor, versão do prompt).
- **Uma saída por tarefa** (`generation_job_id` único em `feed_posts` e `campaigns`): retry não duplica rascunho. Não prometemos exactly-once da chamada ao provedor; a idempotência é da saída.
- **Nunca publica.** Desligar a automação cancela as tarefas na fila e pede cancelamento das em execução; a conclusão de uma tarefa cancelada não grava rascunho.
- Acionado também por "Gerar rascunho agora" (JWT com `content.edit`); o processamento segue em segundo plano (`EdgeRuntime.waitUntil`).

## 3. Geração e validação
- **Texto:** OpenAI pelo adaptador do Boi IA (modelo e preços de `ai_settings`), resposta em JSON com schema estrito.
- **Validação no servidor antes de gravar:** schema e tamanhos; tema dentro dos permitidos; CTA só para rotas internas `/portal/...`; **campos proibidos** (preço, R$, percentual, desconto, promoção, cupom, frete grátis, disponibilidade, alegações nutricionais ou de saúde, parceiros nomeados); notícias sem fonte; **similaridade** (Jaccard de palavras) com o conteúdo dos últimos 60 dias acima de 0,6 → nova tentativa.
- **Feed:** título, texto, categoria e CTA interno → publicação `in_review`, origem IA, audiência da configuração.
- **Marketing:** título, conceito, objetivo, briefing, legenda e CTA → campanha em rascunho, origem IA. **Peças:** segunda etapa da mesma tarefa, render determinístico no servidor dos templates oficiais escolhidos (P5), com o texto gerado só nos campos editáveis do template; logo e Brand Kit vêm da composição. Não usamos geração de imagem por IA nesta fase (custo e risco de marca); pode entrar depois com aprovação.

## 4. Revisão humana
- **Feed:** fluxo do P2 (versão imutável, aprovação referencia a versão, edição invalida aprovação e cancela agendamento).
- **Campanha gerada:** `review_status` (`generating`, `in_review`, `changes_requested`, `approved`, `rejected`) e `approved_hash` (textos, vigência, público, peças e audiência). `publish_campaign` exige aprovação com hash igual ao atual; qualquer edição material, peça nova ou mudança de audiência invalida a aprovação e tira a campanha do ar. Campanhas manuais seguem como no P2.
- Aprovar exige `content.approve` com MFA; o worker usa service role e não tem `auth.uid()`, então não aprova a própria saída.

## 5. Permissões
- `editorial.automate` (novo, superadmin): ligar, agenda, temas, tom, instruções, audiência, templates e orçamento.
- `content.edit`: gerar agora, cancelar e repetir tarefas; ver histórico e custo.

## Consequências
- Custos de texto baixos (centavos por rascunho), limitados por orçamento mensal e limite semanal. Automação desligada por padrão; ligar em homologação/produção exige autorização.
- Dependência de pg_net e Vault no projeto Supabase (disponíveis no plano atual).
