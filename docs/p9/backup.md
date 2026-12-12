# P9 — Backup e restauração

## Homologação (consulta somente leitura, 12/12/2026)

Consulta pela API de gerenciamento do Supabase (`GET /v1/projects/{ref}/database/backups`), sem nenhuma alteração:

| Item | Valor |
|---|---|
| Região | sa-east-1 (São Paulo) |
| Backup diário físico | sim: 3 backups, todos `COMPLETED` (10, 11 e 12/12) |
| PITR (restauração a qualquer instante) | **desligado** (opcional e pago: decisão do Bloco C) |

Sem PITR, a perda máxima de dados é de até 24 horas (o intervalo entre backups diários).

Não fizemos restauração na homologação: ela substitui o banco inteiro e apagaria a validação em curso. Também não há acesso direto ao banco a partir do ambiente de desenvolvimento (só HTTPS). Para testar a restauração de verdade na nuvem, a recomendação é **restaurar o backup num projeto novo e descartável** (recurso pago e externo, que depende de autorização).

## Teste de restauração executado (ambiente local, 12/12/2026)

Objetivo: provar que um dump lógico dos dados, aplicado sobre a estrutura recriada pelas migrations, devolve exatamente os mesmos dados e deixa o app funcionando.

1. Contagem de linhas de todas as tabelas dos schemas `public`, `auth`, `authz` e `storage`: **122 tabelas, 2.857 linhas**.
2. `pg_dump -Fc --data-only` desses schemas (220 KB).
3. `supabase db reset`: base apagada e recriada só pelas migrations.
4. `truncate` de todas as tabelas, seguido de `pg_restore --data-only --disable-triggers` (usuário `supabase_admin`; as FKs circulares documentos↔versões, posts↔versões e outras exigem `--disable-triggers`).
5. Nova contagem: **122 tabelas, 2.857 linhas; diferença zero** em relação ao passo 1.
6. Segredos do Vault recriados (não fazem parte do dump, de propósito) e E2E P1 e P9 rodados sobre a base restaurada (resultado em `docs/progress.md`).

Lições:
- Um dump só de `public` não restaura: as funções dependem de `authz`, e as políticas, de `auth` e `storage`. Sempre incluir os quatro schemas.
- Os segredos do Vault, os segredos das Edge Functions e os arquivos do Storage ficam fora do dump do banco. Precisam de inventário próprio (ver `docs/runbook.md`).
- Os arquivos do Storage (PDFs, imagens) não estão no backup diário do banco: no Supabase, os objetos do Storage ficam fora dos backups do Postgres. Recomenda-se cópia periódica dos buckets para produção (Bloco C).

## Procedimento recomendado para produção

- **Antes de cada migration em produção:** usar o backup diário mais recente (ou PITR, se contratado) como ponto de volta e anotar a hora.
- **Desastre:** painel do Supabase → Database → Backups → restaurar (afeta o projeto inteiro) ou restaurar para um projeto novo e apontar o front para ele (variáveis do Netlify).
- **Erro pontual de dados:** restaurar num projeto novo e copiar só as linhas afetadas.
- **Ensaio:** repetir este teste a cada trimestre, num projeto descartável.
