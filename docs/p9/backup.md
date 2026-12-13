# P9 — Backup e restauração

## Homologação (consulta somente leitura, 12/12/2026)

Consulta pela API de gerenciamento do Supabase (`GET /v1/projects/{ref}/database/backups`), sem nenhuma alteração:

| Item | Valor |
|---|---|
| Região | sa-east-1 (São Paulo) |
| Backup diário físico | sim: 3 backups, todos `COMPLETED` (10, 11 e 12/12) |
| PITR (restauração a qualquer instante) | **desligado** (opcional e pago: decisão do Bloco C) |

Sem PITR, a perda máxima de dados é de até 24 horas (o intervalo entre backups diários).

Não fizemos restauração na homologação: ela substitui o banco inteiro e apagaria a validação em curso. **PITR: não contratado** (decisão do responsável em 12/12/2026); produção fica com o backup diário, perda máxima de até 24 horas. Também não há acesso direto ao banco a partir do ambiente de desenvolvimento (só HTTPS). Para testar a restauração de verdade na nuvem, a recomendação é **restaurar o backup num projeto novo e descartável** (recurso pago e externo, que depende de autorização).

## Teste de restauração executado (ambiente local, 12/12/2026)

Objetivo: provar que um dump lógico dos dados, aplicado sobre a estrutura recriada pelas migrations, devolve exatamente os mesmos dados e deixa o app funcionando.

1. Contagem de linhas de todas as tabelas dos schemas `public`, `auth`, `authz` e `storage`: **122 tabelas, 2.857 linhas**.
2. `pg_dump -Fc --data-only` desses schemas (220 KB).
3. `supabase db reset`: base apagada e recriada só pelas migrations.
4. `truncate` de todas as tabelas, seguido de `pg_restore --data-only --disable-triggers` (usuário `supabase_admin`; as FKs circulares documentos↔versões, posts↔versões e outras exigem `--disable-triggers`).
5. Nova contagem: **122 tabelas, 2.857 linhas; diferença zero** em relação ao passo 1.
6. Segredos do Vault recriados (não fazem parte do dump, de propósito) e E2E rodados sobre a base restaurada: **P1 18/18 e P9 8/8**.

Lições:
- Um dump só de `public` não restaura: as funções dependem de `authz`, e as políticas, de `auth` e `storage`. Sempre incluir os quatro schemas.
- Os segredos do Vault, os segredos das Edge Functions e os arquivos do Storage ficam fora do dump do banco. Precisam de inventário próprio (ver `docs/runbook.md`).
- Os arquivos do Storage (PDFs, imagens) não estão no backup diário do banco: no Supabase, os objetos do Storage ficam fora dos backups do Postgres. Recomenda-se cópia periódica dos buckets para produção (Bloco C).

## Procedimento recomendado para produção

- **Antes de cada migration em produção:** usar o backup diário mais recente (ou PITR, se contratado) como ponto de volta e anotar a hora.
- **Desastre:** painel do Supabase → Database → Backups → restaurar (afeta o projeto inteiro) ou restaurar para um projeto novo e apontar o front para ele (variáveis do Netlify).
- **Erro pontual de dados:** restaurar num projeto novo e copiar só as linhas afetadas.
- **Ensaio:** repetir este teste a cada trimestre, num projeto descartável.

## Teste de restauração na nuvem (DESCARTADO pelo responsável em 13/12/2026)

> O teste não será feito. O projeto descartável `boi-delivery-restore-teste` (`whjpkzjgzxgjhzdlmmjm`) só existia para ele; **continua existindo e custando ≈ US$ 0,32/dia até ser apagado**. O roteiro abaixo fica como referência caso o teste seja retomado.

Projeto `boi-delivery-restore-teste` (ref `whjpkzjgzxgjhzdlmmjm`, sa-east-1, Micro ≈ US$ 0,32/dia), autorizado em 12/12/2026 e **apagado ao final do teste**.

1. ✔ 29 migrations aplicadas e 25 franquias marcadoras criadas. Assinatura: `md5(string_agg(id||name order by id)) = be2aa233f5fbd33f3adb31aadd4cf52f`.
2. ✘ Pela API: ponto de restauração e restauração de backup físico respondem "This endpoint is unavailable at the moment"; o horário do backup só é ajustável no plano Enterprise. **Na organização atual, restaurar backup é uma operação de painel.** Isso vale também para a produção e está no runbook.
3. ⏳ Aguardar o próximo backup diário (até 24 h), que conterá os marcadores.
4. Apagar as franquias marcadoras e restaurar no painel: Database → Backups → backup mais recente → Restore.
5. Conferir que voltaram 25 franquias com a mesma assinatura, e as 29 migrations.
6. Apagar o projeto descartável.
