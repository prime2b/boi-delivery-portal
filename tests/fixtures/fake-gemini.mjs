// PROVEDOR FALSO — USO EXCLUSIVO EM TESTES LOCAIS (PRD §9: mocks só em testes).
// Imita o endpoint POST /v1beta/interactions da Gemini API (Nano Banana 3) para testar o Studio sem custo e sem chave real.
// - Devolve um PNG determinístico (gradiente) na proporção pedida em response_format.aspect_ratio.
// - "Decompose this image into N separate" => N imagens (camada 0 opaca, demais RGBA), como a separação em camadas;
//   "CAMADA-UNICA" na descrição => só 1 imagem (separação não feita); "CAMADAS-GRANDES" => camadas e rascunho do
//   raciocínio em 1024×1280 com ruído (~5 MB cada), para testar a memória da função (estouro visto na homologação).
// - "COTA-ESGOTADA" => HTTP 429 de cota (como uma chave sem faturamento, visto na homologação em 11/12/2026).
// - "FALHA-PROVEDOR" no prompt => HTTP 500; "IMAGEM-INVALIDA" => base64 que não é imagem.
// - GET /__ultima-requisicao devolve a última requisição (sem os bytes de imagem) para inspeção do prompt.
// Uso: node tests/fixtures/fake-gemini.mjs [porta]   (padrão 54398)
import http from 'node:http';
import { png, pngNoise, pngRGBA } from './png.mjs';

const port = Number(process.argv[2] ?? process.env.FAKE_GEMINI_PORT ?? 54398);

let last = null;
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const c of req) raw += c;
  if (req.url === '/__ultima-requisicao') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(last)); return; }
  if (req.method !== 'POST' || req.url !== '/v1beta/interactions') { res.writeHead(404).end(); return; }
  const body = JSON.parse(raw || '{}');
  const text = (body.input ?? []).filter((i) => i.type === 'text').map((i) => i.text).join('\n');
  last = { headers: { key: !!req.headers['x-goog-api-key'], revision: req.headers['api-revision'] }, model: body.model, text,
    images: (body.input ?? []).filter((i) => i.type === 'image').map((i) => ({ mime_type: i.mime_type, bytes: Buffer.from(i.data, 'base64').length })),
    response_format: body.response_format };
  if (text.includes('COTA-ESGOTADA')) { res.writeHead(429, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'Rate limit exceeded for model gemini-nano-banana-3 (limit: 0 input tokens per minute on Free Tier). Please upgrade your tier at https://ai.dev/rate-limit.' } })); return; }
  if (text.includes('FALHA-PROVEDOR')) { res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'Falha simulada do provedor' } })); return; }
  const [a, b] = String(body.response_format?.aspect_ratio ?? '1:1').split(':').map(Number);
  const w = 256, h = Math.round((256 * b) / a);
  const dec = /Decompose this image into (\d+) separate/.exec(text);
  if (dec) {
    const n = text.includes('CAMADA-UNICA') ? 1 : Number(dec[1]);
    const big = text.includes('CAMADAS-GRANDES');
    const img = (i) => (big ? pngNoise(1024, 1280, i + 1) : i === 0 ? png(w, h) : pngRGBA(w, h, i));
    const content = Array.from({ length: n }, (_, i) => ({ type: 'image', mime_type: 'image/png', data: img(i).toString('base64') }));
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      id: `fake-${Date.now()}`, status: 'completed',
      steps: [{ type: 'thought', content: [{ type: 'image', mime_type: 'image/png', data: (big ? pngNoise(1024, 1280, 99) : png(w, h)).toString('base64') }] }, { type: 'model_output', content }],
    }));
    return;
  }
  const data = text.includes('IMAGEM-INVALIDA') ? Buffer.from('isto não é uma imagem válida, apenas texto de teste '.repeat(4)).toString('base64') : png(w, h).toString('base64');
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
    id: `fake-${Date.now()}`, status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data }] }],
  }));
});
server.listen(port, '0.0.0.0', () => console.log(`fake-gemini (somente testes) em :${port}`));
