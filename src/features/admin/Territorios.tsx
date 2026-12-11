import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { Alert, Modal, PageHead, QueryState } from '../../components/ui';

type Territory = { id: string; name: string; city: string; state: string; notes: string | null; center_lat: number | null; center_lng: number | null; radius_m: number | null; franchise_territories: { franchise_id: string; exclusive: boolean; franchises: { name: string } | null }[] };

export default function Territorios() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', city: '', state: '', notes: '' });
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{ t: Territory; franchiseId: string } | null>(null);
  const [shared, setShared] = useState<Record<string, boolean>>({});
  const [area, setArea] = useState<{ t: Territory; lat: string; lng: string; km: string } | null>(null);
  const list = useQuery({ queryKey: ['territories'], queryFn: async () => { const { data, error } = await supabase.from('territories').select('id,name,city,state,notes,center_lat,center_lng,radius_m,franchise_territories(franchise_id,exclusive,franchises(name))').order('state').order('city'); if (error) throw error; return data as unknown as Territory[]; } });
  const franchises = useQuery({ queryKey: ['franchises-options'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name').eq('status', 'active').order('name'); if (error) throw error; return data; } });
  const inv = () => qc.invalidateQueries({ queryKey: ['territories'] });

  const create = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('territories').insert({ name: form.name.trim(), city: form.city.trim(), state: form.state.trim().toUpperCase(), notes: form.notes.trim() || null }); if (error) throw error; },
    onSuccess: async () => { setForm({ name: '', city: '', state: '', notes: '' }); setOpen(false); await inv(); },
  });
  const link = useMutation({
    mutationFn: async ({ territoryId, franchiseId }: { territoryId: string; franchiseId: string }) => { const { error } = await supabase.from('franchise_territories').insert({ territory_id: territoryId, franchise_id: franchiseId, exclusive: !shared[territoryId] }); if (error) throw error; },
    onSuccess: inv,
  });
  const unlink = useMutation({
    mutationFn: async ({ territoryId, franchiseId }: { territoryId: string; franchiseId: string }) => { const { error } = await supabase.from('franchise_territories').delete().eq('territory_id', territoryId).eq('franchise_id', franchiseId); if (error) throw error; },
    onSuccess: async () => { setConfirm(null); await inv(); },
  });
  const saveArea = useMutation({
    mutationFn: async (a: { id: string; lat: number | null; lng: number | null; radius: number | null }) => { const { error } = await supabase.from('territories').update({ center_lat: a.lat, center_lng: a.lng, radius_m: a.radius }).eq('id', a.id); if (error) throw error; },
    onSuccess: async () => { setArea(null); await inv(); },
  });
  const areaNums = area ? { lat: Number(area.lat.replace(',', '.')), lng: Number(area.lng.replace(',', '.')), km: Number(area.km.replace(',', '.')) } : null;
  const areaValid = !!areaNums && area!.lat.trim() !== '' && area!.lng.trim() !== '' && areaNums.lat >= -34 && areaNums.lat <= 6 && areaNums.lng >= -75 && areaNums.lng <= -28 && areaNums.km >= 0.5 && areaNums.km <= 50;
  const valid = form.name.trim().length >= 2 && form.city.trim().length >= 2 && /^[A-Za-z]{2}$/.test(form.state.trim());
  const err = create.error ?? link.error ?? unlink.error ?? saveArea.error;

  return (
    <>
      <PageHead title="Territórios" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Territórios' }]} desc="Áreas de atuação atribuídas às franquias. O centro e o raio definem onde o mapa de oportunidades busca."
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Novo território</button>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      <Alert tone="info" title="Atribuição exclusiva por padrão.">Marque “compartilhado” ao atribuir para que duas franquias atuem no mesmo território. O aviso entre franquias é configurado em Mapa de oportunidades.</Alert>
      <div className="card" style={{ marginTop: 16 }}>
        <QueryState isPending={list.isPending} error={list.error} onRetry={() => list.refetch()} empty={(list.data ?? []).length === 0} emptyTitle="Nenhum território" emptyText="Cadastre os territórios e atribua às franquias.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Territórios">
            <table>
              <caption className="sr-only">Territórios</caption>
              <thead><tr><th scope="col">Território</th><th scope="col">Área no mapa</th><th scope="col">Franquias</th><th scope="col">Atribuir</th></tr></thead>
              <tbody>{(list.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td><div style={{ fontWeight: 600 }}>{t.name}</div><div className="xs muted">{t.city}/{t.state}{t.notes ? ` · ${t.notes}` : ''}</div></td>
                  <td>{t.radius_m ? <span className="small">Raio de {(t.radius_m / 1000).toLocaleString('pt-BR')} km<br /><span className="xs muted">{t.center_lat?.toFixed(4)}, {t.center_lng?.toFixed(4)}</span></span> : <span className="muted small">Sem área</span>}
                    <div><button className="btn btn-secondary btn-sm" style={{ marginTop: 4 }} onClick={() => setArea({ t, lat: t.center_lat?.toString() ?? '', lng: t.center_lng?.toString() ?? '', km: t.radius_m ? String(t.radius_m / 1000) : '3' })}><MapPin size={14} aria-hidden="true" />{t.radius_m ? 'Editar área' : 'Definir área'}</button></div></td>
                  <td>{t.franchise_territories.length === 0 ? <span className="muted small">Sem franquia</span> : (
                    <div className="chips">{t.franchise_territories.map((ft) => (
                      <span key={ft.franchise_id} className="badge badge-brand">{ft.franchises?.name ?? '—'}{ft.exclusive ? '' : ' · compartilhado'}
                        <button className="icon-btn" style={{ width: 24, height: 24 }} aria-label={`Remover ${ft.franchises?.name} de ${t.name}`} onClick={() => setConfirm({ t, franchiseId: ft.franchise_id })}><Trash2 size={12} aria-hidden="true" /></button></span>))}
                    </div>)}</td>
                  <td>
                    <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const f = assign[t.id]; if (f) link.mutate({ territoryId: t.id, franchiseId: f }); }}>
                      <label htmlFor={`a-${t.id}`} className="sr-only">Franquia para {t.name}</label>
                      <select id={`a-${t.id}`} className="select" style={{ minHeight: 36 }} value={assign[t.id] ?? ''} onChange={(e) => setAssign((a) => ({ ...a, [t.id]: e.target.value }))}>
                        <option value="">Franquia…</option>
                        {(franchises.data ?? []).filter((f) => !t.franchise_territories.some((ft) => ft.franchise_id === f.id)).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                      <label className="xs row" style={{ gap: 4, flexWrap: 'nowrap' }}><input type="checkbox" checked={!!shared[t.id]} onChange={(e) => setShared((s) => ({ ...s, [t.id]: e.target.checked }))} />compartilhado</label>
                      <button className="btn btn-secondary btn-sm" disabled={!assign[t.id] || link.isPending}>Atribuir</button>
                    </form>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Novo território">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
          <div className="field"><label htmlFor="t-nome">Nome</label><input id="t-nome" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="t-cidade">Cidade</label><input id="t-cidade" className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required /></div>
            <div className="field"><label htmlFor="t-uf">UF</label><input id="t-uf" className="input" maxLength={2} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} required /></div>
          </div>
          <div className="field"><label htmlFor="t-notas">Observações</label><textarea id="t-notas" className="textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!valid || create.isPending}>Salvar</button></div>
        </form>
      </Modal>
      <Modal open={!!area} onOpenChange={(o) => !o && setArea(null)} title={`Área de ${area?.t.name ?? ''}`} description="Centro (latitude e longitude em graus decimais) e raio. O mapa só busca dentro deste círculo.">
        {area && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (areaValid) saveArea.mutate({ id: area.t.id, lat: areaNums!.lat, lng: areaNums!.lng, radius: Math.round(areaNums!.km * 1000) }); }}>
          {saveArea.error && <Alert tone="danger">{friendlyError(saveArea.error)}</Alert>}
          <div className="form-grid">
            <div className="field"><label htmlFor="ar-lat">Latitude do centro</label><input id="ar-lat" className="input" inputMode="decimal" placeholder="-22.9056" value={area.lat} onChange={(e) => setArea({ ...area, lat: e.target.value })} /></div>
            <div className="field"><label htmlFor="ar-lng">Longitude do centro</label><input id="ar-lng" className="input" inputMode="decimal" placeholder="-47.0608" value={area.lng} onChange={(e) => setArea({ ...area, lng: e.target.value })} /></div>
            <div className="field"><label htmlFor="ar-km">Raio (km)</label><input id="ar-km" className="input" inputMode="decimal" value={area.km} onChange={(e) => setArea({ ...area, km: e.target.value })} aria-describedby="ar-km-h" /><span id="ar-km-h" className="hint">De 0,5 a 50 km.</span></div>
          </div>
          <p className="hint">Dica: no Google Maps, clique com o botão direito no ponto central e copie as coordenadas.</p>
          {!areaValid && (area.lat || area.lng) && <p className="xs" role="alert" style={{ color: 'var(--danger)' }}>Confira as coordenadas (no Brasil) e o raio.</p>}
          <div className="row" style={{ justifyContent: 'space-between' }}>
            {area.t.radius_m ? <button type="button" className="btn btn-secondary" disabled={saveArea.isPending} onClick={() => saveArea.mutate({ id: area.t.id, lat: null, lng: null, radius: null })}>Remover área</button> : <span />}
            <span className="row"><button type="button" className="btn btn-secondary" onClick={() => setArea(null)}>Cancelar</button><button className="btn btn-primary" disabled={!areaValid || saveArea.isPending}>Salvar área</button></span>
          </div>
        </form>}
      </Modal>
      <Modal open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title="Remover atribuição" description="A franquia deixa de ter este território. A ação fica registrada na auditoria.">
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary" onClick={() => setConfirm(null)}>Cancelar</button><button className="btn btn-danger" disabled={unlink.isPending} onClick={() => confirm && unlink.mutate({ territoryId: confirm.t.id, franchiseId: confirm.franchiseId })}>Remover</button></div>
      </Modal>
    </>
  );
}
