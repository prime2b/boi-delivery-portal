import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export type AudienceKind = 'all' | 'region' | 'franchise' | 'role';
export type AudienceValue = { kind: AudienceKind; targets: string[] };
type ContentType = 'banner' | 'document' | 'campaign' | 'feed_post' | 'course' | 'article' | 'template' | 'gallery_item';
const ROLES: [string, string][] = [['titular', 'Titulares'], ['equipe', 'Colaboradores']];

export async function loadAudience(type: ContentType, id: string): Promise<AudienceValue> {
  const { data, error } = await supabase.from('content_audiences').select('kind,target_id,target_role').eq('content_type', type).eq('content_id', id);
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return { kind: 'all', targets: [] };
  return { kind: rows[0]!.kind as AudienceKind, targets: rows.map((r) => r.target_id ?? r.target_role ?? '').filter(Boolean) };
}

// Substitui a audiência. Em falha parcial o conteúdo fica sem audiência = invisível (falha fechada).
export async function saveAudience(type: ContentType, id: string, v: AudienceValue) {
  const del = await supabase.from('content_audiences').delete().eq('content_type', type).eq('content_id', id);
  if (del.error) throw del.error;
  const rows = v.kind === 'all' ? [{ content_type: type, content_id: id, kind: 'all' as AudienceKind, target_id: null, target_role: null }]
    : v.targets.map((t) => ({ content_type: type, content_id: id, kind: v.kind, target_id: v.kind === 'role' ? null : t, target_role: v.kind === 'role' ? t : null }));
  if (rows.length === 0) throw new Error('Escolha ao menos um destinatário da audiência.');
  const ins = await supabase.from('content_audiences').insert(rows);
  if (ins.error) throw ins.error;
}

export function describeAudience(v: AudienceValue | undefined) {
  if (!v) return '—';
  if (v.kind === 'all') return 'Toda a rede';
  const n = v.targets.length;
  return `${n} ${{ region: n === 1 ? 'região' : 'regiões', franchise: n === 1 ? 'franquia' : 'franquias', role: n === 1 ? 'papel' : 'papéis' }[v.kind]}`;
}

export default function AudienceEditor({ value, onChange, disabled }: { value: AudienceValue; onChange: (v: AudienceValue) => void; disabled?: boolean }) {
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => (await supabase.from('regions').select('id,name').order('name')).data ?? [] });
  const franchises = useQuery({ queryKey: ['franchises-options'], queryFn: async () => (await supabase.from('franchises').select('id,name').eq('status', 'active').order('name')).data ?? [] });
  const options: [string, string][] = value.kind === 'region' ? (regions.data ?? []).map((r) => [r.id, r.name])
    : value.kind === 'franchise' ? (franchises.data ?? []).map((r) => [r.id, r.name]) : value.kind === 'role' ? ROLES : [];
  return (
    <fieldset className="card card-body stack-sm" style={{ margin: 0 }} disabled={disabled}>
      <legend className="small" style={{ fontWeight: 600, padding: '0 4px' }}>Audiência</legend>
      <div className="chips" role="radiogroup" aria-label="Tipo de audiência">
        {([['all', 'Toda a rede'], ['region', 'Regiões'], ['franchise', 'Franquias'], ['role', 'Papéis']] as const).map(([k, l]) => (
          <label key={k} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <input type="radio" name="audiencia" checked={value.kind === k} onChange={() => onChange({ kind: k, targets: [] })} />{l}
          </label>
        ))}
      </div>
      {value.kind !== 'all' && (
        <div className="stack-sm" role="group" aria-label="Destinatários">
          {options.length === 0 && <span className="small muted">Nenhuma opção disponível.</span>}
          {options.map(([v, l]) => (
            <label key={v} className="toggle"><input type="checkbox" checked={value.targets.includes(v)}
              onChange={(e) => onChange({ ...value, targets: e.target.checked ? [...value.targets, v] : value.targets.filter((x) => x !== v) })} />{l}</label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
