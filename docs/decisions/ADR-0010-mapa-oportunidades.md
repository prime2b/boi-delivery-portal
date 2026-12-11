# ADR-0010 — Mapa de oportunidades: provedor, escopo territorial, armazenamento e custos

- **Status:** proposto em 11/12/2026 (P6). O uso pago do Google Maps Platform depende de autorização do responsável.
- **Data:** 11/12/2026
- **Fontes oficiais lidas em 11/12/2026:**
  - políticas do Places: https://developers.google.com/maps/documentation/places/web-service/policies
  - preços: https://developers.google.com/maps/billing-and-pricing/pricing e https://developers.google.com/maps/documentation/places/web-service/usage-and-billing
  - Text Search (New): https://developers.google.com/maps/documentation/places/web-service/text-search e a referência REST `places:searchText`

## 1. Provedor
**Decisão:** Google Places API (New) e Maps JavaScript API, como prevê o PRD §8, por adaptador HTTP sem SDK (`supabase/functions/_shared/places.ts`). Não há fallback silencioso: se o provedor falhar, o erro aparece na tela e fica registrado.

- **Busca:** Text Search (New) com `locationRestriction` retangular, `pageSize` 20 e no máximo 3 páginas (o limite do Google é 60 resultados).
- **Ficha:** Place Details (New).
- **Duas chaves:**
  - **Chave de servidor** (`GOOGLE_MAPS_API_KEY`): fica só nos Secrets das Edge Functions, restrita no Google Cloud à Places API (New) e com cota diária. Não pode ser restrita por domínio, porque é chamada pelo servidor.
  - **Chave de navegador** (`VITE_GOOGLE_MAPS_BROWSER_KEY`): pública por natureza, restrita por HTTP referrer aos domínios do portal e à Maps JavaScript API.
- **Sem chave:** a busca responde "indisponível" e a tela mostra o motivo. Sem a chave de navegador, não aparece mapa: a lista continua com a atribuição "Google Maps" e o link "Abrir no Google Maps". A política proíbe exibir conteúdo do Places em mapa que não seja do Google.

## 2. Escopo territorial no servidor
Os territórios (P1) ganham geometria: centro (latitude e longitude) e raio de 0,5 a 50 km, definidos pelo administrador.

- **Na busca:** a função `places` confere com o JWT do usuário que ele tem vínculo ativo com uma franquia atribuída ao território e a permissão `map.use`.
- **Filtro:** a função envia ao Google o retângulo que envolve o círculo e descarta no servidor os resultados fora do raio.
- **Equipe da franqueadora:** quem tem `territories.manage` pode buscar em qualquer território. O registro de uso guarda quem buscou.
- **Fora do território:** recusado com 403. Para liberar outra área, o administrador atribui o território à franquia.
- **Ao salvar:** favoritos, notas e itens de lista só aceitam lugares que a busca registrou para a franquia (`opportunity_sightings`: franquia, território, ID do lugar e data). Assim um ID enviado pelo cliente não fura o escopo.

## 3. Armazenamento e licença
Seguimos a política do Places: o ID do lugar pode ser guardado sem prazo; a latitude e a longitude, por até 30 dias; nomes, endereços e avaliações não podem ser copiados.

- **Guardamos:** o ID do lugar e dados próprios da rede (favorito, nota, lista de visitas, situação da visita, autor e datas).
- **Não guardamos:** nome, endereço, telefone, avaliação, horário nem coordenada do Google. A ficha e as listas buscam os dados atuais no Place Details na hora de exibir, e o navegador guarda o resultado só na memória da sessão.
- **Atribuição:** o mapa do Google já a exibe. Fora dele (lista e ficha), mostramos a atribuição "Google Maps" e as atribuições de terceiros que vierem na resposta. Não exibimos avaliações escritas nem fotos nesta fase, o que dispensa a atribuição por autor.
- **Exportação:** não há exportação em massa. A lista de visitas exporta só os dados próprios e o link do Google Maps de cada lugar.

## 4. Custos e limites (controle interno, sem créditos)
`map_settings` (linha única) guarda:
- se o mapa está ligado (padrão: desligado);
- o preço por busca e por ficha;
- o orçamento mensal;
- o limite diário por usuário;
- a política de sobreposição.

`map_reserve` serializa pela configuração e confere o limite do dia (fuso de São Paulo) e o orçamento do mês. Reservas órfãs expiram em 15 minutos, como no Studio.

- **Campos pedidos:** a busca pede campos da faixa Enterprise (`rating`, `userRatingCount`, `nationalPhoneNumber`, `websiteUri`, `regularOpeningHours`), porque o filtro e a lista mostram avaliações "quando disponíveis".
- **Preço:** a busca é cobrada como Text Search Enterprise (US$ 35 por 1.000 na primeira faixa, com 1.000 gratuitas por mês) e a ficha como Place Details Enterprise (US$ 20 por 1.000, também com 1.000 gratuitas).
- **Mapa:** carregar o mapa custa US$ 7 por 1.000 (Dynamic Maps, 10.000 gratuitas). O carregamento acontece no navegador e não passa pelo orçamento interno; o controle é a cota da chave de navegador no Google Cloud.
- **Estimativa:** o orçamento interno conta o preço cheio, sem descontar a cota gratuita. A conta real fica igual ou menor.

## 5. Sobreposição de territórios
Configurável em `map_settings.overlap_mode`:
- `independent` (padrão): cada franquia prospecta sem ver as outras;
- `flag_shared`: num território compartilhado (`exclusive = false`), o resultado mostra "Na lista de visitas de outra franquia deste território". O aviso usa só dados próprios da rede e não identifica qual franquia.

## 6. Parceria existente
Sem integração com o sistema operacional, toda ficha mostra "Parceria: desconhecida (sem integração com o sistema atual)". O portal não infere nem inventa vínculo.

## 7. Roteiro de abordagem (Boi IA)
Fica na função `places`, ação `approach`, e respeita os mesmos controles do Boi IA: o assistente precisa estar ligado e `ai_reserve`/`ai_finalize` contam o limite diário e o orçamento.

- **O que vai ao modelo:** os dados públicos atuais do lugar (nome, tipo e bairro) e os trechos oficiais que o usuário pode ver (`match_knowledge` com o JWT dele).
- **Regras do prompt:**
  - não inventar preço, condição, comissão, parceria ou número;
  - sem material oficial, entregar só a estrutura da conversa e avisar que as condições comerciais devem ser confirmadas com a franqueadora.
- **Resultado:** citações como no Boi IA. O roteiro não é gravado (contém dados do Google); o usuário pode copiar trechos para a própria nota.

## Riscos
- Termos e preços do Google mudam: conferir antes de ligar em produção.
- A cobertura de açougues e boutiques no Google varia por cidade.
- Ainda falta medir a qualidade da busca com a conta real.
