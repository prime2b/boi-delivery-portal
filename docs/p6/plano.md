# P6 — Mapa de oportunidades (FR-02): plano

Autorizada pelo responsável em 11/12/2026. Decisões técnicas: ADR-0010. Branch `claude/p6`.

## Escopo
- **Territórios com área:** centro e raio definidos no painel (`/admin/territorios`).
- **Busca no portal (`/portal/oportunidades`):** categoria (açougue, casa de carnes, boutique de carnes, configuráveis), texto, bairro ou cidade, distância e avaliação mínima, sempre dentro dos territórios da franquia. Resultados no mapa do Google e em lista.
- **Ficha:** dados públicos atuais, fonte ("Google Maps"), horário da consulta, links de ligar, site e rota quando existirem, e "Parceria: desconhecida".
- **Dados próprios:** favoritos, notas da franquia e listas de visitas (ordem, situação "a visitar" ou "visitado", data). Não é um funil de vendas.
- **Roteiro de abordagem por IA:** sob demanda, com as regras do Boi IA (ADR-0010 §7).
- **Painel:** configuração (ligar, preços, orçamento, limite diário, sobreposição), categorias e uso.

## Dados (migration `20261215110000_mapa`)
- **Permissão:** `map.use` (titular, equipe, gestor, superadmin).
- **Territórios:** `territories` ganha `center_lat`, `center_lng`, `radius_m`.
- **Tabelas:** `map_settings`, `map_categories`, `map_usage_events` (reserva atômica), `opportunity_sightings`, `opportunity_favorites`, `opportunity_notes`, `visit_lists`, `visit_list_items`.
- **O que não se grava:** nome, endereço, telefone ou avaliação do Google.

## Edge Function `places`
Ações:
- `search`: escopo, reserva, Text Search, filtro pelo raio e registro dos lugares vistos;
- `details`: reserva, Place Details e conferência de que o lugar foi visto pela franquia;
- `approach`: roteiro por IA.

Usa um adaptador sem SDK. Nos testes, um provedor falso, somente em teste.

## Critérios de aceite (PRD)
1. O usuário localiza um estabelecimento real elegível, vê a ficha, favorita e cria uma lista de visitas. Exige a chave do Google e autorização de custo; até lá vale só o provedor falso em teste.
2. Busca fora do território é recusada no servidor (403), e salvar um lugar que não foi visto pela franquia é recusado.
3. Nenhum dado licenciado do Google é gravado; não há exportação em massa.
4. Sem integração, a ficha mostra "Parceria: desconhecida".
5. Limite diário e orçamento recusam antes de chamar o provedor; com o mapa desligado, nada é chamado.

## Dependências para o gate (autorização do responsável)
- Projeto Google Cloud com faturamento, Places API (New) e Maps JavaScript API habilitadas.
- Chave de servidor em Supabase > Edge Functions > Secrets (`GOOGLE_MAPS_API_KEY`), restrita à Places API (New).
- Chave de navegador restrita por domínio, cadastrada na Netlify (`VITE_GOOGLE_MAPS_BROWSER_KEY`).
- Estimativa: dentro das cotas gratuitas mensais (1.000 buscas Enterprise, 1.000 fichas e 10.000 carregamentos de mapa), a validação custa perto de zero; o orçamento interno conta o preço cheio.
