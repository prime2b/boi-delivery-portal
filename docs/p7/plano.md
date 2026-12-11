# P7 — Central de inovação e sugestões (FR-11): plano

Autorizada pelo responsável em 11/12/2026, em paralelo à P6. Branch `claude/p6`, com commits separados.

## Escopo
- **Portal `/portal/sugestoes`:** formulário privado (categoria, título, descrição, anexos), lista "Minhas sugestões" e detalhe com histórico. O autor recebe as respostas da franqueadora e pode complementar enquanto a sugestão está aberta.
- **Estados:** `recebida`, `em_analise`, `planejada`, `concluida`, `nao_aprovada`. Toda mudança de estado exige justificativa, que o autor vê.
- **Painel `/admin/sugestoes`:** fila com filtros (estado, categoria, responsável, franquia, texto), atribuição, prioridade interna, mudança de estado com justificativa, resposta ao autor e nota interna. Também a gestão das categorias.
- **Notificações:**
  - ao autor: mudança de estado e resposta;
  - à equipe responsável: nova sugestão e complemento do autor.
- **Sem comunidade:** sem votação, comentários entre franqueados, ranking ou contagem pública.

## Dados (migration `20261215100000_sugestoes`)
- **Permissão:** `suggestions.manage` (superadmin e gestor).
- **Tabelas:**
  - `suggestion_categories`;
  - `suggestions`: número, franquia, autor, categoria, título, descrição, estado, prioridade interna e responsável;
  - `suggestion_messages`: resposta, complemento e nota interna;
  - `suggestion_events`;
  - `suggestion_attachments`.
- **Storage:** bucket privado `suggestions`.
- **RLS:** o autor lê a própria sugestão só enquanto tiver vínculo ativo com a franquia. Quem tem `suggestions.manage` lê todas. Outro franqueado, inclusive da mesma franquia, não lê. Notas e eventos internos não aparecem ao autor.
- **Escrita:** só por RPC (`submit_suggestion`, `reply_suggestion`, `change_suggestion_status`, `assign_suggestion`, `set_suggestion_priority`, `add_suggestion_attachment`).

## Critérios de aceite
1. O franqueado envia uma sugestão com anexo e acompanha o estado e as respostas.
2. O administrador filtra, atribui, prioriza, responde e muda o estado com justificativa, e o autor é notificado.
3. Outro franqueado, inclusive da mesma franquia, não acessa a sugestão por SQL, API nem Storage.
4. A nota interna e a prioridade não aparecem ao autor.
5. Não existe votação, ranking nem interação entre franqueados.

## Testes
pgTAP (RLS e transições), API (acesso cruzado e Storage), E2E (fluxo ponta a ponta, axe e 360 px).
