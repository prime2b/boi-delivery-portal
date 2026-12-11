# ADR-0008 — Boi IA: provedor, RAG com ACL, extração e controle de custos

- **Status:** aceito em 11/12/2026 com a aprovação da P4 (arquitetura, ACL, extração e controles). Uso pago autorizado em 11/12/2026: modelo `gpt-5.4-mini` (`gpt-5-mini` não consta na página oficial de preços), US$ 0,75 de entrada e US$ 4,50 de saída por 1M tokens. Validado com o modelo real na homologação em 11/12/2026 (10/10, ver `docs/p4/validacao-hml.md`) · **Data:** 11/12/2026

## 1. Provedor
**Decisão provisória:** OpenAI, conforme PRD §8, por adaptador HTTP sem SDK (`supabase/functions/_shared/ai.ts`), endpoints `chat/completions` (streaming) e `embeddings`. O modelo de chat e os preços por milhão de tokens são configurados pelo administrador. Não há valores fixos no código, porque a tabela oficial de modelos e preços muda. Embeddings: `text-embedding-3-small`, sempre com `dimensions: 1536`, para manter o índice compatível. **Sem fallback silencioso:** se o provedor falhar, o erro é registrado e exibido, e nenhum outro modelo é usado.
**Chave:** fica somente nos secrets das Edge Functions (`OPENAI_API_KEY`) e nunca no front ou no git. Sem chave, a função responde "indisponível". Consumir a API real depende de autorização de custo do responsável.

## 2. RAG com ACL antes do modelo
A busca (`match_knowledge`) é `SECURITY INVOKER` e roda com o JWT do usuário. A política de leitura de `knowledge_chunks` usa `authz.chunk_visible`, que reaproveita as funções de visibilidade já testadas: `document_visible` mais versão vigente, `article_visible` e `lesson_visible`/`course_visible`. Assim a ACL vale para o SQL direto, a API e a IA, e nenhum trecho não autorizado sai do banco. A gravação no índice é exclusiva do `service_role`, após a função `ai-index` revalidar `can_index_source` com o JWT de quem pediu.
**Revogação:** gatilhos removem os trechos quando a versão vigente muda, quando o documento ou curso sai de publicado e quando o artigo ou aula é editado ou excluído. Como defesa em profundidade, a política não retorna trecho de versão não vigente mesmo que ele sobre no índice.

## 3. Extração de texto
O PDF é extraído **no navegador do administrador** com pdf.js (`pdfjs-dist` 6.5, carregado só ao indexar), página a página, e enviado à função `ai-index`. Motivo: o runtime local das Edge Functions não baixa pacotes npm através do proxy do ambiente, e o administrador já tem acesso ao arquivo. Risco aceito: o texto indexado depende do cliente do administrador, que é um papel confiável e auditado. Artigos e aulas são lidos pelo próprio servidor. Outros formatos (Office e imagens) e PDFs digitalizados sem camada de texto não são indexados nesta fase; o painel mostra o motivo na linha da fonte.

## 4. Prompt injection e saída
Os trechos vão ao modelo delimitados como `<fonte n>` e marcados como dados. As instruções de sistema proíbem seguir ordens contidas nas fontes, revelar instruções ou inventar regras, números e políticas. Não há ferramentas nem ações. A interface renderiza a resposta como texto com marcação mínima: links somente para rotas internas das fontes citadas, e nenhuma imagem ou HTML.

## 5. Custos e limites
`ai_reserve` serializa pela linha de configuração e verifica: IA ligada, limite diário do usuário (fuso de São Paulo) e orçamento mensal (reservas pendentes contam pelo custo estimado). Depois da resposta, `ai_finalize` grava tokens e custo calculados com os preços configurados. Reservas órfãs expiram em 15 minutos. Isto é um controle interno, não uma carteira de créditos.

## 6. Privacidade
Conversas são legíveis só pelo autor, inclusive em relação ao superadmin. O painel vê apenas uso agregado e contagem de feedback. A retenção é configurável (padrão de 180 dias, com purga diária via pg_cron) e o usuário pode excluir conversas. Dados pessoais não são enviados ao provedor, apenas a pergunta e os trechos oficiais.

## 7. Testes de qualidade do painel (modo avaliação)
O administrador cadastra perguntas com a fonte esperada (ou "sem fonte") e as executa pelo `ai-chat` em modo `eval`, que não grava conversa. A busca desse modo é `match_knowledge_eval`, `SECURITY DEFINER` e executável **somente pelo `service_role`**: considera a base publicada inteira (só a versão vigente; artigos e cursos publicados), inclusive conteúdo restrito a franquias, para que o teste cubra o que os franqueados veem. A função só a usa depois de confirmar `ai.configure` com o JWT do solicitante. O chat do próprio administrador no portal continua filtrado pela ACL dele.
**Critério de aprovação objetivo:** passa quando a resposta cita a fonte esperada, ou quando o status é "sem fonte" nos casos sem resposta oficial. Nenhum modelo julga a própria resposta. Cada execução consome a cota diária e o orçamento.

## Verificação
- pgTAP (`04_ai.test.sql`, 41 testes), API (`tests/api/ai.test.ts`, 14) e E2E (`tests/e2e/p4.cjs`, 13 passos) usam o **provedor falso** de `tests/fixtures/fake-openai.mjs`, somente em teste. Ele valida ACL, citações, revogação, limites, privacidade e a montagem do prompt.
- O teste de injeção com o provedor falso é **estrutural**: prova que a instrução escondida chega ao modelo só como dado delimitado (a tag de fechamento injetada é removida) e que a interface não cria links externos. Ele **não** prova que o modelo real obedece às regras. Isso exige avaliar com o modelo real, após autorização de custo.
