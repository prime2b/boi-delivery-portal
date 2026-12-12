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

## Validação com o Google real (12/12/2026)
O responsável criou o projeto no Google Cloud com faturamento e cadastrou as duas chaves: `GOOGLE_MAPS_API_KEY` nos Secrets do Supabase e `VITE_GOOGLE_MAPS_BROWSER_KEY` na Netlify, restrita ao domínio. O mapa foi ligado só durante o roteiro, com preços de US$ 0,035 por busca e US$ 0,02 por ficha.

**Achado e correção.** Na primeira execução (6/8), a CSP (`script-src 'self'`) bloqueou o script do Google Maps no navegador. O `netlify.toml` passou a liberar só os domínios do Google Maps (`*.googleapis.com`, `maps.gstatic.com`, `*.ggpht.com` e as imagens e conexões necessárias), sem `'unsafe-eval'` (commit `0e06d0d`). Conferi a CSP nova no cabeçalho publicado.

**Execução final: 7/7**
| Passo | Resultado |
|---|---|
| Segredo do servidor e chave de navegador presentes (a chave aparece no JS publicado, como é esperado de uma chave de navegador) | ok |
| Busca "açougues", centro de Campinas, raio de 3 km | 16 a 17 resultados no raio; os que caíram fora foram descartados |
| Ficha com telefone, horário e status | ok |
| O banco guardou só os IDs dos lugares, sem nome, endereço nem avaliação | ok |
| Custo registrado: US$ 0,035 por busca e US$ 0,02 por ficha | ok |
| Navegador: o mapa carregou com os marcadores e o círculo do território; a ficha mostrou a fonte, o horário da consulta e "Parceria: desconhecida" | ok |
| Roteiro de abordagem do Boi IA, marcado como rascunho para revisar e sem preços inventados | ok |

Custo interno registrado: cerca de US$ 0,13 por execução (duas execuções), a preço cheio. Deve cair na cota gratuita mensal do Google. **Ao final, o mapa voltou a ficar desligado**, com preços 0, orçamento de US$ 50 e limite diário de 100. Os dados `[TESTE P6]` foram removidos; o histórico de uso foi mantido. Capturas ficam fora do git porque mostram dados do Google.

## Gate e mapa ligado (12/12/2026)
- P6 e P7 aprovadas pelo responsável.
- O responsável pediu orçamento de US$ 2 por dia. Como o portal só tinha teto mensal, entrou o **orçamento diário da rede** (`daily_budget_usd`, horário de Brasília; em branco = sem teto diário), conferido na reserva atômica junto com o mensal e o limite por usuário. Mensagem ao atingir: "Orçamento diário do mapa atingido. Tente amanhã."
- Homologação: mapa ligado com US$ 0,035 por busca, US$ 0,02 por ficha, teto diário de US$ 2 (cerca de 57 buscas por dia), teto mensal de US$ 62 e limite de 100 consultas por usuário por dia.

## Recomendado
- Recomendado: alerta de orçamento e cota diária no Google Cloud; Map ID próprio (`VITE_GOOGLE_MAPS_MAP_ID`; hoje usa `DEMO_MAP_ID`); incluir o domínio de produção na restrição da chave de navegador quando houver produção.
