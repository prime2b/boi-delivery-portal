// PROVEDOR FALSO — USO EXCLUSIVO EM TESTES LOCAIS (PRD §9: mocks só em testes).
// Imita POST /v1/places:searchText e GET /v1/places/{id} da Google Places API (New), sem custo e sem chave real.
// - Gera lugares fictícios ("[FALSO]") distribuídos em volta do centro do retângulo pedido: metade dentro do círculo
//   inscrito e alguns nos cantos do retângulo (fora do raio), para provar o filtro no servidor.
// - textQuery com "FALHA-PROVEDOR" => HTTP 500; "COTA" => HTTP 429; "VAZIO" => nenhum resultado.
// - Exige X-Goog-Api-Key e X-Goog-FieldMask; GET /__ultima-requisicao devolve a última requisição para inspeção.
// Uso: node tests/fixtures/fake-places.mjs [porta]   (padrão 54397)
import http from 'node:http';

const port = Number(process.argv[2] ?? process.env.FAKE_PLACES_PORT ?? 54397);
let last = null;
const known = new Map();

function place(id, name, lat, lng, i) {
  return {
    id, displayName: { text: `[FALSO] ${name}`, languageCode: 'pt-BR' }, formattedAddress: `Rua Fictícia, ${100 + i} - Centro`, shortFormattedAddress: `Rua Fictícia, ${100 + i}`,
    location: { latitude: lat, longitude: lng }, primaryTypeDisplayName: { text: 'Açougue' }, businessStatus: 'OPERATIONAL',
    googleMapsUri: `https://maps.google.com/?cid=${1000 + i}`, rating: 3.5 + (i % 3) * 0.5, userRatingCount: 10 + i,
    nationalPhoneNumber: `(19) 3000-00${String(i).padStart(2, '0')}`, websiteUri: i % 2 ? `https://exemplo-${i}.invalid` : undefined,
    regularOpeningHours: { weekdayDescriptions: ['segunda-feira: 08:00–18:00', 'domingo: Fechado'] },
    addressComponents: [{ longText: 'Centro', types: ['sublocality_level_1', 'sublocality', 'political'] }],
  };
}

const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const c of req) raw += c;
  if (req.url === '/__ultima-requisicao') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(last)); return; }
  const key = req.headers['x-goog-api-key'];
  const mask = req.headers['x-goog-fieldmask'];
  if (!key || !mask) { res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'missing key or field mask' } })); return; }
  if (req.method === 'POST' && req.url === '/v1/places:searchText') {
    const body = JSON.parse(raw || '{}');
    last = { kind: 'search', body, mask };
    const q = String(body.textQuery ?? '');
    if (q.includes('FALHA-PROVEDOR')) { res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'Falha simulada' } })); return; }
    if (q.includes('COTA')) { res.writeHead(429, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'Quota exceeded' } })); return; }
    if (q.includes('VAZIO')) { res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}'); return; }
    const r = body.locationRestriction?.rectangle;
    const lat = (r.low.latitude + r.high.latitude) / 2, lng = (r.low.longitude + r.high.longitude) / 2;
    const dLat = (r.high.latitude - r.low.latitude) / 2, dLng = (r.high.longitude - r.low.longitude) / 2;
    const page = body.pageToken ? 2 : 1;
    const out = [];
    for (let i = 0; i < 6; i++) {
      const f = 0.15 + i * 0.1; // dentro do círculo
      const id = `FakePlace${page}x${i}${Buffer.from(q).toString('hex').slice(0, 8)}`;
      const p = place(id, `Casa de Carnes ${page}-${i}`, lat + dLat * f, lng + dLng * f * 0.5, i);
      if (body.minRating && p.rating < body.minRating) continue;
      known.set(id, p); out.push(p);
    }
    for (let i = 0; i < 2; i++) { // cantos do retângulo: fora do raio
      const id = `FakeCorner${page}x${i}${Buffer.from(q).toString('hex').slice(0, 8)}`;
      const p = place(id, `Fora do raio ${i}`, lat + dLat * 0.97 * (i ? 1 : -1), lng + dLng * 0.97, 10 + i);
      known.set(id, p); out.push(p);
    }
    const fields = String(mask).split(',');
    const pick = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => fields.includes(`places.${k}`)));
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ places: out.map(pick), ...(page === 1 ? { nextPageToken: 'fakeNextPageToken123' } : {}) }));
    return;
  }
  const m = /^\/v1\/places\/([A-Za-z0-9_-]+)/.exec(req.url ?? '');
  if (req.method === 'GET' && m) {
    last = { kind: 'details', id: m[1], mask };
    const p = known.get(m[1]) ?? (m[1].startsWith('Fake') ? place(m[1], 'Lugar conhecido', -22.9, -47.06, 1) : null);
    if (!p) { res.writeHead(404, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'Not found' } })); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(p));
    return;
  }
  res.writeHead(404).end();
});
server.listen(port, '0.0.0.0', () => console.log(`fake-places em :${port}`));
