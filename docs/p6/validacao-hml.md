# P6 e P7 — validação na homologação (12/12/2026)

Publicação autorizada pelo responsável em 12/12/2026 ("prossiga"). O **uso pago do Google não foi autorizado**: o mapa segue desligado, não há `GOOGLE_MAPS_API_KEY` nos segredos e nenhuma chamada ao provedor de lugares foi feita.

## O que foi publicado
- Migrations `20261215100000_sugestoes` (P7) e `20261215110000_mapa` (P6), via `scripts/cloud-migrate.mjs`.
- Edge Function `places` (nova) e `studio-export`, `studio-generate`, `studio-layers` republicadas (o contexto comum foi para `_shared/server.ts`; o comportamento não muda).
- Front: `claude/p1` avançou para `8851421` (fast-forward); a Netlify publicou o build com P6 e P7.
- Paridade de segurança local × nuvem: **idêntica (14/14)** — RLS, políticas, funções, grants (inclusive por coluna), permissões, buckets e cron.
- Estado na nuvem: 13 tabelas novas, todas com RLS; mapa desligado com preços 0; bucket `suggestions` privado; categorias de seed criadas.

## Roteiro (dados `[TESTE P6/P7]`, removidos ao final): 13/13
| Passo | Resultado |
|---|---|
| P7 · colaboradora envia sugestão com anexo no bucket privado | ok (anexo por URL assinada: 200) |
| P7 · titular da mesma franquia e de outra franquia não veem (tabela, anexo, Storage); autora não lê a prioridade | ok |
| P7 · gestor (MFA) muda status; sem justificativa é recusado; autora é notificada com a justificativa | ok |
| P6 · mapa nasce desligado, sem uso registrado | ok |
| P6 · titular vê só o território da própria franquia | ok |
| P6 · busca em território de outra franquia ou em nome de outra franquia: 403 | ok |
| P6 · busca no próprio território sem provedor configurado: 503 "O provedor de mapas ainda não foi configurado." (sem reserva nem custo) | ok |
| P6 · ficha e favorito de lugar não visto pela franquia: recusados | ok |
| P6 · nenhum uso nem custo registrado no mapa | ok |
| Telas · titular: Oportunidades mostra "Mapa indisponível no momento" | ok |
| Telas · colaboradora vê a sugestão com status, justificativa e anexo | ok |
| Telas · gestor vê a fila de sugestões | ok |
| Telas · superadmin: painel do mapa desligado e área do território em Territórios | ok |

**Limpeza:** anexo, sugestão, notificações, 5 vínculos, 2 territórios, 5 usuários e 2 franquias removidos. Conferência final: 0 franquias, territórios e sugestões `[TESTE P6/P7]`; mapa desligado.

## Achado e correção
No login com MFA pela automação, o Supabase recusou a verificação com "Challenge and verify IP addresses mismatch.": o proxy deste ambiente de testes troca o IP de saída entre requisições. Um usuário real só veria isso se trocasse de rede no meio da verificação (por exemplo, Wi-Fi → 4G), mas a mensagem aparecia em inglês. Agora aparece "Sua conexão mudou durante a verificação. Digite o código atual e tente de novo." (cada envio cria um desafio novo, então tentar de novo resolve). Coberto por teste unitário. O roteiro passou a repetir a verificação quando isso acontece.

## Pendente
- Autorização do uso pago do Google e cadastro das chaves (ver `README.md`, "Para o gate"); depois, ligar o mapa com orçamento baixo e validar uma busca real.
- Aprovação dos gates P6 e P7 pelo responsável.
