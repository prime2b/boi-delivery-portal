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

## Pendente
- **Ativar o faturamento** do projeto do Google AI Studio da chave (ou trocar por uma chave de projeto com faturamento) e repetir a parte com IA: geração 4:5 e 9:16, edição, separação em camadas (portal e template) e teste de que a IA não escreve texto ou preço. Custo estimado: cerca de US$ 0,35.
