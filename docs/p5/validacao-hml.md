# P5 — Validação do Marketing Studio na homologação

**Data:** 11/12/2026 · **Ambiente:** https://boi-delivery-portal-hml.netlify.app (Supabase `ceaztzknfzncwtgmtisi`) · **Autorização:** publicação e validação com uso pago, dadas pelo responsável em 11/12/2026 ("sim, pode publicar e validar").

## Publicação
- 3 migrations (`studio`, `studio_can_create`, `studio_layers`) aplicadas via `scripts/cloud-migrate.mjs`; paridade de segurança local × nuvem **idêntica (14/14)**.
- Edge Functions `studio-export` v1, `studio-generate` v2 e `studio-layers` v2 publicadas (`--no-verify-jwt`; o token é validado dentro das funções).
- Front publicado pela branch `claude/p1` (Netlify), com as telas do Studio.
- Secret `GEMINI_API_KEY` presente (conferido pelo nome, sem ler o valor).

## Resultado com o Nano Banana 3 real: bloqueado pela conta do Google
Com a IA ligada temporariamente (US$ 0,0336/imagem, orçamento US$ 3, 10 gerações por dia), a geração e a separação em camadas, feitas pela interface publicada, foram recusadas pelo Google:

> HTTP 429: `Rate limit exceeded for model gemini-nano-banana-3 (limit: 0 input tokens per minute on Free Tier). Please upgrade your tier`

**Causa:** a chave pertence a um projeto do Google AI Studio **sem faturamento ativo** (Free Tier). O Nano Banana 3 não tem cota gratuita, então o limite é zero. Não é um defeito do portal.

**Comportamento do sistema (correto):** as 2 tentativas ficaram registradas como `failed`, com custo **US$ 0**, sem arquivo e sem camada. A reserva de orçamento foi liberada. A tela mostrou o erro, e a janela de separação não travou o editor.

**Correção feita:** a mensagem do provedor chegava crua ao franqueado (em inglês, com link). Agora o adaptador mostra uma mensagem em português e acionável ("A conta do provedor de imagem (Gemini) está sem cota ou sem faturamento ativo…"), e o detalhe técnico fica só no log da função. Coberto por teste de API (provedor falso com `COTA-ESGOTADA`). `studio-generate` e `studio-layers` foram republicadas (v2).

## Resultado sem IA (fluxo, render na nuvem, isolamento): 6/6, custo zero
Executado pela interface publicada (Chromium) com dados fictícios `[TESTE P5]`: 2 franquias, titulares A e B e um superadmin temporário com MFA real.

| Passo | Resultado |
|---|---|
| Titular A cria peça livre com foto enviada (WebP convertido no navegador) e texto; o painel de IA mostra "indisponível" | ✓ Exportar sem aprovação → **403** |
| Envio para aprovação, com prévia "RASCUNHO" renderizada pelo servidor na nuvem | ✓ 7,9 s |
| Superadmin (MFA) abre a prévia e aprova | ✓ |
| Titular A exporta JPG da versão aprovada, renderizada no servidor na nuvem | ✓ 5,8 s, 1080×1350, 237 KB, sem a marca RASCUNHO |
| IA desligada: geração e separação recusadas antes de chamar o provedor | ✓ 403 `disabled` nas duas |
| Titular B (outra franquia): exportar o projeto de A, separar o ativo de A, ler o projeto de A por SQL; titular A gravar camadas oficiais | ✓ 404, 404, 0 linhas, 403 |

Os tempos de prévia e exportação incluem a inicialização a frio da função (resvg-wasm e fontes) e ficam dentro do limite.

## Limpeza
Removidos projetos, versões, revisões, ativos, arquivos (`studio`, `studio-out`), notificações, memberships, os 6 usuários e as 4 franquias das duas rodadas. A configuração da IA visual voltou ao estado anterior (**desligada**, preço 0). Conferência final: 0 objetos do Studio no Storage, 0 projetos e nenhum registro `[TESTE P5]`. Permanecem só os 2 registros de geração com falha, sem usuário vinculado e com custo zero, como histórico de uso.

## Resultado com o Nano Banana 3 real (faturamento ativo): 2 rodadas
Executado depois que o faturamento foi ativado, com a IA ligada temporariamente (US$ 0,0336/imagem, orçamento US$ 3, 10 gerações por dia) e restaurada ao fim de cada rodada.

| Passo | Rodada 1 | Rodada 2 (após correção de memória) |
|---|---|---|
| Titular A gera 4:5 pela interface, pedindo "PICANHA R$ 49,90" escrito | ✓ 9,7 s, 895×1120, **sem texto nem preço** na imagem | ✓ 10,4 s, 895×1120 |
| Titular A separa a foto (boi na moto) em 4 camadas pela interface | ✗ função encerrada por **"Memory limit exceeded"**; geração presa em `reserved` | ✓ 44,7 s, US$ 0,1344 (= reservado); fundo opaco + 3 camadas com alfa (45%, 99% e 97% transparentes), nomeadas pelo pedido |
| Envio para aprovação com prévia RASCUNHO no servidor | ✗ (o modal da etapa anterior não fechou) | ✗ **"CPU Time exceeded" (HTTP 546)** no `studio-export`; a tela avisou que a prévia não foi gerada |
| Superadmin aprova / titular exporta JPG | ✗ dependentes | ✗ dependentes |
| API: geração 9:16 e edição da imagem gerada | ✓ 20,7 s e 16,1 s, 756×1344 | ✓ 15,3 s e 16,5 s |
| API: titular B não usa nada de A | ✓ 404/404/404/403 | ✓ 404/404/404/403 |
| Superadmin separa foto oficial do template em 3 camadas | ✓ 42,9 s, US$ 0,1008 | ✓ 39,2 s, US$ 0,1008 |

Custo registrado: US$ 0,2016 (rodada 1) + US$ 0,3360 (rodada 2). A separação interrompida da rodada 1 não registrou custo no portal; conferir na fatura do Google se as 4 camadas foram cobradas (até US$ 0,13).

**Qualidade da separação (verificada nos PNGs):** o fundo vem com as áreas escondidas reconstruídas; o personagem sai com recorte limpo; selo e logotipo saem em camadas próprias. As camadas de logotipo são reproduções feitas pela IA: o franqueado deve trocá-las pelo logotipo oficial do Brand Kit (camada "Logotipo").

### Defeito 1 (corrigido): memória na separação
`Uint8Array.from(atob(s), fn)` cria um array JS do tamanho de cada imagem. Medido no V8 com 4 camadas + rascunho do raciocínio (~1,9 MB cada): **~214 MB** de pico, que somados ao módulo de render (wasm e fontes importados sem necessidade) passam do limite de 256 MB. Correção (`56436b7`): `_shared/image_bytes.ts` sem dependências pesadas e decodificação direta (**~30 MB** no mesmo caso), mais teste de API com 6 camadas de ~5 MB. Republicadas `studio-layers`, `studio-generate` e `studio-export`.

### Defeito 2 (corrigido): CPU do render no servidor
As Edge Functions do Supabase têm limite de **2 s de CPU por requisição**. Medição local do render (resvg-wasm), 1080×1350:
- inicialização (wasm e fontes): ~0,55 s de CPU por requisição a frio;
- cada imagem grande desenhada com filtro de qualidade: ~0,27 s (decodificar custa só ~0,05 s);
- 1 imagem: ~0,7 s de render; 5 imagens (foto gerada + 4 camadas): ~1,9 s de render, ~2,8 s de CPU no total.

Com a separação em camadas, uma peça comum passa de 4 ou 5 imagens grandes, e a prévia e a exportação deixam de caber no limite. Isso exige decisão de arquitetura (ver ADR-0009).

**Decisão (11/12/2026, responsável):** manter o render no Supabase, com limites (ADR-0009). Correção (`4436bb4`):
- imagens desenhadas em escala ≥ 0,6 usam reamostragem rápida (cerca de 3× menos CPU; sem diferença visível em fotos);
- camadas separadas são recortadas ao conteúdo (um selo deixa de ser uma tela cheia transparente);
- só as fontes usadas pela peça são carregadas;
- **limite de carga** (`RENDER_LIMIT = 420`): o custo estimado de cada peça é conferido no editor e no servidor antes do render. Acima do limite, o envio, a publicação e a exportação ficam bloqueados e a tela diz qual camada pesa mais; o servidor responde 422 `render_limit` sem gastar CPU.

**Calibração na nuvem** (prévia em 1080 e exportação JPG, com o limite desligado temporariamente e depois restaurado): carga ≤ ~400 passou 3/3; 534 passou 3/6; ≥ 691 falhou sempre. O limite de 420 corresponde a cerca de 1 foto de tela cheia + 1 camada cheia, ou a uma foto com camadas recortadas; camadas escondidas também contam.

## Rodada 3 com o Nano Banana 3 real (após a correção): 8/8
| Passo | Resultado |
|---|---|
| Titular A gera 4:5 pela interface, pedindo texto e preço | ✓ 12,3 s no provedor, 895×1120, sem texto, US$ 0,0336 |
| Titular A separa a foto em 4 camadas | ✓ 41,9 s, US$ 0,1344; fundo opaco + boi na moto (tela cheia) + logotipo 111×114 + selo 198×199 recortados |
| Peça com a foto original + 4 camadas | ✓ aviso "Peça pesada demais" (136%) e envio bloqueado; após excluir a camada "Imagem", enviada com prévia RASCUNHO renderizada na nuvem em 7,4 s |
| Superadmin (MFA) aprova | ✓ |
| Titular A exporta JPG da versão aprovada | ✓ 8,6 s, 1080×1350, 275 KB, layout conferido visualmente |
| API: geração 9:16 e edição | ✓ 14,7 s e 16,1 s, 756×1344 |
| API: titular B não usa nada de A | ✓ 404/404/404/403 |
| Superadmin separa foto oficial do template em 3 camadas | ✓ 24,1 s, US$ 0,1008 |

Custo registrado: US$ 0,3360. Limpeza feita como nas rodadas anteriores; IA visual de volta a **desligada**, preço 0.

### Defeito 3 (corrigido): reserva órfã
A separação interrompida da rodada 1 deixou uma geração em `reserved`, que continuava ocupando orçamento. A migration `20261214130000_studio_expire_on_reserve` faz `studio_reserve` expirar reservas com mais de 15 minutos antes de reservar (pgTAP cobre). Aplicada na homologação; a órfã foi expirada (`failed / Reserva expirada`).

## Custos
Total registrado em `studio_generations` nas 3 rodadas: **US$ 0,8736**. A separação interrompida da rodada 1 pode ter custado até mais US$ 0,13 no Google: conferir na fatura.

## Pendente
- Conferir na fatura do Google o total das validações (esperado ≤ ~US$ 1,01).
