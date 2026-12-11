// P6 · Mapa de oportunidades (FR-02). Busca de estabelecimentos dentro dos territórios da franquia, ficha com fonte e
// horário da consulta, favoritos, notas e listas de visitas (dados próprios guardam só o ID do lugar) e roteiro de
// abordagem pelo Boi IA. Não é um CRM: sem funil, etapas de venda ou exportação de dados do provedor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Bot, Check, ExternalLink, Globe, ListPlus, MapPin, Navigation, Phone, Search, Star, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox } from '../../components/ui';
import {
  approachScript, browserMapsKey, BUSINESS_STATUS, fmtDistance, loadGoogleMaps, mapId, type MapTerritory, placeDetails, type PlaceSummary, recall, remember,
  routeUrl, type SearchResult, searchPlaces, useMapCategories, useMapStatus, useMapTerritories,
} from './api';

type Scope = { territory: MapTerritory; key: string };
const scopeKey = (t: MapTerritory) => `${t.territory_id}:${t.franchise_id ?? 'rede'}`;
const Attribution = () => <p className="xs muted" style={{ marginTop: 8 }}>Dados de lugares: <strong>Google Maps</strong>.</p>;

export default function Oportunidades() {
  const status = useMapStatus();
  const terr = useMapTerritories();
  const [tab, setTab] = useState<'buscar' | 'favoritos' | 'listas'>('buscar');
  const [scopeId, setScopeId] = useState('');
  const [sheet, setSheet] = useState<string | null>(null);
  const territories = useMemo(() => terr.data ?? [], [terr.data]);
  const scope: Scope | null = useMemo(() => {
    const t = territories.find((x) => scopeKey(x) === scopeId) ?? territories[0];
    return t ? { territory: t, key: scopeKey(t) } : null;
  }, [territories, scopeId]);
  const franchiseId = scope?.territory.franchise_id ?? null;

  const head = <PageHead title="Oportunidades" desc="Encontre açougues, casas e boutiques de carnes no seu território, salve favoritos e planeje visitas." />;
  if (status.isPending || terr.isPending) return <>{head}<div className="card"><LoadingRows /></div></>;
  if (status.error || terr.error) return <>{head}<div className="card"><StateBox kind="error" title="Não foi possível carregar" text={friendlyError(status.error ?? terr.error)} action={<button className="btn btn-secondary" onClick={() => { void status.refetch(); void terr.refetch(); }}>Tentar de novo</button>} /></div></>;
  if (!status.data?.enabled) return <>{head}<div className="card"><StateBox kind="unavailable" title="Mapa indisponível no momento" text="O mapa de oportunidades está desligado pela franqueadora. Favoritos e listas voltam a aparecer quando ele for ligado." /></div></>;
  if (!scope) return <>{head}<div className="card"><StateBox kind="empty" title="Nenhum território com área definida" text="Sua franquia ainda não tem território com área no mapa. Peça à franqueadora para definir o centro e o raio do território." /></div></>;

  return (
    <>
      {head}
      <div className="card card-pad row" style={{ justifyContent: 'space-between', marginBottom: 16, gap: 12 }}>
        <div className="field" style={{ minWidth: 260, flex: '1 1 260px', margin: 0 }}>
          <label htmlFor="op-scope">Território</label>
          <select id="op-scope" className="select" value={scope.key} onChange={(e) => setScopeId(e.target.value)}>
            {territories.map((t) => <option key={scopeKey(t)} value={scopeKey(t)}>{t.name} · {t.city}/{t.state}{t.franchise_name ? ` · ${t.franchise_name}` : ' · visão da franqueadora'}</option>)}
          </select>
        </div>
        <p className="small muted" style={{ margin: 0 }} aria-live="polite">Consultas hoje: <strong>{status.data.used_today}</strong> de {status.data.daily_limit}</p>
      </div>
      {scope.territory.exclusive === false && <div style={{ marginBottom: 12 }}><Alert tone="info">Este território é compartilhado com outra franquia.</Alert></div>}
      <div className="tabs" role="tablist" aria-label="Seções do mapa">
        {([['buscar', 'Buscar'], ['favoritos', 'Favoritos'], ['listas', 'Listas de visitas']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)} disabled={k !== 'buscar' && !franchiseId}>{l}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'buscar' && <SearchPanel key={scope.key} territory={scope.territory} onOpen={setSheet} />}
        {tab === 'favoritos' && franchiseId && <Favorites franchiseId={franchiseId} onOpen={setSheet} />}
        {tab === 'listas' && franchiseId && <VisitLists franchiseId={franchiseId} onOpen={setSheet} />}
      </div>
      {sheet && <PlaceSheet placeId={sheet} franchiseId={franchiseId} onClose={() => setSheet(null)} />}
    </>
  );
}

// ------------------------------------------------------------------ busca
function SearchPanel({ territory, onOpen }: { territory: MapTerritory; onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const cats = useMapCategories();
  const [f, setF] = useState({ category: '', text: '', area: '', maxKm: '', minRating: '' });
  const [pages, setPages] = useState<SearchResult[]>([]);
  const results = useMemo(() => pages.flatMap((p) => p.results), [pages]);
  const m = useMutation({
    mutationFn: (token: string | null) => searchPlaces({ territory_id: territory.territory_id, franchise_id: territory.franchise_id, category_id: f.category || null,
      text: f.text, area: f.area, min_rating: f.minRating ? Number(f.minRating) : null, max_km: f.maxKm ? Number(f.maxKm) : null, page_token: token }),
    onSuccess: (r, token) => { r.results.forEach(remember); setPages((p) => (token ? [...p, r] : [r])); void qc.invalidateQueries({ queryKey: ['map-status'] }); },
  });
  const valid = !!f.category || f.text.trim().length >= 2;
  const last = pages[pages.length - 1];
  return (
    <div className="stack">
      <form className="card card-pad stack-sm" onSubmit={(e) => { e.preventDefault(); if (valid) m.mutate(null); }} aria-label="Buscar estabelecimentos">
        <div className="form-grid">
          <div className="field"><label htmlFor="op-cat">Categoria</label><select id="op-cat" className="select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            <option value="">Qualquer (use o texto)</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
          <div className="field"><label htmlFor="op-text">O que procura (opcional)</label><input id="op-text" className="input" maxLength={80} value={f.text} placeholder="Ex.: cortes especiais" onChange={(e) => setF({ ...f, text: e.target.value })} /></div>
          <div className="field"><label htmlFor="op-area">Bairro (opcional)</label><input id="op-area" className="input" maxLength={60} value={f.area} placeholder={`Dentro de ${territory.city}`} onChange={(e) => setF({ ...f, area: e.target.value })} /></div>
          <div className="field"><label htmlFor="op-km">Distância do centro</label><select id="op-km" className="select" value={f.maxKm} onChange={(e) => setF({ ...f, maxKm: e.target.value })}>
            <option value="">Todo o território ({fmtDistance(territory.radius_m)})</option>{[1, 2, 5, 10, 20].filter((k) => k * 1000 < territory.radius_m).map((k) => <option key={k} value={k}>Até {k} km</option>)}</select></div>
          <div className="field"><label htmlFor="op-rating">Avaliação mínima</label><select id="op-rating" className="select" value={f.minRating} onChange={(e) => setF({ ...f, minRating: e.target.value })}>
            <option value="">Qualquer</option>{['3', '3.5', '4', '4.5'].map((r) => <option key={r} value={r}>{r.replace('.', ',')} ou mais</option>)}</select></div>
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="xs muted">Cada busca conta como uma consulta ao mapa. A busca fica restrita à área do território.</span>
          <button className="btn btn-primary" disabled={!valid || m.isPending}><Search size={16} aria-hidden="true" />{m.isPending ? 'Buscando…' : 'Buscar'}</button>
        </div>
      </form>
      {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
      {pages.length > 0 && (
        <div className="layout-main-aside" style={{ gridTemplateColumns: browserMapsKey ? 'minmax(0, 1fr) minmax(0, 1fr)' : undefined }}>
          <section className="card card-pad stack-sm" aria-label="Resultados">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: 'var(--text-md)' }}>{results.length} {results.length === 1 ? 'resultado' : 'resultados'}</h2>
              <span className="xs muted">Consultado em {fmtDateTime(last!.fetched_at)}</span>
            </div>
            {last!.discarded_outside > 0 && <p className="xs muted">{last!.discarded_outside} fora da área do território {last!.discarded_outside === 1 ? 'foi descartado' : 'foram descartados'}.</p>}
            {results.length === 0 ? <StateBox kind="empty" title="Nada encontrado nesta área" text="Tente outra categoria, outro bairro ou amplie a distância." /> : (
              <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {results.map((p) => <ResultRow key={p.place_id} p={p} onOpen={onOpen} />)}
              </ul>
            )}
            {last!.next_page_token && <button className="btn btn-secondary" disabled={m.isPending} onClick={() => m.mutate(last!.next_page_token)}>Carregar mais resultados</button>}
            <Attribution />
          </section>
          {browserMapsKey ? <PlacesMap territory={territory} places={results} onOpen={onOpen} /> : (
            <aside className="card card-pad"><p className="small muted">O mapa interativo aparece quando a chave do Google Maps para o navegador estiver configurada. A lista traz os mesmos resultados.</p></aside>
          )}
        </div>
      )}
    </div>
  );
}

function ResultRow({ p, onOpen }: { p: PlaceSummary; onOpen: (id: string) => void }) {
  return (
    <li className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <button type="button" className="link-btn" style={{ fontWeight: 600, textAlign: 'left', padding: 0, border: 0, background: 'none', color: 'var(--brand-primary)', cursor: 'pointer' }} onClick={() => onOpen(p.place_id)}>{p.name}</button>
          <div className="xs muted">{[p.type, p.short_address ?? p.address].filter(Boolean).join(' · ')}</div>
          <div className="chips" style={{ marginTop: 4 }}>
            {p.distance_m != null && <span className="badge"><MapPin size={12} aria-hidden="true" />{fmtDistance(p.distance_m)} do centro</span>}
            {p.rating != null && <span className="badge"><Star size={12} aria-hidden="true" />{p.rating.toFixed(1).replace('.', ',')} ({p.rating_count ?? 0})</span>}
            {p.business_status && p.business_status !== 'OPERATIONAL' && <span className="badge badge-warning">{BUSINESS_STATUS[p.business_status] ?? p.business_status}</span>}
            {p.shared_prospect && <span className="badge badge-info">Em lista de outra franquia do território</span>}
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => onOpen(p.place_id)}>Ver ficha</button>
      </div>
    </li>
  );
}

function PlacesMap({ territory, places, onOpen }: { territory: MapTerritory; places: PlaceSummary[]; onOpen: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const markers: any[] = [];
    (async () => {
      try {
        const g = await loadGoogleMaps();
        const { Map, Circle } = await g.maps.importLibrary('maps');
        const { AdvancedMarkerElement } = await g.maps.importLibrary('marker');
        if (cancelled || !el.current) return;
        const center = { lat: territory.center_lat, lng: territory.center_lng };
        const map = new Map(el.current, { center, zoom: 13, mapId, clickableIcons: false, streetViewControl: false });
        const circle = new Circle({ map, center, radius: territory.radius_m, strokeColor: '#781215', strokeWeight: 2, fillOpacity: 0.04, clickable: false });
        map.fitBounds(circle.getBounds());
        for (const p of places) {
          if (p.lat == null || p.lng == null) continue;
          const mk = new AdvancedMarkerElement({ map, position: { lat: p.lat, lng: p.lng }, title: p.name, gmpClickable: true });
          mk.addListener('click', () => onOpen(p.place_id));
          markers.push(mk);
        }
      } catch { if (!cancelled) setErr('Não foi possível carregar o mapa. A lista continua disponível.'); }
    })();
    return () => { cancelled = true; markers.forEach((m) => { m.map = null; }); };
  }, [territory, places, onOpen]);
  return (
    <section className="card" aria-label="Mapa dos resultados" style={{ overflow: 'hidden' }}>
      {err ? <div className="card-pad"><Alert tone="warning">{err}</Alert></div> : <div ref={el} style={{ width: '100%', height: 480 }} role="presentation" />}
    </section>
  );
}

// ------------------------------------------------------------------ ficha
function PlaceSheet({ placeId, franchiseId, onClose }: { placeId: string; franchiseId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['place-details', placeId, franchiseId], staleTime: 30 * 60_000, retry: false,
    queryFn: async () => { const r = await placeDetails(placeId, franchiseId); remember(r.place); void qc.invalidateQueries({ queryKey: ['map-status'] }); return r; },
  });
  const known = recall(placeId);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} wide title={q.data?.place.name ?? known?.name ?? 'Ficha do estabelecimento'}
      description="Dados públicos atuais do Google Maps. O portal guarda apenas o identificador do lugar e o que a sua franquia registrar.">
      {q.isPending ? <LoadingRows /> : q.error ? <Alert tone="danger">{friendlyError(q.error)}</Alert> : (() => {
        const p = q.data.place;
        return (
          <div className="stack">
            <div className="stack-sm">
              {p.address && <p className="small"><MapPin size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />{p.address}</p>}
              <div className="chips">
                {p.type && <span className="badge">{p.type}</span>}
                {p.rating != null && <span className="badge"><Star size={12} aria-hidden="true" />{p.rating.toFixed(1).replace('.', ',')} ({p.rating_count ?? 0} avaliações)</span>}
                {p.business_status && <span className={`badge ${p.business_status === 'OPERATIONAL' ? 'badge-success' : 'badge-warning'}`}>{BUSINESS_STATUS[p.business_status] ?? p.business_status}</span>}
              </div>
              <p className="small"><strong>Parceria:</strong> desconhecida (sem integração com o sistema atual).</p>
              {p.hours.length > 0 && <details><summary className="small" style={{ cursor: 'pointer' }}>Horário de funcionamento</summary><ul className="xs" style={{ margin: '6px 0 0 18px' }}>{p.hours.map((h) => <li key={h}>{h}</li>)}</ul></details>}
              <div className="row">
                {p.phone && <a className="btn btn-secondary btn-sm" href={`tel:${(p.phone_intl ?? p.phone).replace(/[^\d+]/g, '')}`}><Phone size={14} aria-hidden="true" />Ligar {p.phone}</a>}
                {p.website && <a className="btn btn-secondary btn-sm" href={p.website} target="_blank" rel="noopener noreferrer"><Globe size={14} aria-hidden="true" />Site</a>}
                <a className="btn btn-secondary btn-sm" href={routeUrl(p)} target="_blank" rel="noopener noreferrer"><Navigation size={14} aria-hidden="true" />Rota</a>
                {p.maps_uri && <a className="btn btn-secondary btn-sm" href={p.maps_uri} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" />Ver no Google Maps</a>}
              </div>
              <p className="xs muted">Fonte: Google Maps · consultado em {fmtDateTime(q.data.fetched_at)}{p.attributions.length ? ` · ${p.attributions.map((a) => a.provider).join(', ')}` : ''}</p>
            </div>
            {franchiseId ? (
              <>
                <div className="row"><FavoriteToggle placeId={placeId} franchiseId={franchiseId} /><AddToList placeId={placeId} franchiseId={franchiseId} /></div>
                <Notes placeId={placeId} franchiseId={franchiseId} />
              </>
            ) : <p className="xs muted">Favoritos, notas e listas são da franquia: abra o mapa por um território da franquia para usá-los.</p>}
            <Approach placeId={placeId} franchiseId={franchiseId} />
          </div>
        );
      })()}
    </Modal>
  );
}

function useMapFavorites(franchiseId: string) {
  const uid = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['map-favorites', franchiseId, uid],
    queryFn: async () => { const { data, error } = await supabase.from('opportunity_favorites').select('place_id,created_at').eq('franchise_id', franchiseId).order('created_at', { ascending: false }); if (error) throw error; return data; },
  });
}

function FavoriteToggle({ placeId, franchiseId }: { placeId: string; franchiseId: string }) {
  const qc = useQueryClient();
  const favs = useMapFavorites(franchiseId);
  const on = (favs.data ?? []).some((f) => f.place_id === placeId);
  const m = useMutation({
    mutationFn: async () => {
      const r = on ? await supabase.from('opportunity_favorites').delete().eq('franchise_id', franchiseId).eq('place_id', placeId)
        : await supabase.from('opportunity_favorites').insert({ franchise_id: franchiseId, place_id: placeId });
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['map-favorites', franchiseId] }),
  });
  return (
    <>
      <button className="btn btn-secondary btn-sm" aria-pressed={on} disabled={m.isPending || favs.isPending} onClick={() => m.mutate()}>
        <Star size={14} aria-hidden="true" fill={on ? 'var(--brand-accent)' : 'none'} />{on ? 'Favorito' : 'Favoritar'}
      </button>
      {m.error && <span className="xs" role="alert" style={{ color: 'var(--danger)' }}>{friendlyError(m.error)}</span>}
    </>
  );
}

function useVisitLists(franchiseId: string) {
  return useQuery({
    queryKey: ['visit-lists', franchiseId],
    queryFn: async () => {
      const { data, error } = await supabase.from('visit_lists').select('id,name,planned_for,archived,created_at,visit_list_items(id,place_id,position,status,visited_at)')
        .eq('franchise_id', franchiseId).order('archived').order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

function AddToList({ placeId, franchiseId }: { placeId: string; franchiseId: string }) {
  const qc = useQueryClient();
  const lists = useVisitLists(franchiseId);
  const [list, setList] = useState('');
  const open = (lists.data ?? []).filter((l) => !l.archived);
  const m = useMutation({
    mutationFn: async () => {
      const target = open.find((l) => l.id === list);
      const position = Math.max(0, ...(target?.visit_list_items ?? []).map((i) => i.position)) + 1;
      const { error } = await supabase.from('visit_list_items').insert({ list_id: list, place_id: placeId, position });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['visit-lists', franchiseId] }),
  });
  if (open.length === 0) return <span className="xs muted">Crie uma lista de visitas na aba “Listas de visitas” para adicionar este lugar.</span>;
  const already = open.find((l) => l.id === list)?.visit_list_items.some((i) => i.place_id === placeId);
  return (
    <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); if (list && !already) m.mutate(); }}>
      <label htmlFor="op-addlist" className="sr-only">Lista de visitas</label>
      <select id="op-addlist" className="select" style={{ minHeight: 36 }} value={list} onChange={(e) => { setList(e.target.value); m.reset(); }}>
        <option value="">Lista de visitas…</option>{open.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
      <button className="btn btn-secondary btn-sm" disabled={!list || already || m.isPending}><ListPlus size={14} aria-hidden="true" />{m.isSuccess ? 'Adicionado' : already ? 'Já está na lista' : 'Adicionar'}</button>
      {m.error && <span className="xs" role="alert" style={{ color: 'var(--danger)' }}>{friendlyError(m.error)}</span>}
    </form>
  );
}

function Notes({ placeId, franchiseId }: { placeId: string; franchiseId: string }) {
  const qc = useQueryClient();
  const uid = useAuth().session?.user.id;
  const [body, setBody] = useState('');
  const q = useQuery({
    queryKey: ['opportunity-notes', franchiseId, placeId],
    queryFn: async () => { const { data, error } = await supabase.from('opportunity_notes').select('id,body,author_id,created_at,updated_at').eq('franchise_id', franchiseId).eq('place_id', placeId).order('created_at', { ascending: false }); if (error) throw error; return data; },
  });
  const inv = () => qc.invalidateQueries({ queryKey: ['opportunity-notes', franchiseId, placeId] });
  const add = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('opportunity_notes').insert({ franchise_id: franchiseId, place_id: placeId, body: body.trim() }); if (error) throw error; },
    onSuccess: async () => { setBody(''); await inv(); },
  });
  const del = useMutation({ mutationFn: async (id: string) => { const { error } = await supabase.from('opportunity_notes').delete().eq('id', id); if (error) throw error; }, onSuccess: inv });
  return (
    <section className="stack-sm" aria-label="Notas da franquia">
      <h3 style={{ fontSize: 'var(--text-sm)' }}>Notas da franquia</h3>
      <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }}>
        <label htmlFor="op-note" className="sr-only">Nova nota</label>
        <textarea id="op-note" className="textarea" rows={2} maxLength={4000} placeholder="Ex.: falar com o gerente pela manhã." value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary btn-sm" disabled={!body.trim() || add.isPending}>Salvar nota</button></div>
      </form>
      {(add.error || del.error) && <Alert tone="danger">{friendlyError(add.error ?? del.error)}</Alert>}
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Sem notas" emptyText="As notas ficam visíveis para a equipe da sua franquia.">
        <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {(q.data ?? []).map((n) => (
            <li key={n.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <div><p className="small" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{n.body}</p><span className="xs muted">{fmtDateTime(n.created_at)}</span></div>
              {n.author_id === uid && <button className="icon-btn" aria-label="Excluir nota" disabled={del.isPending} onClick={() => del.mutate(n.id)}><Trash2 size={14} aria-hidden="true" /></button>}
            </li>
          ))}
        </ul>
      </QueryState>
    </section>
  );
}

function Approach({ placeId, franchiseId }: { placeId: string; franchiseId: string | null }) {
  const m = useMutation({ mutationFn: () => approachScript(placeId, franchiseId) });
  return (
    <section className="card card-pad stack-sm" style={{ background: 'var(--surface-muted)', boxShadow: 'none' }} aria-label="Roteiro de abordagem">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ fontSize: 'var(--text-sm)' }}><Bot size={16} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 4 }} />Roteiro de abordagem (Boi IA)</h3>
        <button className="btn btn-secondary btn-sm" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? 'Gerando…' : m.data ? 'Gerar de novo' : 'Gerar roteiro'}</button>
      </div>
      {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
      {m.data && (
        <>
          <Alert tone="warning">Rascunho gerado por IA a partir dos materiais oficiais. Revise antes de usar e confirme condições comerciais com a franqueadora.</Alert>
          <div className="small" style={{ whiteSpace: 'pre-wrap' }} aria-live="polite">{m.data.script}</div>
          {m.data.citations.length > 0 ? (
            <div className="xs"><strong>Fontes oficiais:</strong> {m.data.citations.map((c) => <span key={c.n}>[{c.n}] {c.link ? <a href={c.link}>{c.title}</a> : c.title}{c.version ? ` (v${c.version})` : ''} </span>)}</div>
          ) : <p className="xs muted">{m.data.official_sources === 0 ? 'Nenhum material oficial encontrado para este tema.' : 'O roteiro não citou materiais oficiais.'}</p>}
        </>
      )}
      {!m.data && !m.error && <p className="xs muted">Sugere abertura, perguntas e próximos passos com base nos materiais oficiais da rede. Não inventa preços nem condições.</p>}
    </section>
  );
}

// ------------------------------------------------------------------ favoritos e listas (dados próprios)
const SavedName = ({ id }: { id: string }) => <>{recall(id)?.name ?? 'Lugar salvo'}</>;

function Favorites({ franchiseId, onOpen }: { franchiseId: string; onOpen: (id: string) => void }) {
  const q = useMapFavorites(franchiseId);
  return (
    <div className="card card-pad stack-sm">
      <p className="xs muted">O portal guarda só o identificador do lugar. Abra a ficha para ver os dados atuais (conta como uma consulta).</p>
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhum favorito" emptyText="Favorite estabelecimentos pela ficha para encontrá-los aqui. Seus favoritos são só seus.">
        <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {(q.data ?? []).map((f) => (
            <li key={f.place_id} className="row" style={{ justifyContent: 'space-between' }}>
              <span className="small"><Star size={14} aria-hidden="true" fill="var(--brand-accent)" style={{ verticalAlign: '-2px', marginRight: 4 }} /><strong><SavedName id={f.place_id} /></strong> <span className="xs muted">· salvo em {fmtDate(f.created_at)}</span></span>
              <button className="btn btn-secondary btn-sm" onClick={() => onOpen(f.place_id)}>Ver ficha</button>
            </li>
          ))}
        </ul>
      </QueryState>
    </div>
  );
}

function VisitLists({ franchiseId, onOpen }: { franchiseId: string; onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const q = useVisitLists(franchiseId);
  const [f, setF] = useState({ name: '', date: '' });
  const inv = () => qc.invalidateQueries({ queryKey: ['visit-lists', franchiseId] });
  const create = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('visit_lists').insert({ franchise_id: franchiseId, name: f.name.trim(), planned_for: f.date || null }); if (error) throw error; },
    onSuccess: async () => { setF({ name: '', date: '' }); await inv(); },
  });
  const item = useMutation({
    mutationFn: async (a: { kind: 'status'; id: string; visited: boolean } | { kind: 'remove'; id: string } | { kind: 'swap'; a: { id: string; position: number }; b: { id: string; position: number } }) => {
      const r = a.kind === 'status' ? [await supabase.from('visit_list_items').update({ status: a.visited ? 'visitado' : 'a_visitar', visited_at: a.visited ? new Date().toISOString() : null }).eq('id', a.id)]
        : a.kind === 'remove' ? [await supabase.from('visit_list_items').delete().eq('id', a.id)]
        : [await supabase.from('visit_list_items').update({ position: a.b.position }).eq('id', a.a.id), await supabase.from('visit_list_items').update({ position: a.a.position }).eq('id', a.b.id)];
      const e = r.find((x) => x.error)?.error; if (e) throw e;
    },
    onSuccess: inv,
  });
  const archive = useMutation({
    mutationFn: async (a: { id: string; archived: boolean }) => { const { error } = await supabase.from('visit_lists').update({ archived: a.archived }).eq('id', a.id); if (error) throw error; },
    onSuccess: inv,
  });
  const err = create.error ?? item.error ?? archive.error;
  return (
    <div className="stack">
      <form className="card card-pad row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (f.name.trim().length >= 2) create.mutate(); }}>
        <div className="field" style={{ flex: '1 1 220px', margin: 0 }}><label htmlFor="vl-name">Nova lista de visitas</label><input id="vl-name" className="input" maxLength={80} placeholder="Ex.: Rota de terça – Centro" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor="vl-date">Data planejada (opcional)</label><input id="vl-date" type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <button className="btn btn-primary" disabled={f.name.trim().length < 2 || create.isPending}>Criar lista</button>
      </form>
      {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhuma lista de visitas" emptyText="Crie uma lista e adicione estabelecimentos pela ficha para planejar a rota.">
        {(q.data ?? []).map((l) => {
          const items = [...l.visit_list_items].sort((a, b) => a.position - b.position);
          const done = items.filter((i) => i.status === 'visitado').length;
          return (
            <section key={l.id} className="card card-pad stack-sm" aria-label={`Lista ${l.name}`} style={{ opacity: l.archived ? 0.7 : 1 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div><h2 style={{ fontSize: 'var(--text-md)' }}>{l.name}{l.archived && <span className="badge" style={{ marginLeft: 8 }}>Arquivada</span>}</h2>
                  <span className="xs muted">{l.planned_for ? `Planejada para ${fmtDate(l.planned_for)} · ` : ''}{done} de {items.length} visitados</span></div>
                <button className="btn btn-secondary btn-sm" disabled={archive.isPending} onClick={() => archive.mutate({ id: l.id, archived: !l.archived })}>{l.archived ? 'Reabrir' : 'Arquivar'}</button>
              </div>
              {items.length === 0 ? <p className="small muted">Lista vazia. Adicione lugares pela ficha.</p> : (
                <ol className="stack-sm" style={{ paddingLeft: 20, margin: 0 }}>
                  {items.map((i, idx) => (
                    <li key={i.id}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span className="small" style={{ textDecoration: i.status === 'visitado' ? 'line-through' : undefined }}><strong><SavedName id={i.place_id} /></strong>
                          {i.status === 'visitado' && <span className="xs muted"> · visitado em {fmtDate(i.visited_at)}</span>}</span>
                        <span className="row" style={{ gap: 4 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => onOpen(i.place_id)}>Ficha</button>
                          <button className="btn btn-secondary btn-sm" aria-pressed={i.status === 'visitado'} disabled={item.isPending || l.archived} onClick={() => item.mutate({ kind: 'status', id: i.id, visited: i.status !== 'visitado' })}><Check size={14} aria-hidden="true" />{i.status === 'visitado' ? 'Visitado' : 'Marcar visitado'}</button>
                          <button className="icon-btn" aria-label="Subir na ordem" disabled={idx === 0 || item.isPending || l.archived} onClick={() => item.mutate({ kind: 'swap', a: items[idx]!, b: items[idx - 1]! })}><ArrowUp size={14} aria-hidden="true" /></button>
                          <button className="icon-btn" aria-label="Descer na ordem" disabled={idx === items.length - 1 || item.isPending || l.archived} onClick={() => item.mutate({ kind: 'swap', a: items[idx]!, b: items[idx + 1]! })}><ArrowDown size={14} aria-hidden="true" /></button>
                          <button className="icon-btn" aria-label="Remover da lista" disabled={item.isPending || l.archived} onClick={() => item.mutate({ kind: 'remove', id: i.id })}><Trash2 size={14} aria-hidden="true" /></button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </QueryState>
    </div>
  );
}
