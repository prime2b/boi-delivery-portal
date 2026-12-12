// PROVEDOR FALSO — USO EXCLUSIVO EM TESTES LOCAIS (PRD §9: mocks só em testes).
// Imita os endpoints /v1/embeddings e /v1/chat/completions (streaming SSE) da API compatível com OpenAI,
// de forma determinística, para testar ACL, citações, limites e falhas sem custo e sem chave real.
// - Embeddings: saco de palavras com hash em 1536 dimensões (textos com palavras em comum ficam próximos).
// - Chat: responde citando a fonte [1] com a primeira frase dela; "FALHA_PROVEDOR" na pergunta => HTTP 500.
// Uso: node tests/fixtures/fake-openai.mjs [porta]   (padrão 54399)
import http from 'node:http';

const port = Number(process.argv[2] ?? process.env.FAKE_OPENAI_PORT ?? 54399);
const STOP = new Set(['para', 'como', 'qual', 'quais', 'que', 'uma', 'com', 'dos', 'das', 'por', 'sobre', 'meu', 'minha', 'são', 'tem', 'pode']);

export function embedText(text) {
  const v = new Array(1536).fill(0);
  const words = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]{3,}/g) ?? [];
  for (const w of words) {
    if (STOP.has(w)) continue;
    let h = 2166136261;
    for (const ch of w) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    v[h % 1536] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

let lastChat = null; // última requisição de chat recebida, para os testes inspecionarem o prompt montado

// Automação editorial (JSON com schema). Palavras nas instruções da franqueadora controlam o cenário de teste:
// FALHA_PROVEDOR => 500; FALHA_CHAVE => 401; PROIBIDO_TESTE => texto com preço (a validação recusa); REPETIDO_TESTE => sempre o mesmo texto.
let seq = 0;
const ADJ = ['organizado', 'atento', 'acolhedor', 'cuidadoso', 'pontual', 'caprichado', 'eficiente', 'cordial', 'planejado', 'confiante', 'dedicado', 'prestativo'];
const NOUN = ['balcão', 'atendimento', 'domingo', 'cliente', 'pedido', 'corte', 'churrasco', 'bairro', 'equipe', 'vitrine', 'entrega', 'cardápio'];
function editorial(body) {
  const user = body.messages.at(-1).content;
  if (user.includes('FALHA_PROVEDOR')) return [500, { 'Content-Type': 'application/json' }, JSON.stringify({ error: { message: 'erro simulado' } })];
  if (user.includes('FALHA_CHAVE')) return [401, { 'Content-Type': 'application/json' }, JSON.stringify({ error: { message: 'Incorrect API key provided: sk-teste123' } })];
  const schema = body.response_format.json_schema.schema;
  const theme = schema.properties.theme.enum[0];
  const n = user.includes('REPETIDO_TESTE') ? 0 : ++seq;
  const a = ADJ[n % ADJ.length], b = NOUN[(n * 5) % NOUN.length], c = NOUN[(n * 7 + 3) % NOUN.length];
  const extra = user.includes('PROIBIDO_TESTE') ? ' Aproveite: kit por R$ 89,90 só nesta semana.' : '';
  const para = `Um ${b} ${a} faz diferença na rotina da franquia ${n}. Combine com a equipe como deixar o ${c} pronto antes do pico e revise o checklist do dia.`;
  let out;
  if (body.response_format.json_schema.name === 'feed_post') {
    out = { theme, title: `Rotina ${a}: ${b} e ${c} (${n})`, body: `${para}\n\n${para.replace('faz diferença', 'ajuda')}\n\nCompartilhe a ideia com o time e acompanhe os resultados na semana.${extra}`,
      category: 'boas_praticas', cta_route: '/portal/ensina', cta_label: 'Ver cursos' };
  } else {
    out = { theme, title: `Campanha ${b} ${a} ${n}`, concept: `O ${b} ${a} como momento de encontro da família.`, objective: `Lembrar o cliente do ${c} da franquia no fim de semana.`,
      briefing: `Peças com foto de cortes, tom acolhedor, destaque para o ${c}. Sem preços ou promoções.${extra}`,
      caption: `Seu ${b} merece um ${c} ${a}. Fale com a franquia mais perto de você e planeje o fim de semana.`, cta: 'Peça pelo app', headline: `${b} ${a}`.slice(0, 40),
      subheadline: `Planeje o ${c} do fim de semana` };
  }
  const json = JSON.stringify(out);
  const input = body.messages.reduce((t, m) => t + Math.ceil(m.content.length / 4), 0);
  return [200, { 'Content-Type': 'application/json' }, JSON.stringify({ id: `chatcmpl-falso-${n}`, choices: [{ message: { content: json } }],
    usage: { prompt_tokens: input, completion_tokens: Math.ceil(json.length / 4) } })];
}

const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {};
  if (req.url === '/__ultima-requisicao') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(lastChat)); return; }
  if (!String(req.headers.authorization ?? '').startsWith('Bearer ')) { res.writeHead(401).end(); return; }
  if (req.url === '/v1/embeddings') {
    const input = Array.isArray(body.input) ? body.input : [body.input];
    const data = input.map((t, index) => ({ index, embedding: embedText(String(t)) }));
    const tokens = input.reduce((n, t) => n + Math.ceil(String(t).length / 4), 0);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data, usage: { prompt_tokens: tokens, total_tokens: tokens } }));
    return;
  }
  if (req.url === '/v1/chat/completions' && body.response_format?.type === 'json_schema') {
    lastChat = body;
    const [st, h, b] = editorial(body);
    res.writeHead(st, h).end(b);
    return;
  }
  if (req.url === '/v1/chat/completions') {
    lastChat = body;
    const last = body.messages.at(-1).content;
    if (last.includes('FALHA_PROVEDOR')) { res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'erro simulado' } })); return; }
    const first = /<fonte n="1"[^>]*>\n([\s\S]*?)\n<\/fonte>/.exec(last)?.[1] ?? '';
    const sentence = (first.split(/(?<=[.!?])\s/)[0] ?? first).trim();
    const answer = `Segundo as fontes oficiais, ${sentence} [1]`;
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const piece of answer.match(/.{1,12}/gs)) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      await new Promise((r) => setTimeout(r, 15));
    }
    const input = body.messages.reduce((n, m) => n + Math.ceil(m.content.length / 4), 0);
    res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: input, completion_tokens: Math.ceil(answer.length / 4) } })}\n\n`);
    res.end('data: [DONE]\n\n');
    return;
  }
  res.writeHead(404).end();
});
server.listen(port, '0.0.0.0', () => console.log(`fake-openai (somente testes) em :${port}`));
