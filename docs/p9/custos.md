# P9 — Custos de IA e mapa

Fonte: tabelas de uso da homologação (`ai_usage_events`, `studio_generations`, `map_usage_events`, `generation_jobs`), consultadas em 12/12/2026. São os valores que o portal calcula com os preços configurados; **a fatura de cada provedor é a referência final** e deve ser conferida pelo responsável.

## Consumo real na homologação (11 e 12/12/2026)

| Módulo | Uso | Custo registrado | Custo médio |
|---|---|---|---|
| Boi IA (gpt-5.4-mini) | 15 respostas · 7.357 tokens de entrada, 1.200 de saída | US$ 0,0107 | ≈ US$ 0,0007 por resposta |
| Boi IA (embeddings) | 6 indexações · 609 tokens | < US$ 0,0001 | desprezível |
| Boi IA sem fonte | 9 perguntas recusadas antes do modelo | US$ 0 | — |
| Marketing Studio (Nano Banana 3) | 14 imagens | US$ 0,87 | ≈ US$ 0,062 por imagem |
| Mapa (Google Places) | 4 buscas + 6 fichas | US$ 0,26 | US$ 0,035 por busca, US$ 0,02 por ficha |
| Automação editorial | 0 tarefas (desligada) | US$ 0 | ≈ 1 chamada do Boi IA por rascunho |
| **Total** | | **≈ US$ 1,14** | |

Falhas (9 no Boi IA, 3 no Studio, 1 na indexação) não geraram custo: aconteceram durante a configuração das chaves e foram registradas como falha.

## Tetos configurados hoje (homologação)

| Módulo | Situação | Teto |
|---|---|---|
| Boi IA | ligado | US$ 30/mês · 40 mensagens por pessoa por dia |
| Studio | desligado · **preço por imagem zerado** (precisa ser informado antes de ligar; o banco recusa ligar com preço 0) | US$ 30/mês · 20 imagens por pessoa por dia |
| Mapa | ligado | US$ 62/mês e **US$ 2/dia** · 100 pedidos por pessoa por dia |
| Automação | desligada nos dois módulos | US$ 5/mês cada · 3 posts e 2 campanhas por semana |

Ao atingir o teto, o módulo recusa novos pedidos e avisa o usuário; nada é cobrado além dele.

## Projeção para a rede (exemplo — ajustar com o número real de franquias e o uso do piloto)

Cenário de 50 franquias, por franquia e por mês: 60 respostas do Boi IA, 10 imagens do Studio, 20 buscas e 20 fichas do mapa.

| Módulo | Cálculo | Estimativa | Limitado pelo teto atual? |
|---|---|---|---|
| Boi IA | 50 × 60 × 0,0007 | ≈ US$ 2 | não |
| Studio | 50 × 10 × 0,062 | ≈ US$ 31 | sim: para em US$ 30 |
| Mapa | 50 × (20 × 0,035 + 20 × 0,02) | ≈ US$ 55 | o teto diário de US$ 2 (≈ US$ 60/mês) segura picos |
| Automação | ~20 rascunhos | < US$ 0,10 | não |
| **Total IA + mapa** | | **≈ US$ 90/mês** | máximo pelos tetos: US$ 132/mês |

Infraestrutura (fora desta tabela): plano Supabase Pro do projeto e Netlify, conforme contrato. Itens pagos opcionais ainda não contratados (antivírus, e-mail transacional, PITR, monitoramento de erros) estão no Bloco C.

## Recomendações

1. Informar o preço por imagem do Studio (≈ US$ 0,06 pelo consumo real) antes de ligá-lo em produção.
2. Rever os tetos depois de 30 dias de piloto, com o uso real por franquia (`/admin/relatorios` → custos).
3. Conferir a fatura do Google e da OpenAI com os valores acima no fim do mês.
