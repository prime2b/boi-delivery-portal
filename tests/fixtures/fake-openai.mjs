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
let seq = Math.floor(Date.now() / 1000) % 100000;
// Frases variadas (sorteio determinístico pelo número da chamada) para que rascunhos sucessivos não pareçam repetidos.
const FRASES = [
  'Revise o checklist de abertura com a equipe antes do primeiro pedido.', 'Organize a vitrine logo cedo e confira as etiquetas.',
  'Combine pausas curtas no turno para manter o ritmo no pico.', 'Treine o novo colaborador acompanhando um atendimento completo.',
  'Separe os pedidos agendados do sábado na sexta à tarde.', 'Mantenha a câmara fria anotada em planilha simples.',
  'Converse com o entregador sobre rotas que evitam atrasos.', 'Fotografe o balcão arrumado para comparar ao longo do mês.',
  'Ouça o cliente antes de sugerir o corte para o churrasco.', 'Registre dúvidas frequentes e compartilhe no grupo da loja.',
  'Planeje a escala do domingo com uma semana de antecedência.', 'Confira embalagens e lacres antes de liberar cada entrega.',
  'Faça uma reunião rápida às segundas para alinhar prioridades.', 'Valorize quem cumpriu o padrão de atendimento na semana.',
  'Teste o tempo de preparo dos pedidos mais comuns.', 'Deixe o cardápio impresso legível e atualizado no balcão.',
  'Anote sugestões dos clientes do bairro num caderno próprio.', 'Cuide da limpeza das facas e tábuas entre os turnos.',
  'Use o Boi Ensina para revisar procedimentos com a equipe.', 'Prepare a loja para datas comemorativas com antecedência.',
  'Defina quem responde mensagens em cada horário.', 'Agradeça o cliente pelo nome ao entregar o pedido.',
  'Revise o estoque de sacolas e insumos toda quinta.', 'Compartilhe boas práticas que funcionaram na sua unidade.',
];
const ADJ = ['organizado', 'atento', 'acolhedor', 'cuidadoso', 'pontual', 'caprichado', 'eficiente', 'cordial', 'planejado', 'confiante', 'dedicado', 'prestativo'];
const NOUN = ['balcão', 'atendimento', 'domingo', 'cliente', 'pedido', 'corte', 'churrasco', 'bairro', 'equipe', 'vitrine', 'entrega', 'cardápio'];
function sorteio(n, k) {
  let x = (n * 2654435761 + 97) >>> 0;
  const idx = [...FRASES.keys()];
  for (let i = idx.length - 1; i > 0; i--) { x = (x * 1103515245 + 12345) >>> 0; const j = x % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, k).map((i) => FRASES[i]);
}
function editorial(body) {
  const user = body.messages.at(-1).content;
  if (user.includes('FALHA_PROVEDOR')) return [500, { 'Content-Type': 'application/json' }, JSON.stringify({ error: { message: 'erro simulado' } })];
  if (user.includes('FALHA_CHAVE')) return [401, { 'Content-Type': 'application/json' }, JSON.stringify({ error: { message: 'Incorrect API key provided: sk-teste123' } })];
  const schema = body.response_format.json_schema.schema;
  const theme = schema.properties.theme.enum[0];
  // REPETIDO_TESTE: mesmo texto para as mesmas instruções (o número sai do hash da linha com a palavra-chave).
  const rep = user.split('\n').find((l) => l.includes('REPETIDO_TESTE'));
  const n = rep ? [...rep].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 1_000_000 + 1_000_000 : ++seq;
  const a = ADJ[n % ADJ.length], b = NOUN[(n * 5) % NOUN.length], c = NOUN[(n * 7 + 3) % NOUN.length];
  const extra = user.includes('PROIBIDO_TESTE') ? ' Aproveite: kit por R$ 89,90 só nesta semana.' : '';
  const f = sorteio(n, 6);
  const para = `${f[0]} ${f[1]} ${f[2]}`;
  let out;
  if (body.response_format.json_schema.name === 'feed_post') {
    out = { theme, title: `Rotina ${a}: ${b} e ${c} (${n})`, body: `${para}\n\n${f[3]} ${f[4]}\n\n${f[5]}${extra}`,
      category: 'boas_praticas', cta_route: '/portal/ensina', cta_label: 'Ver cursos' };
  } else {
    out = { theme, title: `Campanha ${b} ${a} ${n}`, concept: `O ${b} ${a} como momento de encontro. ${f[0]}`, objective: `Lembrar o cliente do ${c} da franquia. ${f[1]}`,
      briefing: `Peças com foto de cortes, tom acolhedor, destaque para o ${c} e para a mesa em família. ${f[2]}${extra}`,
      caption: `${f[3]} ${f[4]} Fale com a franquia mais perto de você.`, cta: 'Peça pelo app', headline: `${b} ${a}`.slice(0, 40),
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
  if (req.method === 'GET' && req.url === '/v1/models') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ object: 'list', data: [{ id: 'modelo-falso', object: 'model' }] })); return; }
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
