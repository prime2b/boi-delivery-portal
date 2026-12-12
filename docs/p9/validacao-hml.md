# P9 — Validação na homologação (12/12/2026)

## O que foi publicado
- Migrations `20261218100000_relatorios`, `20261218110000_configuracoes`, `20261218120000_busca_global`, `20261218130000_notificacoes_preferencias` e `20261218140000_indices_fk` (97 índices), via `scripts/cloud-migrate.mjs`.
- Edge Function `platform-health` (nova). Sem login: 401.
- Front: `claude/p1` em `33001d9`. Manifesto servido como `application/manifest+json`; ícones 200.
- Paridade de segurança local × nuvem: **14/14**.

## Roteiro `tests/hml-p9.cjs` (dados `[TESTE P9]`, removidos ao final): 8/8
| Passo | Resultado |
|---|---|
| Busca global: titular A acha só o documento de A; titular B (mesmo pedindo a área do painel) só o de B; anônimo recusado | ok |
| Downloads: registra o próprio; recusa conteúdo de outra franquia e em nome de outra pessoa; franqueado não lê o registro | ok |
| Relatórios: franqueado 42501; gestor sem custos; superadmin com custos; download contado | ok |
| `platform-health`: 401 sem sessão; 403 franqueado e gestor; 200 superadmin, sem chaves na resposta. OpenAI e Gemini reais responderam à listagem gratuita de modelos | ok |
| Notificações: campanha e documento informativo pulados pela preferência; leitura obrigatória e chamado entregues; categoria obrigatória não pode ser desligada; histórico só para gestão | ok |
| Tela: titular busca no cabeçalho e abre o documento pelo teclado; perfil mostra a preferência gravada | ok |
| Tela: superadmin abre Relatórios, Configurações ("Testar conexões") e Notificações | ok |
| Site: manifesto e cabeçalhos de segurança (CSP, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy) | ok |

**Limpeza:** downloads, notificações, registro de entrega, preferências, 2 documentos, 4 vínculos, 4 usuários e 2 franquias. Restante `[TESTE P9]`: 0.
Capturas: `docs/p9/capturas-hml/`.

## Não feito
- **Backup/restauração com `pg_dump`:** este ambiente só alcança HTTPS; a conexão direta com o Postgres da homologação não resolve. Alternativas no Bloco C.
