// Mapa de oportunidades — acesso a dados do navegador (ADR-0010). Autorização real: RLS + RPCs no banco e a Edge
// Function `places`, que confere o escopo territorial com o JWT antes de chamar o provedor.
// Dados do Google (nome, endereço, contato, avaliação) ficam só em memória nesta sessão; o banco guarda o ID do lugar.
import { useQuery } from '@tanstack/react-query';
import { functionsUrl, supabase } from '../../lib/supabase';

export type MapTerritory = { territory_id: string; name: string; city: string; state: string; center_lat: number; center_lng: number; radius_m: number;
  franchise_id: string | null; franchise_name: string | null; exclusive: boolean | null };
export type PlaceSummary = { place_id: string; name: string; address: string | null; short_address: string | null; lat: number | null; lng: number | null;
  type: string | null; business_status: string | null; maps_uri: string | null; rating: number | null; rating_count: number | null; neighborhood: string | null;
  attributions: { provider: string; uri: string | null }[]; distance_m?: number | null; shared_prospect?: boolean };
export type PlaceDetails = PlaceSummary & { phone: string | null; phone_intl: string | null; website: string | null; hours: string[] };
export type SearchResult = { results: PlaceSummary[]; next_page_token: string | null; discarded_outside: number; radius_m: number;
  center: { lat: number; lng: number }; fetched_at: string; source: string };
export type DetailsResult = { place: PlaceDetails; fetched_at: string; source: string };
export type ApproachResult = { script: string; citations: { n: number; title: string; link: string | null; version: number | null; page: number | null }[];
  official_sources: number; place_name: string };
export type MapStatus = { enabled: boolean; daily_limit: number; used_today: number };

export class MapError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

async function call<T>(body: unknown): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/places`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, 'x-correlation-id': crypto.randomUUID() },
    body: JSON.stringify(body),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new MapError(String(j.error ?? 'Falha ao consultar o mapa'), res.status, j.code as string | undefined);
  return j as T;
}

export const searchPlaces = (p: { territory_id: string; franchise_id: string | null; category_id: string | null; text: string; area: string;
  min_rating: number | null; max_km: number | null; page_token?: string | null }) => call<SearchResult>({ action: 'search', ...p });
export const placeDetails = (place_id: string, franchise_id: string | null) => call<DetailsResult>({ action: 'details', place_id, franchise_id });
export const approachScript = (place_id: string, franchise_id: string | null) => call<ApproachResult>({ action: 'approach', place_id, franchise_id });

// Lugares vistos nesta sessão (memória). Permite mostrar o nome em favoritos e listas sem gravar dados licenciados.
const memory = new Map<string, PlaceSummary>();
export const remember = (p: PlaceSummary) => { memory.set(p.place_id, { ...memory.get(p.place_id), ...p }); };
export const recall = (id: string) => memory.get(id);

export function useMapStatus() {
  return useQuery({
    queryKey: ['map-status'],
    queryFn: async () => { const { data, error } = await supabase.rpc('map_status'); if (error) throw error; return ((data ?? []) as MapStatus[])[0] ?? null; },
  });
}
export function useMapTerritories() {
  return useQuery({
    queryKey: ['map-territories'],
    queryFn: async () => { const { data, error } = await supabase.rpc('map_my_territories'); if (error) throw error; return (data ?? []) as MapTerritory[]; },
  });
}
export function useMapCategories() {
  return useQuery({
    queryKey: ['map-categories'],
    queryFn: async () => { const { data, error } = await supabase.from('map_categories').select('id,label').eq('active', true).order('position'); if (error) throw error; return data; },
  });
}

export const fmtDistance = (m: number | null | undefined) => (m == null ? '' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
export const routeUrl = (p: { place_id: string; lat: number | null; lng: number | null; name: string }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : p.name)}&destination_place_id=${encodeURIComponent(p.place_id)}`;
export const BUSINESS_STATUS: Record<string, string> = { OPERATIONAL: 'Em funcionamento', CLOSED_TEMPORARILY: 'Fechado temporariamente', CLOSED_PERMANENTLY: 'Fechado definitivamente' };

// ------------------------------------------------------------ Maps JavaScript API (só com chave de navegador)
// A chave do navegador é pública por natureza e deve ser restrita por domínio (HTTP referrer) e à Maps JavaScript API.
export const browserMapsKey = (import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined) ?? '';
const mapId = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GoogleNs = any;
let loading: Promise<GoogleNs> | null = null;
export function loadGoogleMaps(): Promise<GoogleNs> {
  if (!browserMapsKey) return Promise.reject(new Error('Sem chave do mapa'));
  const w = window as unknown as { google?: GoogleNs; __boiMapsReady?: () => void };
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google);
  loading ??= new Promise((resolve, reject) => {
    w.__boiMapsReady = () => resolve(w.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(browserMapsKey)}&v=weekly&loading=async&language=pt-BR&region=BR&callback=__boiMapsReady`;
    s.async = true;
    s.onerror = () => { loading = null; reject(new Error('Falha ao carregar o mapa')); };
    document.head.appendChild(s);
  });
  return loading;
}
export { mapId };
