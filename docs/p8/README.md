# P8 — Automação editorial (PRD §7): resultado

Autorizada pelo responsável em 12/12/2026. Plano: `plano.md`. Decisões: ADR-0011. Branch `claude/p8`.

## Entregue
- **Configuração** na aba "Automação" de `/admin/conecta` e `/admin/marketing`: liga/desliga (desligada por padrão), dias e horário (Brasília), limite por semana, temas, tom, instruções, audiência, orçamento mensal e, no Marketing, público e até 4 templates oficiais. Só o superadmin (`editorial.automate`) altera; marketing vê somente leitura.
- **"Gerar rascunho agora"** (exige `content.edit`), histórico com situação, tentativas, custo e erro, e as ações Cancelar e Repetir.
- **Saída sempre em revisão humana:**
  - Boi Conecta: publicação `in_review`, origem IA, com a audiência da configuração; os revisores são notificados.
  - Marketing: campanha em rascunho, origem IA, em revisão; com template, as peças são renderizadas no servidor (texto só nos campos editáveis, CTA no campo de chamada).
- **Aprovação de campanha gerada:** "Aprovar versão", "Pedir ajustes" e "Rejeitar" (com motivo), "Reenviar para revisão". A aprovação guarda um hash do conteúdo; qualquer mudança de texto, vigência, público, peça ou audiência volta a campanha para revisão e a tira do ar. Publicar exige aprovação vigente. Campanhas manuais seguem como antes.
- **Agendador:** pg_cron a cada minuto cria a tarefa da janela do dia (chave única por tipo + janela) e acorda o worker por pg_net, com URL e segredo no Vault.
- **Worker `editorial-worker`:** claim com lease, reserva de orçamento antes de chamar o provedor, JSON estruturado, validação (temas, tamanhos, CTA interno, preço, promoção, estoque, saúde, parceiros, dados sem fonte, links e contatos), similaridade com o conteúdo dos últimos 60 dias, até 3 tentativas com backoff para falhas transitórias (timeout, 429, 5xx, rede) e falha terminal para chave inválida, recusa do modelo ou falta de preço configurado. Erros do provedor saem sanitizados.
- **Sem autopublicação:** nenhum caminho da automação aprova ou publica; desligar cancela as tarefas na fila e pede o cancelamento das que estão rodando.

## Verificação (Supabase local, provedor de texto FALSO, somente teste)
- pgTAP `08_automacao.test.sql`: **71/71** (suíte inteira 482/482 em base zerada).
- API `tests/api/editorial.test.ts`: **7/7**: permissões e liga/desliga; rascunho do feed em revisão com custo e prompt; recusa por preço; 500 com nova tentativa e 401 terminal sanitizado; similaridade; orçamento antes do provedor; agendador pg_cron → pg_net com peça renderizada e aprovação humana antes de publicar.
- Unit `tests/unit/editorial.test.ts`: **21/21** (schema, prompt com tags protegidas, padrões proibidos com acento, similaridade, preenchimento de template).
- E2E `tests/e2e/p8.cjs`: **6/6**, 6 telas sem problemas de acessibilidade nem rolagem horizontal (1440 e 360 px). Capturas em `capturas/`.
- Regressão: vitest completo 147/147, E2E P2 12/12, lint, typecheck e build limpos.

## Correções feitas durante os testes
- Falha 401 do provedor era tratada como transitória porque `ai.ts` converte todo erro em 502 para o cliente. `ProviderError` agora guarda o status real do provedor (`upstream`) e o worker classifica por ele.
- O aviso "Configuração salva." sumia porque o formulário é remontado com os dados novos; o aviso passou para o componente pai.
- `editorial.ts` deixou de importar `ai.ts` (que depende de Deno), para entrar no typecheck do Node.
- O provedor falso passou a variar o texto, para que rascunhos sucessivos não fossem recusados por similaridade.

## Homologação (12/12/2026, autorizada pelo responsável, automação desligada)
- Migration `automacao` aplicada; `pg_net` 0.20.4 instalado; agendador `editorial-tick` rodando a cada minuto sem criar tarefas (0 tarefas).
- Segredo do worker gerado na sessão, sem passar pelo chat, gravado no Vault (`editorial_worker_url`, `editorial_worker_secret`) e em Edge Functions > Secrets (`EDITORIAL_WORKER_SECRET`). A primeira tentativa de gravar o Secret pediu confirmação; o segredo foi gerado de novo e atualizado nos dois lugares.
- Função `editorial-worker` publicada. Checagens: sem login 401; segredo errado 401; chamada do banco com o segredo do Vault 202.
- Front publicado (`claude/p1`, commit `cb4e8ed`): a tela de automação está no ar.
- Paridade nuvem × local: 14/14.
- As duas configurações (Boi Conecta e Marketing) estão **desligadas**. Ligar exige autorização.

## Rollback
A migration `20261217100000_automacao` é aditiva, mas recria `publish_campaign` e a política `campaigns_insert`. Para reverter localmente: voltar à branch `claude/p6` e rodar `npm run db:reset`. Na nuvem, desligar as duas configurações já impede novas tarefas; `select cron.unschedule('editorial-tick')` para o agendador.
