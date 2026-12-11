# ADR-0009 — Marketing Studio: editor, renderização no servidor e IA visual

- **Status:** implementado na P5, aguardando aprovação no gate · **Data:** 11/12/2026

## 1. Editor: SVG próprio, em vez de Konva ou Fabric
**Contexto:** a ADR-0004 previa um spike entre Fabric 7.4 e Konva 10.14 (ambos MIT). O requisito decisivo é exportar no servidor (PRD FR-05 e `architecture.md`): a criação livre não pode sair do sistema antes da aprovação, e o template precisa ser validado pelo servidor. As Edge Functions rodam em Deno, sem `node-canvas`. Konva ou Fabric no servidor exigiriam outro motor (headless ou worker Node), com risco de a prévia e o arquivo final ficarem diferentes.

**Decisão:**
- A composição é um JSON versionado (`v: 1`) com camadas `image`, `text`, `shape`, `logo` e `qr`.
- Um único módulo TypeScript puro (`supabase/functions/_shared/studio/`), importado pelo front e pela Edge Function, converte a composição em SVG.
- O editor React desenha esse SVG e sobrepõe alças de seleção, movimento e redimensionamento. O servidor rasteriza o mesmo SVG com `@resvg/resvg-wasm` 2.6.2 (MPL-2.0) e gera JPG com `jpeg-js` 0.4.4 (BSD-3).
- Konva e Fabric não são instalados, o que também economiza cerca de 150 KB no pacote do editor.

## 2. Texto
- SVG não quebra linhas sozinho. A quebra é calculada pelo módulo compartilhado, com larguras de avanço por caractere tiradas das próprias fontes e `font-kerning="none"`; as linhas saem como `<tspan>` explícitos.
- Fontes: Inter e Nunito estáticas (OFL), as mesmas da interface. Os TTFs do servidor têm a tabela de nomes corrigida, porque os arquivos do Fontsource vêm com a família "Nunito ExtraLight ExtraBold".
- O opentype.js foi descartado: ele falha no shaping da Nunito (lookup tipo 6, formato 2).

**Spike, medido em 11/12/2026** (Node 22, peça 1080×1350 com foto JPEG, faixa, dois textos acentuados, logotipo PNG e marca d'água):

| Etapa | Tempo |
|---|---|
| Iniciar o wasm | 39 ms |
| Renderizar e gerar PNG | 289 ms |
| Gerar JPG | 105 ms |

PNG de 638 KB e JPG de 200 KB. Fica dentro do limite de CPU das Edge Functions. O tempo no runtime Deno será medido na implementação.

## 3. Exportação
A função `studio-export`:
1. revalida permissão, propriedade e vínculo ativo;
2. para template, confere que só os campos autorizados mudaram e que os valores respeitam os limites;
3. para criação livre, exige uma aprovação vigente da mesma versão (hash da composição) e sem revogação;
4. renderiza, grava no bucket privado e registra em `studio_exports`;
5. devolve uma URL assinada curta.

A prévia de criação não aprovada mostra a marca "RASCUNHO". Arquivos já baixados não podem ser recuperados; a revogação impede apenas exportações novas.

## 4. IA visual: Nano Banana 3
Fontes oficiais consultadas em 11/12/2026:
- https://aistudio.google.com/docs/image-generation, para onde redireciona o antigo `ai.google.dev`;
- https://aistudio.google.com/docs/pricing;
- o anúncio de 09/12/2026.

| Item | O que a documentação diz |
|---|---|
| Modelo | `gemini-nano-banana-3` |
| API | Interactions: `POST https://generativelanguage.googleapis.com/v1beta/interactions`, cabeçalhos `x-goog-api-key` e `Api-Revision: 2026-05-20` |
| Entrada | partes `text` e `image` em base64 |
| Saída | `response_format` com `mime_type` PNG ou JPEG, `aspect_ratio` e `image_size` de 1K a 8K; imagem volta em base64 |
| Edição | conversacional, com a imagem anterior na entrada |
| Máscara e fundo | edição por máscara e fundo transparente aparecem na documentação |
| Marcação | todas as imagens levam SynthID |
| Preço | cerca de US$ 0,0336 por imagem 1K e US$ 0,0504 por imagem 2K, sem camada gratuita |

Proporções 4:5 e 9:16 não foram confirmadas no trecho lido. O adaptador pede a proporção suportada mais próxima e o editor enquadra a imagem (recorte determinístico). Validar com a conta real.

**Decisões:**
- Adaptador HTTP sem SDK, com modelo e preço configuráveis no painel. Sem fallback silencioso.
- Chave somente em secrets (`GEMINI_API_KEY`).
- Geração e edição na P5. Remoção de fundo e máscara só serão anunciadas depois de testadas com a conta.
- O pedido ao modelo leva apenas o briefing e as imagens escolhidas pelo usuário, sem dados pessoais. O logotipo nunca é pedido ao modelo.

## 5. Limites e custos
`studio_settings` tem: desligado por padrão, modelo, preço por imagem, orçamento mensal e gerações por usuário por dia. Uma reserva atômica é feita antes da chamada, e cada geração fica registrada com status, custo, latência e erro sanitizado. É um controle interno, sem créditos.

## Alternativas descartadas
- **Konva/Fabric no cliente com exportação pelo navegador:** não impede a exportação antes da aprovação, nem garante validação no servidor.
- **Navegador headless no servidor:** serviço extra, mais custo e latência.
- **satori:** layout próprio de flexbox e sem edição livre de camadas.

## Ajustes feitos na implementação (11/12/2026)
- **Link de download relativo:** `studio-export` devolve `download_path` (`/storage/v1/object/sign/...&download=nome`) e o navegador o junta à `VITE_SUPABASE_URL`. A URL absoluta gerada dentro do runtime local apontava para o host interno `kong`.
- **Permissão de criar:** a RPC `studio_can_create()` (migration `20261214110000`) concentra a regra "usuário ativo com `studio.create` em escopo global ou em alguma franquia própria". As funções a chamam com o JWT do usuário.
- **Exportação sem aprovação:** responde **403** (`42501`), o mesmo código das demais recusas de permissão, em vez do 409 previsto.
- **Resvg no Deno:** funciona no edge runtime local; a exportação 1080×1350 de template com foto roda dentro do limite. O tempo exato no runtime da nuvem será medido na homologação.

## Separação em camadas (11/12/2026, pedido do responsável)
A rede não tem os arquivos em camadas das peças. A documentação oficial do Nano Banana 3 (https://aistudio.google.com/docs/image-generation, seção de decomposição; consultada em 11/12/2026) descreve:
- 3 a 6 camadas PNG de tela cheia, registradas (mesma posição e escala), num único pedido, só na v1beta;
- camada 0 = fundo opaco com as áreas escondidas reconstruídas; demais = elementos com transparência;
- a quantidade e os nomes vêm do texto do pedido (não há campo próprio nem rótulos na resposta);
- cada camada é cobrada como uma imagem; pode levar minutos (a documentação sugere 300 s de timeout).

**Decisões:**
- Função `studio-layers`: valida a sessão e a permissão, lê a imagem com as regras do usuário, reserva o custo de N imagens (`studio_reserve(..., p_images)`) e responde 202. O trabalho segue em segundo plano (`EdgeRuntime.waitUntil`, limite de 400 s no plano Pro; uma conexão sem resposta cairia em 150 s), e o cliente acompanha `studio_generations`.
- Só os passos `model_output` contam; imagens de raciocínio são ignoradas. Menos de 2 camadas = falha, sem arquivos e com custo 0. Em falha no meio, os arquivos já gravados são apagados.
- O pedido manda textos, preços, selos e logotipos para camadas próprias, para serem apagados e refeitos como texto editável ou logotipo oficial (a regra "logotipo nunca pela IA" continua valendo para o que é publicado).
- Template (franqueadora com `content.edit`): camadas em `studio-brand/camadas/<geração>/`. Criação livre: ativos privados do usuário (`source = 'layer'`). No template oficial do franqueado a ação não aparece, porque mudaria a estrutura travada.
- O editor troca a imagem pelas camadas na mesma caixa e enquadramento. Se a proporção da foto não for uma das suportadas, o modelo usa a mais próxima e o enquadramento pode deslocar alguns pixels.

## Limite de CPU do render no servidor (11/12/2026, decisão do responsável)
**Contexto.** As Edge Functions do Supabase têm **2 s de CPU por requisição**. A validação na homologação mostrou que o resvg-wasm passa desse limite com 2 ou mais imagens grandes: a peça com camadas da IA (foto gerada + 4 camadas) era encerrada com "CPU Time exceeded" (HTTP 546) na prévia e na exportação. Medições:
- o custo é a **reamostragem**: o bicúbico (padrão) refaz a imagem inteira no tamanho desenhado, mesmo a parte recortada ou fora da tela (~330 ms/MP locais); decodificar custa ~45 ms/MP;
- o modo rápido (vizinho mais próximo) custa ~3× menos; comparado lado a lado em ampliação de 1,2× e redução de 0,96×, a diferença é imperceptível no tamanho real;
- a nuvem é 2 a 4× mais lenta que a medição local, com grande variação entre chamadas.

**Alternativas apresentadas:** (1) mover o render para uma função da Netlify (Node, sem o limite de 2 s de CPU); (2) manter no Supabase com limites. **Escolhida: (2).**

**Decisões:**
- `renderLoad()` (módulo compartilhado) estima a carga: decodificação da origem + desenho (modo rápido: área visível + resíduo pelo tamanho desenhado; bicúbico: tamanho desenhado inteiro). **Limite: 420**, calibrado na nuvem: prévias e exportações JPG com carga ≤ ~400 passaram 3/3 (1 foto de tela cheia + 1 camada; ou 1 foto com zoom 2); 534 falhou em 2 de 6; ≥ 691 falhou sempre.
- O render do servidor usa o modo rápido quando a escala é ≥ 0,6; reduções fortes mantêm o bicúbico (e desenham poucos pixels). O editor no navegador continua com a reamostragem do navegador.
- `studio-export` recusa com **422 `render_limit`** antes de renderizar. A prévia confere a carga da exportação em tamanho cheio (peça que não poderia ser exportada não vai para aprovação) e é gravada em 720 px.
- Só as fontes usadas pela peça (e a da marca RASCUNHO) são passadas ao resvg.
- `studio-layers` recorta a área transparente dos elementos separados (`_shared/png.ts`, inflate/deflate nativos) e devolve a posição do recorte; `explodeImageLayer` encaixa o recorte no mesmo lugar (escala, enquadramento e rotação). Selo e logotipo caem de 1120×895 para ~520×300 e ~190×190.
- Editor do franqueado e editor de template: aviso a partir de 80% do limite; acima de 100%, envio para aprovação, exportação e publicação de template ficam bloqueados, com a camada mais pesada apontada.

**Consequências:** peças com muitas fotos grandes, ou com zoom forte, precisam ser simplificadas. Camadas escondidas também contam (o render desenha todas). Se o limite se mostrar restritivo no uso real, a alternativa (1) continua disponível sem mudar o editor (o módulo de composição é o mesmo).
