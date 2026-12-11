# P6 — Mapa de oportunidades: resultado

Autorizada em 11/12/2026. Plano: `plano.md`. Decisões: ADR-0010. Branch `claude/p6`.

**Situação:** implementada e testada localmente com **provedor falso** (somente teste). Ainda **não** houve chamada ao Google: o uso real depende da sua autorização de custo e das chaves (ver "Para o gate").

## Entregue
- **Portal `/portal/oportunidades`** (permissão `map.use`: titular, equipe, gestor e superadmin):
  - escolha do território (só os da franquia, com área definida) e contador de consultas do dia;
  - busca por categoria (Açougues, Casas de carnes, Boutiques de carnes, configuráveis), texto, bairro, distância do centro e avaliação mínima;
  - resultados em lista com distância e avaliação; o mapa do Google aparece só com a chave de navegador; atribuição "Google Maps" sempre visível;
  - ficha com endereço, tipo, avaliação, situação, horário, ligar, site, rota, "Ver no Google Maps", **fonte e horário da consulta** e **"Parceria: desconhecida (sem integração com o sistema atual)"**;
  - favoritos (privados do usuário), notas da franquia (só o autor edita ou exclui) e listas de visitas (ordem, "visitado" com data, arquivar). Sem funil, etapas de venda ou exportação;
  - roteiro de abordagem pelo Boi IA sob demanda, com fontes oficiais filtradas pela permissão, sem inventar condições comerciais e marcado como rascunho a revisar.
- **Painel:**
  - `/admin/territorios`: centro e raio de cada território; atribuição exclusiva ou compartilhada;
  - `/admin/mapa` (`settings.manage`): ligar/desligar (exige preços), preço por busca e por ficha, orçamento mensal, consultas por usuário por dia, regra de território compartilhado (independente ou avisar), categorias e uso diário com custo estimado.
- **Segurança e licença:**
  - a função `places` confere o escopo territorial com o JWT do usuário **antes** de reservar custo ou chamar o provedor (403 fora do escopo);
  - o filtro pelo raio é feito no servidor; resultados fora do círculo são descartados;
  - o banco guarda só o **ID do lugar** e dados próprios (notas, listas). Nada de nome, endereço, telefone, avaliação ou coordenada do Google;
  - ficha, favorito, nota e lista só aceitam lugares vistos numa busca da própria franquia;
  - orçamento mensal e limite diário são reservados de forma atômica; falha do provedor não custa; reservas órfãs expiram em 15 minutos.

## Verificação (local, provedores falsos)
- pgTAP `07_mapa.test.sql`: **62/62** (escopo, MFA de rede, revogação, grants, orçamento, limite, reserva órfã, lugares vistos, favoritos/notas/listas, sobreposição, ausência de colunas licenciadas).
- API `tests/api/map.test.ts`: **8/8** (401/403 sem custo, retângulo e máscara de campos, filtro pelo raio, sem contato na lista, só IDs gravados, ficha só de lugar visto, aviso de território compartilhado, falha sem custo, limite diário 429).
- Unit `tests/unit/places.test.ts`: **3/3** (retângulo envolve o círculo; distância).
- E2E `tests/e2e/p6.cjs`: **9/9**, 9 telas, 0 problemas de acessibilidade ou rolagem horizontal (1440 e 360 px). Capturas em `capturas/`.
- Regressão: pgTAP completo 410/410 em base limpa · vitest 119/119 · lint, typecheck e build limpos · E2E P7 8/8.

## Correções durante o trabalho
- O PostgreSQL limita a repetição em regex a 255: `{10,300}` falhava. A validação do ID passou a ser regex sem contagem + `length between 10 and 300` (migration ainda não aplicada fora do ambiente local).
- A geometria foi separada em `_shared/geo.ts` (módulo puro) para o teste unitário não depender do Deno.
- `_shared/server.ts` concentra o contexto das Edge Functions (antes em `studio_server.ts`, que agora reexporta); testes de API do Studio seguem passando.

## Limitações conhecidas
- Sem a chave de navegador, não há mapa interativo (só lista). O E2E roda sem ela.
- O orçamento interno conta o preço cheio (sem descontar a cota gratuita) e não inclui o carregamento do mapa no navegador, que é controlado pela cota da chave no Google Cloud.
- `05_studio.test.sql` (P5) ainda falha em base com dados de execuções anteriores dos testes de API do Studio; passa após `npm run db:reset`. O `07_mapa` foi feito para passar nos dois casos.

## Para o gate (precisa da sua autorização)
1. Projeto Google Cloud com faturamento, Places API (New) e Maps JavaScript API habilitadas.
2. Chave de servidor restrita à Places API (New) em Supabase > Edge Functions > Secrets: `GOOGLE_MAPS_API_KEY`.
3. Chave de navegador restrita por domínio (homologação) e à Maps JavaScript API na Netlify: `VITE_GOOGLE_MAPS_BROWSER_KEY` (opcional `VITE_GOOGLE_MAPS_MAP_ID`).
4. Na homologação: migration, função `places`, ligar o mapa com preços e orçamento baixo, definir a área de um território e validar uma busca real.

## Rollback
A migration `20261215110000_mapa` é aditiva (novas tabelas e colunas). Desligar o mapa em `/admin/mapa` interrompe qualquer chamada ao provedor. Para reverter localmente, basta voltar ao commit da P7 e rodar `npm run db:reset`.
