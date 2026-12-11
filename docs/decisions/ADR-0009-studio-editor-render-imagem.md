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
