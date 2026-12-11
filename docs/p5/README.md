# P5 — Marketing Studio: resultado para aprovação (gate)

**Data:** 11/12/2026 · **Branch:** `claude/p5` · **Ambiente:** Supabase local, com provedor de imagem **falso** (`tests/fixtures/fake-gemini.mjs`, somente teste). Nenhuma chamada paga foi feita e nada foi aplicado na nuvem. Decisões técnicas: ADR-0009. Plano e critérios: `plano.md`.

## Entregue

| Área | Portal (franqueado com `studio.create`) | Painel (franqueadora) |
|---|---|---|
| **Projetos** | `/portal/studio`: grade de peças com miniatura e status, duplicar, excluir. "Nova peça" com duas abas: **Template oficial** (filtrável pela campanha, via "Abrir no Studio" na página da campanha) e **Criação livre** (nome e formato 1080×1080, 1080×1350 ou 1080×1920) | — |
| **Editor** | `/portal/studio/:id`: palco em SVG idêntico ao arquivo exportado, camadas (imagem, texto, forma, logotipo), arrastar, redimensionar pelos 4 cantos, setas (Shift = 10 px), rotação, opacidade, ordem, duplicar e excluir camada, recorte por enquadramento, desfazer/refazer (Ctrl+Z / Ctrl+Shift+Z ou Ctrl+Y), salvamento automático, renomear | `/admin/studio/templates/:id`: o mesmo editor, com fotos e logotipos oficiais; por camada, "Franqueado pode editar este texto" (rótulo, máximo de caracteres e de linhas) ou "…trocar esta imagem"; título, descrição, campanha, audiência; publicar versão imutável e arquivar |
| **Template oficial** | Só os campos liberados aparecem para edição, com contador de caracteres e linhas. Exporta PNG/JPG na hora, sem aprovação. "Liberar edição completa" converte em criação livre, com confirmação | — |
| **Criação livre** | Rascunho privado → "Enviar para aprovação" (gera a prévia no servidor) → aprovado, ajustes pedidos ou reprovado. Exporta só a versão aprovada (mesmo hash); qualquer edição depois volta para rascunho | `/admin/studio/aprovacoes`: pendentes e decididas, prévia com marca "RASCUNHO", aprovar, pedir ajustes ou reprovar (nota obrigatória), revogar. Aviso quando a peça é do próprio revisor, e o servidor recusa a autoaprovação |
| **Brand Kit** | Cores do kit como amostras no seletor de cor; logotipos oficiais como camada | `/admin/studio/brand-kit`: rascunho a partir da versão publicada, cores (padrão: paleta oficial), logotipos (upload), texto obrigatório, notas; publicar cria versão imutável |
| **IA visual** | "Gerar com IA" e "Editar com IA" (sobre imagem gerada ou enviada pelo próprio usuário). Mostra "N de M gerações restantes hoje" e, se desligada, "IA visual indisponível". Texto, preço e logotipo nunca são pedidos ao modelo | `/admin/studio/ia`: liga/desliga (desligada por padrão; não liga sem preço), modelo, preço por imagem, orçamento mensal, gerações por usuário por dia, uso do mês |
| **Separar em camadas com IA** | Na criação livre, com uma imagem selecionada: "Separar em camadas com IA" (3 a 6 camadas, elementos opcionais nomeados). A imagem vira fundo reconstruído + elementos com transparência, empilhados no mesmo lugar; Desfazer recupera a original | No editor de templates: mesma ação sobre fotos oficiais, gravando as camadas como **ativos oficiais** (`studio-brand/camadas/…`), utilizáveis pelos franqueados. Substitui os arquivos em camadas (PSD) que a rede não tem |
| **Exportação** | PNG ou JPG renderizado **no servidor** (`studio-export`, resvg-wasm) a partir da composição salva, entregue por URL assinada curta e registrado; notificação de aprovação ao autor | Histórico de exportações por projeto |

Sem créditos, saldo ou cobrança para o franqueado (fora de escopo).

## Verificações executadas (resultados reais)

| Comando | Resultado |
|---|---|
| `npm run typecheck` · `npm run lint` · `npm run build` | sem erros; o editor e o painel do Studio carregam sob demanda. O build avisa que o chunk `index` passa de 500 KB (874 KB sem gzip) |
| `npx supabase test db` (pgTAP) | **299/299** (224 até a P4 + **75 P5**, com o banco local recém-resetado) |
| `npx vitest run` (unit + API contra o stack local) | **93/93**: unit 25 (12 do Studio, incluindo a troca da imagem pelas camadas) e API 68 (**18 do Studio**, 5 deles de separação em camadas) |
| `node tests/e2e/p5.cjs` (Chromium, logotipo oficial real e foto da marca) | **13/13 passos** (inclui separar a foto do template em 4 camadas e desfazer); 10 telas com axe: **0 violações, 0 px de rolagem horizontal** |
| Regressão `npm run test:e2e` · `p2.cjs` · `p3.cjs` · `p4.cjs` | **18/18**, **12/12**, **15/15** e **13/13** passos, sem problemas de acessibilidade (rodada antes da separação em camadas, que só altera arquivos do Studio) |

Capturas: `docs/p5/capturas/` (inclui `export-template.png`, o arquivo de fato exportado pelo servidor, e o relatório bruto `relatorio-e2e.json`).

### O que os testes provam
- **Template:** alterar só o campo liberado exporta sem aprovação e o projeto continua "template". Mudar a fonte (fora do permitido) converte em criação livre no servidor.
- **Aprovação:** exportar criação livre sem aprovação dá **403**, inclusive por chamada direta à função. O autor não aprova a própria peça. Edição depois da aprovação e revogação bloqueiam novas exportações.
- **Isolamento:** titular B e colaborador sem `studio.create` recebem 404/403 para projeto, prévia, ativo e exportação de A (UI, API, SQL e Storage). Edição com IA só aceita ativo do próprio usuário.
- **IA:** desligada → 403; limite diário → 429; a geração 4:5 registra custo 0,0336 e leva o preâmbulo que proíbe texto, preço e logotipo; falha do provedor não cria ativo nem camada, e o erro aparece na tela.
- **Separação em camadas:** a foto vira 4 camadas privadas do usuário, com custo de 4 imagens reservado antes da chamada; a imagem de rascunho do passo de raciocínio do modelo é ignorada; outro usuário não separa o ativo de A (404); franqueado não grava camadas oficiais (403); a franqueadora grava em `studio-brand` e o franqueado consegue ler; resposta sem separação vira falha, sem arquivos e com custo 0; orçamento insuficiente para todas as camadas dá 429.
- **Persistência:** reabrir preserva a composição; desfazer/refazer e duplicar funcionam (passo E2E novo).

> **Limite honesto:** o provedor falso devolve uma imagem sintética. Ele não prova a qualidade das imagens do Nano Banana 3, as proporções 4:5/9:16 nem o formato real da resposta. Isso só pode ser verificado com a conta real (abaixo).

## Correções feitas durante a P5
- **Permissão de criar:** faltava uma regra única; criei a RPC `studio_can_create()` (migration `20261214110000`).
- **Link de download:** no ambiente local a URL assinada saía com o host interno `kong`; a função passou a devolver um caminho relativo.
- **Acessibilidade (defeitos anteriores à P5):** `LoadingRows` ganhou `role="status"` (atributo `aria-label` proibido em `div` sem papel).
- **Responsivo:** o palco estourava a largura em 360 px; corrigido com `min-width: 0` e `minmax(0, 1fr)`.

## Homologação
Publicada em 11/12/2026. Validação: `validacao-hml.md`. Sem IA: 6/6. Com IA: bloqueada porque a chave Gemini está num projeto sem faturamento (Free Tier); o sistema registrou as falhas sem custo.

## Fora desta entrega (decisão sua no gate)
Itens do plano que **não** foram implementados nesta rodada:
1. **Camada de QR Code.**
2. **Dimensões personalizadas** além dos três formatos.
3. **Briefing estruturado** (objetivo, público, texto, contexto regional em campos separados). Hoje é uma descrição livre, com o aviso de que texto e preço entram como camadas.
4. **Remoção de fundo e edição por máscara:** como previsto, só depois de validadas com a conta real.

**Separação em camadas (acrescentada a pedido em 11/12/2026):** usa a decomposição em camadas do Nano Banana 3, documentada em https://aistudio.google.com/docs/image-generation (3 a 6 camadas PNG de tela cheia; camada 0 = fundo reconstruído; cada camada cobrada como uma imagem, cerca de US$ 0,034 em 1K). Roda em segundo plano porque o provedor avisa que pode levar minutos. A qualidade real só será conhecida na validação com a conta.

Posso implementar 1 a 3 antes da aprovação ou deixá-los como melhoria posterior.

## Decisões para você
1. **Custo do Gemini (pago):** criar a chave em https://aistudio.google.com/apikey, com faturamento ativo (não há camada gratuita para imagem), e cadastrá-la você mesmo em Supabase > Edge Functions > Secrets da homologação com o nome `GEMINI_API_KEY` (nunca pelo chat). Custo ≈ US$ 0,034 por imagem 1K. Padrões: orçamento mensal e limite diário ajustáveis no painel; a IA sobe **desligada**.
2. **Validação com a conta real (depois de 1):** gerar e editar algumas imagens nos três formatos, conferir proporção, enquadramento e erro do provedor. Custo estimado: menos de US$ 1.
3. **Arquivos-fonte em camadas** (PSD, AI, Figma) das peças oficiais: se existirem, montar os templates fica mais fiel. Sem eles, os templates são montados no editor com fotos e logotipos exportados.

## Pendências e riscos
- **Fontes:** só Inter e Nunito (OFL). Outras fontes da marca exigem licença e arquivos.
- **Arquivos já baixados** não podem ser recuperados; a revogação só impede exportações novas.
- **Tempo de renderização na nuvem** ainda não medido (no local, dentro do limite).
- **Homologação:** subir a P5 exige aplicar 3 migrations (`studio`, `studio_can_create`, `studio_layers`), publicar `studio-generate`, `studio-layers` e `studio-export`, conferir a paridade de segurança e avançar a branch de deploy `claude/p1`. Também vai exigir um token temporário de gestão da Supabase, fornecido pelo mecanismo seguro.

## Rollback
Tudo está versionado na branch `claude/p5`, separada da homologação. As migrations são aditivas e a IA vem desligada por padrão. Localmente, `npm run db:reset` na branch `claude/p4` volta ao estado anterior. Na nuvem nada foi aplicado. Depois de publicada, desligar a IA no painel interrompe todo o uso pago imediatamente, e arquivar um template o retira do portal.
