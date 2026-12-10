# ADR-0004 — Provedores e bibliotecas pendentes de spike

- **Status:** proposto (decisões adiadas com critério explícito) · **Data:** 10/12/2026

Nenhum recurso externo foi criado, nenhuma API paga foi chamada e nenhuma credencial foi solicitada na P0.

| Tema | Opções (PRD) | Critérios do spike | Quando | Bloqueio |
|---|---|---|---|---|
| Editor do Studio | Fabric.js 7.4 · Konva 10.14 | camadas, texto com quebra, travas por camada, desfazer/refazer, serialização JSON estável, exportação no servidor (node-canvas/headless), bundle, acessibilidade do painel, licença MIT | início da P5 (antecipável na P1 se aprovado) | — |
| IA visual | Gemini API · modelo Nano Banana 3 | acesso da conta, ID exato do modelo, edição por máscara, resolução, latência, preço por imagem, termos de uso | P5 | conta Google AI/Vertex e chave via secret manager |
| IA de texto e embeddings | OpenAI (modelo configurável) | qualidade pt-BR, custo, retenção de dados, região | P4 | chave via secret manager |
| Mapa e lugares | Google Maps + Places | quotas, restrição de chave, termos de cache/armazenamento, atribuição, custo por busca | P6 | chave restrita por domínio |
| Vídeo | Mux · Cloudflare Stream | URLs assinadas, legendas, custo de armazenamento/entrega, player acessível | P3 | conta do provedor |
| E-mail transacional | Resend ou equivalente | domínio verificado, custo, deliverability | P1/P2 | domínio e DNS |
| Backend | Supabase (Auth, Postgres, RLS, Storage, Cron) | plano (free vs. pago), região, backups/PITR, limites de Edge Functions para jobs | P1 | **autorização de criação de projeto e custo** |

Regra: sem fallback silencioso entre provedores. Indisponibilidade aparece para o administrador e a troca de provedor exige aprovação.
