// Adaptador do provedor de lugares (PRD §8: MapProvider desacoplado). Provedor: Google Places API (New), HTTP sem SDK.
// A chave vem do secret GOOGLE_MAPS_API_KEY (restrita à Places API no Google Cloud); GOOGLE_PLACES_BASE_URL só é
// alterado em teste local (provedor falso). Sem fallback silencioso. Nada do que volta daqui é gravado no banco
// (ADR-0010 §3): a função devolve ao navegador e guarda apenas o ID do lugar.

export class PlacesError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

function config() {
  const key = Deno.env.get('GOOGLE_MAPS_API_KEY') ?? '';
  const base = (Deno.env.get('GOOGLE_PLACES_BASE_URL') ?? 'https://places.googleapis.com/v1').replace(/\/$/, '');
  return { key, base };
}
export const placesConfigured = () => config().key.length > 0;

// Campos pedidos (definem o SKU cobrado: o maior da lista — Enterprise por causa de rating e telefone).
const SEARCH_FIELDS = ['places.id', 'places.displayName', 'places.formattedAddress', 'places.shortFormattedAddress', 'places.location',
  'places.primaryTypeDisplayName', 'places.businessStatus', 'places.googleMapsUri', 'places.rating', 'places.userRatingCount',
  'places.attributions', 'nextPageToken'].join(',');
const DETAILS_FIELDS = ['id', 'displayName', 'formattedAddress', 'shortFormattedAddress', 'addressComponents', 'location', 'primaryTypeDisplayName',
  'businessStatus', 'googleMapsUri', 'rating', 'userRatingCount', 'nationalPhoneNumber', 'internationalPhoneNumber', 'websiteUri',
  'regularOpeningHours.weekdayDescriptions', 'attributions'].join(',');

type Raw = {
  id?: string; displayName?: { text?: string }; formattedAddress?: string; shortFormattedAddress?: string;
  location?: { latitude?: number; longitude?: number }; primaryTypeDisplayName?: { text?: string }; businessStatus?: string;
  googleMapsUri?: string; rating?: number; userRatingCount?: number; nationalPhoneNumber?: string; internationalPhoneNumber?: string;
  websiteUri?: string; regularOpeningHours?: { weekdayDescriptions?: string[] };
  addressComponents?: { longText?: string; types?: string[] }[];
  attributions?: { provider?: string; providerUri?: string }[];
};
export type Place = {
  place_id: string; name: string; address: string | null; short_address: string | null; lat: number | null; lng: number | null;
  type: string | null; business_status: string | null; maps_uri: string | null; rating: number | null; rating_count: number | null;
  phone: string | null; phone_intl: string | null; website: string | null; hours: string[]; neighborhood: string | null;
  attributions: { provider: string; uri: string | null }[];
};

const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
const httpsOnly = (u?: string) => (u && /^https:\/\//i.test(u) ? u : null);

function normalize(r: Raw): Place | null {
  if (!r.id || !PLACE_ID.test(r.id)) return null;
  const hood = r.addressComponents?.find((c) => c.types?.includes('sublocality') || c.types?.includes('sublocality_level_1') || c.types?.includes('neighborhood'))?.longText ?? null;
  return {
    place_id: r.id, name: (r.displayName?.text ?? '').slice(0, 200) || 'Sem nome', address: r.formattedAddress ?? null, short_address: r.shortFormattedAddress ?? null,
    lat: typeof r.location?.latitude === 'number' ? r.location.latitude : null, lng: typeof r.location?.longitude === 'number' ? r.location.longitude : null,
    type: r.primaryTypeDisplayName?.text ?? null, business_status: r.businessStatus ?? null, maps_uri: httpsOnly(r.googleMapsUri),
    rating: typeof r.rating === 'number' ? r.rating : null, rating_count: typeof r.userRatingCount === 'number' ? r.userRatingCount : null,
    phone: r.nationalPhoneNumber ?? null, phone_intl: r.internationalPhoneNumber ?? null, website: httpsOnly(r.websiteUri),
    hours: (r.regularOpeningHours?.weekdayDescriptions ?? []).slice(0, 7), neighborhood: hood,
    attributions: (r.attributions ?? []).filter((a) => a.provider).map((a) => ({ provider: a.provider!.slice(0, 120), uri: httpsOnly(a.providerUri) })),
  };
}

async function failure(res: Response): Promise<PlacesError> {
  let detail = '';
  try { detail = String(((await res.json()) as { error?: { message?: string } }).error?.message ?? ''); } catch { /* corpo não JSON */ }
  const safe = detail.replace(/AIza[0-9A-Za-z_-]+/g, '[chave]').slice(0, 200);
  return new PlacesError(`Provedor de lugares respondeu ${res.status}${safe ? `: ${safe}` : ''}`, res.status === 429 ? 429 : 502);
}

import { type Rect } from './geo.ts';
export { boundingRect, distanceM, type Rect } from './geo.ts';

export async function searchText(p: { textQuery: string; rect: Rect; minRating?: number | null; includedType?: string | null; pageToken?: string | null; signal?: AbortSignal }) {
  const { key, base } = config();
  const body: Record<string, unknown> = { textQuery: p.textQuery, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20, locationRestriction: { rectangle: p.rect } };
  if (p.minRating) body.minRating = p.minRating;
  if (p.includedType) body.includedType = p.includedType;
  if (p.pageToken) body.pageToken = p.pageToken;
  let res: Response;
  try {
    res = await fetch(`${base}/places:searchText`, {
      method: 'POST', signal: p.signal ?? AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': SEARCH_FIELDS },
      body: JSON.stringify(body),
    });
  } catch { throw new PlacesError('Provedor de lugares indisponível (tempo esgotado ou rede)', 504); }
  if (!res.ok) throw await failure(res);
  const data = (await res.json()) as { places?: Raw[]; nextPageToken?: string };
  return { places: (data.places ?? []).map(normalize).filter((x): x is Place => !!x), nextPageToken: data.nextPageToken ?? null };
}

export async function getPlace(placeId: string, signal?: AbortSignal): Promise<Place> {
  if (!PLACE_ID.test(placeId)) throw new PlacesError('Lugar inválido', 400);
  const { key, base } = config();
  let res: Response;
  try {
    res = await fetch(`${base}/places/${encodeURIComponent(placeId)}?languageCode=pt-BR&regionCode=BR`, {
      signal: signal ?? AbortSignal.timeout(15_000), headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': DETAILS_FIELDS },
    });
  } catch { throw new PlacesError('Provedor de lugares indisponível (tempo esgotado ou rede)', 504); }
  if (res.status === 404) throw new PlacesError('Lugar não encontrado no provedor', 404);
  if (!res.ok) throw await failure(res);
  const p = normalize((await res.json()) as Raw);
  if (!p) throw new PlacesError('O provedor devolveu um lugar inválido');
  return p;
}
