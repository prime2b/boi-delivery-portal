# P4 — Boi IA: plano e critérios de aceite

**Autorizada em 11/12/2026.** Branch: `claude/p4` (a homologação só recebe a P4 após aprovação do gate). Resultado: `docs/p4/README.md`.

## Escopo (PRD FR-09, §8 e §9 IA)
1. **Base de conhecimento:** documentos (somente a versão vigente publicada), artigos oficiais escritos no painel (com audiência) e o texto das aulas de cursos publicados (tutor do Boi Ensina). Indexação com trechos, página e embeddings (pgvector); a versão substituída, o documento arquivado e o artigo/aula alterados saem do índice automaticamente.
2. **Recuperação com ACL antes do modelo:** a busca vetorial roda com o JWT do usuário; a política de leitura dos trechos reaproveita a visibilidade da fonte (audiência, franquia, vigência). Nenhum trecho de outra franquia chega ao prompt.
3. **Assistente:** página `/portal/ia` com streaming, parar geração, copiar, feedback 👍/👎, histórico privado, nova conversa e exclusão; abertura contextual a partir do documento e do curso (escopo restrito à fonte). Respostas citam documento, versão e página com link interno autorizado.
4. **Sem fonte = transparência:** se nenhum trecho autorizado for relevante, o modelo **não é chamado**; o usuário recebe a limitação e o atalho para o Atendimento.
5. **Prompt injection:** conteúdo recuperado vai delimitado como dado; instruções do sistema proíbem seguir ordens das fontes; sem ferramentas nem ações externas; links na resposta só para rotas internas citadas; imagens/HTML não são renderizados.
6. **Custos e limites:** liga/desliga (desligado por padrão), modelo e preços configuráveis, limite diário por usuário e orçamento mensal com reserva atômica antes da chamada; uso registrado sem conteúdo. Sem créditos ou cobrança.
7. **Painel `/admin/ia`:** configuração, artigos, saúde do índice e indexação, uso/custos por dia, feedback agregado (sem ler conversas) e testes de perguntas com fonte esperada.
8. **LGPD:** retenção configurável das conversas (purga diária) e exclusão pelo usuário.

## Decisões provisórias (ADR-0008)
- Provedor de texto/embeddings: **OpenAI** (PRD §8) por adaptador sem SDK; modelo de chat e preços configuráveis no painel; embeddings `text-embedding-3-small` (1536 dimensões).
- Extração de texto de PDF no navegador do administrador (pdf.js), com páginas; o servidor revalida permissão e grava os trechos.
- Testes automatizados usam um **provedor falso apenas em teste** (servidor local compatível com a API); a validação com o modelo real depende de chave e autorização de custo.

## Critérios de aceite (gate P4)
- [x] Resposta com fonte vigente (documento, versão e página) para pergunta coberta pela base
- [x] Consulta de outra franquia não recupera nem cita o documento privado (SQL, API e interface)
- [x] Pergunta sem evidência é respondida com transparência, sem chamar o modelo
- [x] Conteúdo revogado (versão substituída, documento arquivado) não aparece
- [x] Limite diário e orçamento mensal respeitados; IA desligada recusa perguntas; falha do provedor é registrada e visível
- [x] Conversas privadas: só o autor lê; exclusão funciona
- [x] Teste de injeção: instrução escondida em documento não altera o comportamento nem gera links externos (estrutural com provedor falso ✓; com o modelo real na homologação ✓, ver `validacao-hml.md`)
- [x] Lint, typecheck, build e testes passando
- [x] **Aprovação do responsável** (11/12/2026)
