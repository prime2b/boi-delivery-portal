import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Check, Mail, MapPin, Phone, Plus, Search, Sparkles, UserRound, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { StatusBadge } from '../../../components/ui';
import { completeness, maskCnpj, maskPhone, monogram, onlyDigits, STEPS, type FranchiseForm } from './fields';
import '../../../styles/franquias.css';

// Estrela da marca (mesma forma da tela de login).
export function StarMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 0c.9 6.4 5.6 11.1 12 12-6.4.9-11.1 5.6-12 12-.9-6.4-5.6-11.1-12-12C6.4 11.1 11.1 6.4 12 0Z" />
    </svg>
  );
}

/** Identidade da franquia: imagem enviada (se houver) ou monograma. `verified` mostra o selo de franquia cadastrada na rede. */
export const Mono = ({ name, size, src, verified }: { name: string; size?: 'sm' | 'lg'; src?: string | null; verified?: boolean }) => (
  <span className={`mono${size ? ` mono-${size}` : ''}${src ? ' mono-photo' : ''}${verified ? ' mono-verified-wrap' : ''}`} {...(verified ? { role: 'img', 'aria-label': `${name}: franquia cadastrada na rede` } : { 'aria-hidden': true })}>
    {src ? <img src={src} alt="" /> : monogram(name)}
    {verified && <span className="mono-verified" aria-hidden="true"><BadgeCheck /></span>}
  </span>
);

// ---------------------------------------------------------------------------------------------- Território
export type TerrChoice =
  | { kind: 'existing'; id: string; name: string; city: string; state: string; shared: boolean; owners: string[] }
  | { kind: 'new'; key: string; name: string; city: string; state: string; shared: false; owners: string[] };
type Terr = { id: string; name: string; city: string; state: string; franchise_territories: { franchise_id: string; exclusive: boolean; franchises: { name: string } | null }[] };

export const terrKey = (t: TerrChoice) => (t.kind === 'existing' ? t.id : t.key);

/** Payload da função create_franchise para a lista escolhida. */
export const terrPayload = (list: TerrChoice[]) => list.map((t) => t.kind === 'existing'
  ? { id: t.id, shared: t.shared }
  : { name: t.name, city: t.city, state: t.state, shared: false });

export function TerritoryPicker({ city, state, value, onChange }: { city: string; state: string; value: TerrChoice[]; onChange: (v: TerrChoice[]) => void }) {
  const [q, setQ] = useState('');
  const [onlyCity, setOnlyCity] = useState(true);
  const [draft, setDraft] = useState({ name: '', city: '', state: '' });
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['territories-picker'],
    queryFn: async () => {
      const { data, error: e } = await supabase.from('territories').select('id,name,city,state,franchise_territories(franchise_id,exclusive,franchises(name))').order('city').order('name');
      if (e) throw e;
      return data as unknown as Terr[];
    },
  });
  const rows = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return (list.data ?? []).filter((t) => (!onlyCity || !city || t.city.toLowerCase() === city.trim().toLowerCase()) && (!nq || `${t.name} ${t.city}`.toLowerCase().includes(nq)));
  }, [list.data, q, onlyCity, city]);
  const picked = (id: string) => value.find((v) => v.kind === 'existing' && v.id === id);
  const toggle = (t: Terr) => {
    if (picked(t.id)) { onChange(value.filter((v) => !(v.kind === 'existing' && v.id === t.id))); return; }
    const owners = t.franchise_territories.filter((f) => f.exclusive).map((f) => f.franchises?.name ?? 'outra franquia');
    onChange([...value, { kind: 'existing', id: t.id, name: t.name, city: t.city, state: t.state, shared: owners.length > 0, owners }]);
  };
  const addNew = () => {
    const name = draft.name.trim() || city.trim(); const c = (draft.city || city).trim(); const uf = (draft.state || state).trim().toUpperCase();
    if (name.length < 2 || c.length < 2 || uf.length !== 2) { setError('Informe nome, cidade e UF do território.'); return; }
    const dup = [...(list.data ?? [])].some((t) => t.name.toLowerCase() === name.toLowerCase() && t.city.toLowerCase() === c.toLowerCase() && t.state === uf)
      || value.some((v) => v.kind === 'new' && v.name.toLowerCase() === name.toLowerCase() && v.city.toLowerCase() === c.toLowerCase());
    if (dup) { setError('Esse território já existe. Marque-o na lista acima.'); return; }
    setError(''); setDraft({ name: '', city: '', state: '' });
    onChange([...value, { kind: 'new', key: `novo-${Date.now()}`, name, city: c, state: uf, shared: false, owners: [] }]);
  };
  return (
    <div className="stack">
      <div className="tp-toolbar">
        <div className="fl-search" style={{ maxWidth: 320 }}>
          <Search size={16} aria-hidden="true" />
          <label htmlFor="tp-busca" className="sr-only">Buscar território</label>
          <input id="tp-busca" className="input" placeholder="Buscar território" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {city.trim() && (
          <button type="button" className="fl-chip" aria-pressed={onlyCity} onClick={() => setOnlyCity((v) => !v)}>Só de {city.trim()}</button>
        )}
      </div>
      {list.isPending ? <p className="small muted" role="status">Carregando territórios…</p>
        : list.error ? <p className="small" role="alert" style={{ color: 'var(--danger)' }}>Não foi possível carregar os territórios existentes. Você ainda pode criar um novo abaixo.</p>
        : rows.length === 0 ? <p className="small muted">Nenhum território {onlyCity && city.trim() ? `em ${city.trim()} ` : ''}cadastrado. Crie o primeiro abaixo.</p>
        : (
          <div className="tp-list" role="group" aria-label="Territórios existentes">
            {rows.map((t) => {
              const owners = t.franchise_territories.filter((f) => f.exclusive).map((f) => f.franchises?.name ?? 'outra franquia');
              const on = picked(t.id);
              return (
                <label key={t.id} className="tp-card">
                  <input type="checkbox" checked={!!on} onChange={() => toggle(t)} />
                  <span className="tp-check" aria-hidden="true"><Check size={14} /></span>
                  <b>{t.name}</b>
                  <small>{t.city}/{t.state}</small>
                  <span>{owners.length === 0 ? <span className="badge badge-success">Livre</span> : <span className="badge badge-warning">Exclusivo de {owners.join(', ')}</span>}</span>
                  {on && owners.length > 0 && <span className="tp-shared">Ao escolher, {owners.join(', ')} passa a dividir este território com a nova franquia.</span>}
                </label>
              );
            })}
          </div>
        )}
      <div className="tp-new">
        <strong className="small">Criar um território novo</strong>
        <div className="fw-grid-3">
          <div className="field"><label htmlFor="tn-nome">Nome</label><input id="tn-nome" className="input" placeholder={city.trim() || 'Ex.: Centro'} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="tn-cidade">Cidade</label><input id="tn-cidade" className="input" placeholder={city.trim()} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></div>
          <div className="field"><label htmlFor="tn-uf">UF</label><input id="tn-uf" className="input" maxLength={2} placeholder={state} value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} /></div>
        </div>
        {error && <p className="xs" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        <div><button type="button" className="btn btn-secondary btn-sm" onClick={addNew}><Plus size={14} aria-hidden="true" />Adicionar território</button>
          <span className="hint" style={{ marginLeft: 8 }}>O centro e o raio no mapa se definem depois, em Territórios.</span></div>
      </div>
      {value.length > 0 && (
        <div className="chips" role="group" aria-label="Territórios escolhidos">
          {value.map((t) => (
            <span key={terrKey(t)} className="badge badge-brand"><MapPin size={12} aria-hidden="true" />{t.name} · {t.city}/{t.state}{t.kind === 'new' ? ' · novo' : t.shared ? ' · compartilhado' : ''}
              <button type="button" className="icon-btn" style={{ width: 22, height: 22 }} aria-label={`Remover ${t.name}`} onClick={() => onChange(value.filter((v) => terrKey(v) !== terrKey(t)))}><X size={12} aria-hidden="true" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- Trilho de etapas
export function Stepper({ current, reached, onGo, invalid }: { current: number; reached: number; onGo: (i: number) => void; invalid: Set<number> }) {
  return (
    <div className="fw-steps-card">
      <StarMark className="fw-star" />
      <div className="fw-eyebrow">Cadastro guiado</div>
      <h2>Nova franquia</h2>
      <p>Quatro passos rápidos. O que você digita já aparece na ficha ao lado.</p>
      <ol className="fw-steps" aria-label="Etapas do cadastro">
        {STEPS.map((s, i) => {
          const done = i < reached && i !== current && !invalid.has(i);
          return (
            <li key={s.id} className={`${i === current ? 'current' : ''} ${done ? 'done' : ''}`}>
              <button type="button" className="fw-step" disabled={i > reached} aria-current={i === current ? 'step' : undefined} onClick={() => onGo(i)}>
                <span className="fw-step-n" aria-hidden="true">{done ? <Check size={16} /> : i + 1}</span>
                <span><b>{s.title}</b><small>{s.hint}</small>{invalid.has(i) && i !== current && <small style={{ color: 'var(--brand-accent)' }}>Precisa de atenção</small>}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="fw-draft"><Sparkles size={13} aria-hidden="true" />Rascunho salvo neste navegador</div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- Interruptor
export function Switch({ id, checked, onChange, title, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; title: string; children?: ReactNode }) {
  return (
    <label className="fw-switch" htmlFor={id}>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="fw-switch-track" aria-hidden="true" />
      <span><b>{title}</b><small>{children}</small></span>
    </label>
  );
}

// ---------------------------------------------------------------------------------------------- Ficha viva
export function FranchisePreview({ v, territories, regionName, logoUrl }: { v: FranchiseForm; territories: TerrChoice[]; regionName?: string; logoUrl?: string | null }) {
  const { pct, missing } = completeness(v, territories.length);
  const C = 2 * Math.PI * 24;
  const name = v.name.trim();
  const place = [v.city.trim(), v.state].filter(Boolean).join('/');
  const row = (label: string, val: ReactNode, empty = 'não informado') => <div><dt>{label}</dt><dd className={val ? '' : 'empty'}>{val || empty}</dd></div>;
  return (
    <aside className="fp" aria-label="Pré-visualização da ficha da franquia">
      <StarMark className="fw-star" />
      <div className="fp-label"><Sparkles size={13} aria-hidden="true" />Ficha da franquia</div>
      <div className="fp-id">
        <Mono name={name || '?'} src={logoUrl} />
        <div>
          <h3>{name || 'Nome da franquia'}</h3>
          <p>{place || 'Cidade e estado'}</p>
          <div style={{ marginTop: 6 }}><StatusBadge status={v.status} /></div>
        </div>
      </div>
      <dl>
        {row('Razão social', v.legal_name.trim())}
        {row('CNPJ', onlyDigits(v.cnpj) ? maskCnpj(v.cnpj) : '')}
        {row('Contato', [v.contact_email.trim(), onlyDigits(v.contact_phone) ? maskPhone(v.contact_phone) : ''].filter(Boolean).join(' · '))}
        {row('Região', regionName)}
        {row('Território', territories.length ? <span className="chips" style={{ gap: 4 }}>{territories.map((t) => <span key={terrKey(t)} className="badge badge-brand">{t.name}</span>)}</span> : '')}
        {row('Titular', v.invite_titular && v.titular_email.trim() ? `${v.titular_name.trim() || v.titular_email.trim()}` : 'a convidar depois')}
      </dl>
      <div className="fp-meter">
        <div className="fp-ring" role="img" aria-label={`Ficha ${pct}% completa`}>
          <svg viewBox="0 0 56 56" width="56" height="56"><circle className="bg" cx="28" cy="28" r="24" /><circle className="fg" cx="28" cy="28" r="24" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} /></svg>
          <b>{pct}%</b>
        </div>
        <p><strong>Ficha {pct}% completa</strong>{missing.length ? `Falta: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}. Tudo é opcional além de nome, cidade e UF.` : 'Tudo preenchido. Bom trabalho!'}</p>
      </div>
    </aside>
  );
}

export const ContactIcons = { Mail, Phone, UserRound };
