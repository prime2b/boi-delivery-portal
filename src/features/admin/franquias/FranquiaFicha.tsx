import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Ban, CheckCircle2, ImagePlus, MapPin, Pause, Pencil, Play, Route as RouteIcon } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { useAuth } from '../../../lib/auth';
import { fmtDate } from '../../../lib/format';
import { Alert, Modal, PageHead, QueryState, StateBox, StatusBadge } from '../../../components/ui';
import { listMembers } from '../../members/api';
import InviteDialog, { type RoleOption } from '../../members/InviteDialog';
import { completeness, EMPTY, franchiseSchema, maskCep, maskCnpj, maskCpf, maskPhone, toPayload, UFS, type FranchiseForm } from './fields';
import { ContractSection } from './contracts';
import { FranchiseAvatar, logoProblem, uploadLogo } from './logo';
import { IdentitySection, LocationSection } from './sections';
import { StarMark } from './parts';

type Row = {
  cpf?: string | null; logo_path?: string | null;
  id: string; name: string; legal_name: string | null; cnpj: string | null; contact_email: string | null; contact_phone: string | null; postal_code: string | null; address: string | null;
  contract_signed_on: string | null; city: string | null; state: string | null; region_id: string | null; status: string; activated_on: string | null; created_at: string; regions: { name: string } | null;
};
const toForm = (r: Row): FranchiseForm => ({
  ...EMPTY, name: r.name, legal_name: r.legal_name ?? '', cnpj: r.cnpj ? maskCnpj(r.cnpj) : '', cpf: r.cpf ? maskCpf(r.cpf) : '', contact_email: r.contact_email ?? '', contact_phone: r.contact_phone ? maskPhone(r.contact_phone) : '',
  contract_signed_on: r.contract_signed_on ?? '', city: r.city ?? '', state: r.state ?? '', region_id: r.region_id ?? '', postal_code: r.postal_code ? maskCep(r.postal_code) : '', address: r.address ?? '',
  status: r.status as FranchiseForm['status'], activated_on: r.activated_on ?? '',
});
const nil = (s: string) => (s === '' ? null : s);

export default function FranquiaFicha() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const qc = useQueryClient();
  const canEdit = auth.can('network.manage');
  const [editing, setEditing] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const [logoErr, setLogoErr] = useState<string | null>(null);
  const sendLogo = useMutation({ mutationFn: (file: File) => uploadLogo(id, file), onSuccess: async () => { setLogoErr(null); await qc.invalidateQueries({ queryKey: ['franchise', id] }); await qc.invalidateQueries({ queryKey: ['franchises'] }); } });
  const [confirm, setConfirm] = useState<'suspended' | 'closed' | 'active' | null>(null);

  const q = useQuery({ queryKey: ['franchise', id], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('*, regions(name)').eq('id', id).maybeSingle(); if (error) throw error;
    if (!data) return null;
    // CPF fica em tabela restrita: só quem gerencia a rede consegue ler (para os demais a consulta volta vazia).
    const priv = await supabase.from('franchise_private').select('cpf').eq('franchise_id', id).maybeSingle();
    return { ...(data as unknown as Row), cpf: priv.data?.cpf ?? null }; } });
  const terr = useQuery({ queryKey: ['franchise-territories', id], queryFn: async () => { const { data, error } = await supabase.from('franchise_territories').select('exclusive, territories(id,name,city,state,radius_m)').eq('franchise_id', id); if (error) throw error; return data as unknown as { exclusive: boolean; territories: { id: string; name: string; city: string; state: string; radius_m: number | null } }[]; } });
  const members = useQuery({ queryKey: ['members', 'franchise', id], queryFn: () => listMembers(id) });
  const roles = useQuery({ queryKey: ['roles', 'franchise'], queryFn: async () => { const { data, error } = await supabase.from('roles').select('key,name,scope').eq('scope', 'franchise').order('rank'); if (error) throw error; return data as RoleOption[]; } });
  const journey = useQuery({
    queryKey: ['franchise-onboarding', id],
    queryFn: async () => { const { data, error } = await supabase.from('onboarding_assignments').select('id,status,start_date,onboarding_template_versions(version,onboarding_templates(name))').eq('franchise_id', id).order('created_at', { ascending: false }).limit(1); if (error) throw error; return (data ?? [])[0] as unknown as { status: string; start_date: string | null; onboarding_template_versions: { version: number; onboarding_templates: { name: string } | null } | null } | undefined; },
  });
  const franchises = useQuery({ queryKey: ['franchises'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name').order('name'); if (error) throw error; return data; } });

  const form = useForm<FranchiseForm>({ resolver: zodResolver(franchiseSchema), defaultValues: EMPTY, mode: 'onTouched' });
  useEffect(() => { if (q.data) form.reset(toForm(q.data)); }, [q.data, form]);

  const save = useMutation({
    mutationFn: async (v: FranchiseForm) => {
      const p = toPayload(v);
      const { error } = await supabase.from('franchises').update({ name: p.name, legal_name: nil(p.legal_name), cnpj: nil(p.cnpj), contact_email: nil(p.contact_email.toLowerCase()), contact_phone: nil(p.contact_phone), postal_code: nil(p.postal_code), address: nil(p.address), contract_signed_on: nil(p.contract_signed_on), city: nil(p.city), state: nil(p.state), region_id: nil(p.region_id), activated_on: nil(p.activated_on) }).eq('id', id);
      if (error) throw error;
      const priv = await supabase.from('franchise_private').upsert({ franchise_id: id, cpf: nil(p.cpf) }, { onConflict: 'franchise_id' });
      if (priv.error) throw priv.error;
    },
    onSuccess: async () => { setEditing(false); await qc.invalidateQueries({ queryKey: ['franchise', id] }); await qc.invalidateQueries({ queryKey: ['franchises'] }); },
  });
  const setStatus = useMutation({
    mutationFn: async (s: 'active' | 'suspended' | 'closed') => { const { error } = await supabase.from('franchises').update({ status: s }).eq('id', id); if (error) throw error; },
    onSuccess: async () => { setConfirm(null); await qc.invalidateQueries({ queryKey: ['franchise', id] }); await qc.invalidateQueries({ queryKey: ['franchises'] }); },
  });

  const crumbs = [{ to: '/admin', label: 'Administração' }, { to: '/admin/franquias', label: 'Franquias' }, { label: q.data?.name ?? 'Ficha' }];
  if (q.isPending) return <><PageHead title="Franquia" crumbs={crumbs} /><div className="card"><QueryState isPending error={null} onRetry={() => undefined} empty={false} emptyTitle="" emptyText=""><span /></QueryState></div></>;
  if (q.error) return <><PageHead title="Franquia" crumbs={crumbs} /><div className="card"><StateBox kind="error" title="Não foi possível carregar" text="O servidor não respondeu como esperado. Nada foi alterado." action={<button className="btn btn-secondary" onClick={() => void q.refetch()}>Tentar de novo</button>} /></div></>;
  if (!q.data) return <><PageHead title="Franquia" crumbs={crumbs} /><div className="card"><StateBox kind="empty" title="Franquia não encontrada" text="Ela pode ter sido removida ou você não tem acesso." action={<Link to="/admin/franquias" className="btn btn-secondary">Voltar à lista</Link>} /></div></>;

  const f = q.data;
  const place = [f.city, f.state].filter(Boolean).join('/');
  const team = (members.data ?? []).filter((m) => m.franchise_id === id);
  const hasTitular = team.some((m) => m.role_key === 'titular' && (m.status === 'active' || m.invitation_status === 'pending'));
  const terrs = terr.data ?? [];
  const { pct } = completeness(toForm(f), terrs.length);
  const dl = (rows: [string, string | null | undefined][]) => (
    <dl className="ff-dl">{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd className={v ? '' : 'empty'}>{v || 'não informado'}</dd></div>)}</dl>
  );
  const takenNames = (franchises.data ?? []).filter((x) => x.id !== id).map((x) => x.name.trim().toLowerCase());
  const next = confirm ? { suspended: ['Suspender a franquia', 'Os membros perdem o acesso ao portal imediatamente. Você pode reativar quando quiser.', 'Suspender'], closed: ['Encerrar a franquia', 'Todos os membros perdem o acesso. Use quando a franquia deixar a rede. Os dados ficam guardados.', 'Encerrar'], active: ['Reativar a franquia', 'Os membros voltam a acessar o portal.', 'Reativar'] }[confirm] : null;

  return (
    <>
      <PageHead title="Ficha da franquia" crumbs={crumbs} actions={<Link to="/admin/franquias" className="btn btn-secondary"><ArrowLeft size={16} aria-hidden="true" />Todas as franquias</Link>} />
      <section className="ff-hero on-dark" aria-label={`Resumo de ${f.name}`}>
        <StarMark className="fw-star" />
        <FranchiseAvatar name={f.name} logoPath={f.logo_path} size="lg" verified />
        <div style={{ minWidth: 0 }}>
          <h1>{f.name}</h1>
          <div className="meta">
            {place && <span className="pill"><MapPin size={12} aria-hidden="true" />{place}</span>}
            {f.regions?.name && <span className="pill">{f.regions.name}</span>}
            <span className="pill gold">{f.status === 'active' ? 'Ativa' : f.status === 'suspended' ? 'Suspensa' : 'Encerrada'}</span>
            <span className="pill">Ficha {pct}% completa</span>
          </div>
        </div>
        {canEdit && (
          <div className="actions">
            <button className="btn btn-secondary" onClick={() => { form.reset(toForm(f)); setEditing(true); }}><Pencil size={16} aria-hidden="true" />Editar dados</button>
            <input ref={logoInput} type="file" className="sr-only" aria-label="Escolher imagem da franquia" accept="image/png,image/jpeg,image/webp" data-testid="logo-upload"
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; const p = logoProblem(file); setLogoErr(p); if (!p) sendLogo.mutate(file); }} />
            <button className="btn btn-secondary" disabled={sendLogo.isPending} onClick={() => logoInput.current?.click()}><ImagePlus size={16} aria-hidden="true" />{sendLogo.isPending ? 'Enviando…' : f.logo_path ? 'Trocar imagem' : 'Enviar imagem'}</button>
            {f.status === 'active' ? <button className="btn btn-secondary" onClick={() => setConfirm('suspended')}><Pause size={16} aria-hidden="true" />Suspender</button> : <button className="btn btn-accent" onClick={() => setConfirm('active')}><Play size={16} aria-hidden="true" />Reativar</button>}
          </div>
        )}
      </section>

      {(logoErr || sendLogo.error) && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="danger">{logoErr ?? friendlyError(sendLogo.error)}</Alert></div>}
      {f.status !== 'active' && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="warning" title={f.status === 'suspended' ? 'Franquia suspensa.' : 'Franquia encerrada.'}>Os membros não conseguem acessar o portal enquanto ela não for reativada.</Alert></div>}
      {!hasTitular && f.status === 'active' && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="info" title="Sem titular.">Ninguém desta franquia consegue acessar o portal ainda. Convide o titular em “Equipe”.</Alert></div>}

      <div className="ff-grid">
        <div className="ff-stack">
          <section className="card card-pad ff-card stack" aria-labelledby="ff-dados">
            <div className="row-between"><h2 id="ff-dados">Dados cadastrais</h2>{canEdit && <button className="btn btn-ghost btn-sm" onClick={() => { form.reset(toForm(f)); setEditing(true); }}><Pencil size={13} aria-hidden="true" />Editar</button>}</div>
            {dl([['Razão social', f.legal_name], ['CNPJ', f.cnpj ? maskCnpj(f.cnpj) : null], ...(canEdit ? [['CPF do franqueado', f.cpf ? maskCpf(f.cpf) : null] as [string, string | null]] : []), ['E-mail', f.contact_email], ['Telefone', f.contact_phone ? maskPhone(f.contact_phone) : null], ['Contrato assinado', f.contract_signed_on ? fmtDate(f.contract_signed_on) : null], ['Ativação', f.activated_on ? fmtDate(f.activated_on) : null], ['Cidade', place || null], ['Estado', UFS.find(([c]) => c === f.state)?.[1]], ['Região', f.regions?.name], ['Endereço', [f.address, f.postal_code ? maskCep(f.postal_code) : ''].filter(Boolean).join(' · ') || null], ['Cadastrada em', fmtDate(f.created_at)]])}
          </section>

          <section className="card card-pad ff-card stack" aria-labelledby="ff-terr">
            <div className="row-between"><h2 id="ff-terr">Territórios</h2><Link to="/admin/territorios" className="btn btn-ghost btn-sm">Gerenciar em Territórios</Link></div>
            <QueryState isPending={terr.isPending} error={terr.error} onRetry={() => void terr.refetch()} empty={terrs.length === 0} emptyTitle="Sem território" emptyText="Atribua um território em Territórios para liberar o mapa de oportunidades desta franquia.">
              <ul className="ff-terr">{terrs.map((t) => (
                <li key={t.territories.id}><span><b className="small">{t.territories.name}</b><div className="xs muted">{t.territories.city}/{t.territories.state}{t.territories.radius_m ? ` · raio de ${(t.territories.radius_m / 1000).toLocaleString('pt-BR')} km` : ' · área no mapa não definida'}</div></span><span className={`badge ${t.exclusive ? 'badge-brand' : 'badge-warning'}`}>{t.exclusive ? 'Exclusivo' : 'Compartilhado'}</span></li>
              ))}</ul>
            </QueryState>
          </section>
          <ContractSection franchiseId={id} canEdit={canEdit} />
        </div>

        <div className="ff-stack">
          <section className="card card-pad ff-card stack" aria-labelledby="ff-equipe">
            <div className="row-between"><h2 id="ff-equipe">Equipe</h2>{canEdit && roles.data && <InviteDialog roles={roles.data} fixedFranchise={{ id, name: f.name }} label={hasTitular ? 'Convidar' : 'Convidar titular'} />}</div>
            <QueryState isPending={members.isPending} error={members.error} onRetry={() => void members.refetch()} empty={team.length === 0} emptyTitle="Ninguém ainda" emptyText="Convide o titular para a franquia começar a usar o portal.">
              <ul className="list-plain">{team.map((m) => (
                <li key={m.membership_id} className="row-between" style={{ padding: '8px 0' }}>
                  <span><b className="small">{m.full_name ?? m.email}</b><div className="xs muted">{m.role_name}{m.full_name ? ` · ${m.email}` : ''}</div></span>
                  <StatusBadge status={m.invitation_status === 'pending' ? 'pending' : m.status} />
                </li>
              ))}</ul>
            </QueryState>
          </section>

          <section className="card card-pad ff-card stack" aria-labelledby="ff-jornada">
            <div className="row-between"><h2 id="ff-jornada">Jornada de implantação</h2><Link to="/admin/onboarding" className="btn btn-ghost btn-sm">Onboarding</Link></div>
            {journey.isPending ? <p className="small muted" role="status">Carregando…</p> : journey.data ? (
              <div className="row" style={{ alignItems: 'flex-start' }}><RouteIcon size={20} aria-hidden="true" style={{ color: 'var(--brand-primary)' }} />
                <div><b className="small">{journey.data.onboarding_template_versions?.onboarding_templates?.name ?? 'Jornada'} (versão {journey.data.onboarding_template_versions?.version})</b>
                  <div className="xs muted">Início {journey.data.start_date ? fmtDate(journey.data.start_date) : '—'} · <StatusBadge status={journey.data.status === 'active' ? 'active' : journey.data.status} /></div></div></div>
            ) : <p className="small muted">Nenhuma jornada atribuída. Atribua um modelo em Onboarding.</p>}
          </section>

          {canEdit && f.status !== 'closed' && (
            <section className="card card-pad ff-card ff-danger stack" aria-labelledby="ff-sit">
              <h2 id="ff-sit">Situação da franquia</h2>
              <p className="small muted">Encerrar é para quando a franquia deixa a rede. Suspender é temporário.</p>
              <div><button className="btn btn-secondary" onClick={() => setConfirm('closed')}><Ban size={16} aria-hidden="true" />Encerrar franquia</button></div>
            </section>
          )}
        </div>
      </div>

      <Modal open={editing} onOpenChange={(o) => !o && setEditing(false)} title="Editar dados da franquia" wide>
        <form className="stack" noValidate onSubmit={form.handleSubmit((v) => { if (takenNames.includes(v.name.trim().toLowerCase())) { form.setError('name', { message: 'Já existe uma franquia com este nome.' }); return; } return save.mutateAsync(v).catch(() => undefined); })}>
          {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
          <IdentitySection form={form} takenNames={takenNames} />
          <LocationSection form={form} />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar alterações'}</button>
          </div>
        </form>
      </Modal>
      <Modal open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title={next?.[0] ?? ''} description={next?.[1]}>
        {setStatus.error && <Alert tone="danger">{friendlyError(setStatus.error)}</Alert>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 'var(--sp-3)' }}>
          <button className="btn btn-secondary" onClick={() => setConfirm(null)}>Cancelar</button>
          <button className={confirm === 'active' ? 'btn btn-primary' : 'btn btn-danger'} disabled={setStatus.isPending} onClick={() => confirm && setStatus.mutate(confirm)}>{confirm === 'active' ? <CheckCircle2 size={16} aria-hidden="true" /> : null}{setStatus.isPending ? 'Aplicando…' : next?.[2]}</button>
        </div>
      </Modal>
    </>
  );
}
