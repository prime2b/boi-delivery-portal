import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { fmtDate } from '../../lib/format';
import { Alert, FieldError, Modal, PageHead, QueryState, StatusBadge } from '../../components/ui';

type Franchise = { id: string; name: string; city: string | null; state: string | null; status: string; region_id: string | null; activated_on: string | null; regions: { name: string } | null };
const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/, 'UF com 2 letras.').optional(),
  region_id: z.string().optional(),
  status: z.enum(['active', 'suspended', 'closed']),
  activated_on: z.string().optional(),
});
type Form = z.infer<typeof schema>;

function FranchiseForm({ initial, regions, onDone }: { initial?: Franchise; regions: { id: string; name: string }[]; onDone: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: initial?.name ?? '', city: initial?.city ?? '', state: initial?.state ?? '', region_id: initial?.region_id ?? '', status: (initial?.status as Form['status']) ?? 'active', activated_on: initial?.activated_on ?? '' },
  });
  const m = useMutation({
    mutationFn: async (v: Form) => {
      const row = { name: v.name, city: v.city || null, state: v.state || null, region_id: v.region_id || null, status: v.status, activated_on: v.activated_on || null };
      const { error } = initial ? await supabase.from('franchises').update(row).eq('id', initial.id) : await supabase.from('franchises').insert(row);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['franchises'] }); onDone(); },
  });
  return (
    <form className="stack" onSubmit={handleSubmit((v) => m.mutateAsync(v).catch(() => undefined))} noValidate>
      {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
      <div className="field"><label htmlFor="f-nome">Nome da franquia</label><input id="f-nome" className="input" aria-invalid={!!errors.name} aria-describedby="f-nome-e" {...register('name')} /><FieldError id="f-nome-e" message={errors.name?.message} /></div>
      <div className="form-grid">
        <div className="field"><label htmlFor="f-cidade">Cidade</label><input id="f-cidade" className="input" {...register('city')} /></div>
        <div className="field"><label htmlFor="f-uf">UF</label><input id="f-uf" className="input" maxLength={2} aria-invalid={!!errors.state} aria-describedby="f-uf-e" {...register('state')} /><FieldError id="f-uf-e" message={errors.state?.message} /></div>
        <div className="field"><label htmlFor="f-regiao">Região</label><select id="f-regiao" className="select" {...register('region_id')}><option value="">Sem região</option>{regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="field"><label htmlFor="f-status">Status</label><select id="f-status" className="select" {...register('status')}><option value="active">Ativa</option><option value="suspended">Suspensa</option><option value="closed">Encerrada</option></select></div>
        <div className="field"><label htmlFor="f-ativ">Data de ativação</label><input id="f-ativ" type="date" className="input" {...register('activated_on')} /></div>
      </div>
      {initial && initial.status === 'active' && <p className="hint">Suspender ou encerrar bloqueia imediatamente o acesso de todos os membros da franquia.</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={onDone}>Cancelar</button><button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Salvando…' : 'Salvar'}</button></div>
    </form>
  );
}

export default function Franquias() {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Franchise | 'new' | null>(null);
  const [regionName, setRegionName] = useState('');
  const list = useQuery({ queryKey: ['franchises'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name,city,state,status,region_id,activated_on,regions(name)').order('name'); if (error) throw error; return data as unknown as Franchise[]; } });
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => { const { data, error } = await supabase.from('regions').select('id,name').order('name'); if (error) throw error; return data; } });
  const addRegion = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('regions').insert({ name: regionName.trim() }); if (error) throw error; },
    onSuccess: async () => { setRegionName(''); await qc.invalidateQueries({ queryKey: ['regions'] }); },
  });

  return (
    <>
      <PageHead title="Franquias" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Franquias' }]} desc="Cadastro das franquias da rede e suas regiões."
        actions={<button className="btn btn-primary" onClick={() => setEdit('new')}><Plus size={16} aria-hidden="true" />Nova franquia</button>} />
      <div className="layout-main-aside">
        <div className="card">
          <QueryState isPending={list.isPending} error={list.error} onRetry={() => list.refetch()} empty={(list.data ?? []).length === 0} emptyTitle="Nenhuma franquia cadastrada" emptyText="Cadastre a primeira franquia da rede.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Franquias">
              <table>
                <caption className="sr-only">Franquias</caption>
                <thead><tr><th scope="col">Franquia</th><th scope="col">Região</th><th scope="col">Status</th><th scope="col">Ativação</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
                <tbody>{(list.data ?? []).map((f) => (
                  <tr key={f.id}><td><div style={{ fontWeight: 600 }}>{f.name}</div><div className="xs muted">{[f.city, f.state].filter(Boolean).join('/') || '—'}</div></td><td>{f.regions?.name ?? '—'}</td><td><StatusBadge status={f.status} /></td><td>{fmtDate(f.activated_on)}</td>
                    <td><button className="icon-btn" aria-label={`Editar ${f.name}`} onClick={() => setEdit(f)}><Pencil size={16} aria-hidden="true" /></button></td></tr>
                ))}</tbody>
              </table>
            </div>
          </QueryState>
        </div>
        <aside className="card card-pad stack-sm" aria-labelledby="regioes">
          <h2 id="regioes" style={{ fontSize: 'var(--text-md)' }}>Regiões</h2>
          {addRegion.error && <Alert tone="danger">{friendlyError(addRegion.error)}</Alert>}
          <ul className="list-plain">{(regions.data ?? []).map((r) => <li key={r.id}>{r.name}</li>)}{regions.data?.length === 0 && <li className="muted">Nenhuma região.</li>}</ul>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (regionName.trim().length >= 2) addRegion.mutate(); }}>
            <label htmlFor="nova-regiao" className="sr-only">Nova região</label>
            <input id="nova-regiao" className="input grow" placeholder="Nova região" value={regionName} onChange={(e) => setRegionName(e.target.value)} />
            <button className="btn btn-secondary" disabled={addRegion.isPending || regionName.trim().length < 2}>Adicionar</button>
          </form>
        </aside>
      </div>
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit === 'new' ? 'Nova franquia' : 'Editar franquia'}>
        {edit && <FranchiseForm initial={edit === 'new' ? undefined : edit} regions={regions.data ?? []} onDone={() => setEdit(null)} />}
      </Modal>
    </>
  );
}
