# P7 — Central de inovação e sugestões: resultado

Autorizada em 11/12/2026, em paralelo à P6. Plano: `plano.md`. Branch `claude/p6`.

## Entregue
- **Portal `/portal/sugestoes`:**
  - formulário privado com categoria, título, descrição e anexo;
  - lista "Minhas sugestões";
  - detalhe com o histórico (respostas e mudanças de status com justificativa);
  - complemento do autor enquanto a sugestão está aberta.
- **Painel `/admin/sugestoes`:**
  - fila com busca e filtros (status, categoria, responsável) e aviso de sugestões aguardando triagem;
  - detalhe com responsável e prioridade internos, nota interna, resposta ao autor e mudança de status com justificativa obrigatória;
  - gestão de categorias (criar, desativar e reativar).
- **Notificações:**
  - ao autor: mudança de status (com a justificativa) e resposta;
  - à equipe que tria: nova sugestão (todos com `suggestions.manage`, ou só o responsável quando há um);
  - ao responsável: atribuição e complemento do autor.
- **Privacidade:**
  - só o autor e quem tem `suggestions.manage` (superadmin e gestor) veem a sugestão; o titular da mesma franquia não vê;
  - prioridade e responsável ficam escondidos por grant de coluna, e a fila usa a RPC `admin_suggestions()`;
  - notas, anexos e eventos internos não aparecem ao autor;
  - a revogação do vínculo corta o acesso.
- **Sem comunidade:** sem votação, comentários entre franqueados, ranking nem contagem pública.

## Verificação
- pgTAP `06_sugestoes.test.sql`: **47/47**. Cobre RLS, colunas internas, transições, notificações, Storage, revogação e categorias.
- API `tests/api/suggestions.test.ts`: **4/4**. Cobre o acesso cruzado por REST, RPC e Storage (inclusive da mesma franquia) e o select das colunas internas.
- E2E `tests/e2e/p7.cjs`: **8/8**, com 7 telas e 0 problemas de acessibilidade ou rolagem horizontal (1440 e 360 px). Capturas em `capturas/`.

## Correção durante os testes
O primeiro E2E passou, mas a captura mostrou "Sem responsável": a atribuição não tinha sido gravada. O teste agora espera o campo ficar habilitado, escolhe a pessoa pelo ID (o nome "Gestor P7" se repetia entre execuções) e confere a gravação no banco.

## Homologação (12/12/2026)
Migration aplicada e front publicado; envio com anexo, isolamento (mesma franquia, outra franquia, Storage), mudança de status com justificativa e notificação validados com dados de teste removidos ao final. Detalhes em `docs/p6/validacao-hml.md`.

## Rollback
A migration `20261215100000_sugestoes` é aditiva. Para reverter localmente, basta voltar à branch `claude/p5` e rodar `npm run db:reset`.
