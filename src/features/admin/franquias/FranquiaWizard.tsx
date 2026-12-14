import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, BadgeCheck, FileText, ImagePlus, Loader2, MailCheck, MapPinned, Pencil, Rocket, Route, UserPlus, XCircle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { useAuth } from '../../../lib/auth';
import { fmtDate } from '../../../lib/format';
import { fmtSize } from '../../../lib/storage';
import { Alert, FieldError, PageHead, StateBox } from '../../../components/ui';
import { inviteMember } from '../../members/api';
import { EMPTY, franchiseSchema, maskCnpj, maskCpf, maskPhone, onlyDigits, STEPS, toPayload, UFS, type FranchiseForm } from './fields';
import { IdentitySection, LocationSection } from './sections';
import { attachContract, type ReadState } from './contracts';
import { uploadLogo, useObjectUrl } from './logo';
import { FIELD_LABEL, parseContract, type ContractFields } from './contractParse';
import { readContractText } from './contractRead';
import { FranchisePreview, Mono, Stepper, StarMark, Switch, TerritoryPicker, terrPayload, type TerrChoice } from './parts';

const DRAFT_KEY = 'boi:franquia:rascunho:v1';
type Draft = { values: FranchiseForm; step: number; reached: number; terr: TerrChoice[] };
const loadDraft = (): Draft | null => { try { const r = sessionStorage.getItem(DRAFT_KEY); return r ? (JSON.parse(r) as Draft) : null; } catch { return null; } };
const saveDraft = (d: Draft) => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* sem armazenamento: segue sem rascunho */ } };
const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignora */ } };

const LEAD = [
  'Dados de identificação e contato. Só o nome é obrigatório aqui; o resto pode ser completado depois na ficha da franquia.',
  'Cidade, estado e a área de atuação (território) que a franquia vai trabalhar.',
  'Defina a situação da franquia e, se quiser, já convide o titular e inicie a jornada de implantação.',
  'Confira os dados. Nada é gravado até você confirmar.',
];
type PostState = 'skip' | 'running' | 'ok' | 'error';

export default function FranquiaWizard() {
  const auth = useAuth();
  const qc = useQueryClient();
  const [draft] = useState(loadDraft);
  const form = useForm<FranchiseForm>({ resolver: zodResolver(franchiseSchema), defaultValues: { ...EMPTY, ...(draft?.values ?? {}) }, mode: 'onTouched' });
  const { register, control, setValue, trigger, getValues, formState: { errors } } = form;
  const [step, setStep] = useState(Math.min(draft?.step ?? 0, 3));
  const [reached, setReached] = useState(Math.min(draft?.reached ?? 0, 3));
  const [terr, setTerr] = useState<TerrChoice[]>(draft?.terr ?? []);
  const [phase, setPhase] = useState<'form' | 'running' | 'done'>('form');
  const [runError, setRunError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; name: string; city: string } | null>(null);
  const [invite, setInvite] = useState<{ s: PostState; msg?: string }>({ s: 'skip' });
  const [onb, setOnb] = useState<{ s: PostState; msg?: string }>({ s: 'skip' });
  const [contractFile, setContractFile] = useState<File | null>(null);   // não vai para o rascunho (arquivo não cabe no sessionStorage)
  const [read, setRead] = useState<ReadState>({ s: 'idle' });
  const foundRef = useRef<ContractFields>({});
  const autoRef = useRef<Partial<Record<keyof ContractFields, string>>>({});   // o que o próprio contrato preencheu (pode ser atualizado ao trocar o arquivo)
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoUp, setLogoUp] = useState<{ s: PostState; msg?: string }>({ s: 'skip' });
  const logoPreview = useObjectUrl(logoFile);
  const [contractUp, setContractUp] = useState<{ s: PostState; msg?: string }>({ s: 'skip' });
  const headRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const values = useWatch({ control }) as FranchiseForm;

  const franchises = useQuery({ queryKey: ['franchises'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name').order('name'); if (error) throw error; return data; } });
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => { const { data, error } = await supabase.from('regions').select('id,name').order('name'); if (error) throw error; return data; } });
  const templates = useQuery({
    queryKey: ['onboarding-models'],
    queryFn: async () => {
      const { data, error } = await supabase.from('onboarding_templates').select('id,name,onboarding_template_versions(id,version)').eq('archived', false).order('name');
      if (error) throw error;
      return (data ?? []).flatMap((t) => { const v = [...t.onboarding_template_versions].sort((a, b) => b.version - a.version)[0]; return v ? [{ id: v.id, label: `${t.name} (versão ${v.version})` }] : []; });
    },
  });
  const takenNames = useMemo(() => (franchises.data ?? []).map((f) => f.name.trim().toLowerCase()), [franchises.data]);
  const regionName = (regions.data ?? []).find((r) => r.id === values.region_id)?.name;

  // Rascunho: sobrevive a recarregar a página (só nesta aba do navegador) e some ao concluir.
  useEffect(() => { if (phase === 'form') saveDraft({ values, step, reached, terr }); });
  useEffect(() => { if (first.current) { first.current = false; return; } headRef.current?.focus(); }, [step, phase]);

  const invalid = useMemo(() => {
    const bad = new Set<number>();
    STEPS.forEach((s, i) => { if ((s.fields as readonly string[]).some((f) => f in errors)) bad.add(i); });
    return bad;
  }, [errors]);

  if (!auth.can('network.manage')) {
    return <><PageHead title="Nova franquia" crumbs={[{ to: '/admin', label: 'Administração' }, { to: '/admin/franquias', label: 'Franquias' }, { label: 'Nova' }]} />
      <div className="card"><StateBox kind="forbidden" title="Sem permissão" text="Só quem gerencia a rede pode cadastrar franquias." action={<Link to="/admin" className="btn btn-secondary">Voltar ao painel</Link>} /></div></>;
  }

  const stepFields = (i: number) => STEPS[i]!.fields as unknown as (keyof FranchiseForm)[];
  async function next() {
    const ok = await trigger(stepFields(step));
    if (!ok) { document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return; }
    if (step === 0 && takenNames.includes(getValues('name').trim().toLowerCase())) { form.setError('name', { message: 'Já existe uma franquia com este nome.' }); document.getElementById('f-nome')?.focus(); return; }
    if (step === 0 && !getValues('city').trim()) {
      const guess = getValues('name').split(/[|\-–—]/).pop()?.trim();
      if (guess && guess !== getValues('name').trim()) setValue('city', guess);   // "Boi Delivery | Catanduva" → sugere "Catanduva"
    }
    setReached((r) => Math.max(r, step + 1)); setStep(step + 1);
  }
  const go = (i: number) => { if (i <= reached) setStep(i); };

  async function runInvite(id: string, v: FranchiseForm) {
    setInvite({ s: 'running' });
    try { const r = await inviteMember({ email: v.titular_email.trim(), role_key: 'titular', franchise_id: id, full_name: v.titular_name.trim() || undefined }); setInvite({ s: 'ok', msg: r.email_sent ? `Convite enviado para ${v.titular_email.trim()}.` : `${v.titular_email.trim()} já tem conta: o acesso será ativado no próximo login.` }); await qc.invalidateQueries({ queryKey: ['members'] }); }
    catch (e) { setInvite({ s: 'error', msg: friendlyError(e) }); }
  }
  async function runOnboarding(id: string, v: FranchiseForm) {
    setOnb({ s: 'running' });
    const { error } = await supabase.rpc('assign_onboarding', { p_franchise: id, p_version: v.onboarding_version, p_start: v.activated_on || undefined, p_owner: undefined });
    setOnb(error ? { s: 'error', msg: friendlyError(error) } : { s: 'ok', msg: 'Jornada de implantação atribuída.' });
  }

  function applyContract(overwrite: boolean) {
    const found = foundRef.current; const filled: string[] = []; const kept: string[] = [];
    for (const k of Object.keys(found) as (keyof ContractFields)[]) {
      const v = found[k]; if (!v) continue;
      const cur = String(getValues(k) ?? '');
      if (cur === v) continue;
      if (!cur.trim() || overwrite || autoRef.current[k] === cur) { setValue(k, v, { shouldDirty: true, shouldValidate: true }); autoRef.current[k] = v; filled.push(FIELD_LABEL[k]); }
      else kept.push(FIELD_LABEL[k]);
    }
    setRead(filled.length ? { s: 'done', filled, kept } : kept.length ? { s: 'kept', kept } : Object.keys(found).length ? { s: 'done', filled: ['tudo já estava igual ao contrato'], kept: [] } : { s: 'none' });
  }
  // Ao anexar o contrato, lê o texto no navegador e preenche os campos vazios (não sobrescreve o que você digitou).
  async function chooseContract(f: File | null) {
    setContractFile(f); setRead({ s: 'idle' });
    if (!f) return;
    setRead({ s: 'reading' });
    try { foundRef.current = parseContract(await readContractText(f)); applyContract(false); }
    catch { setRead({ s: 'error' }); }
  }

  async function runLogo(id: string, file: File) {
    setLogoUp({ s: 'running' });
    try { await uploadLogo(id, file); setLogoUp({ s: 'ok', msg: `${file.name} definida como imagem da franquia.` }); void qc.invalidateQueries({ queryKey: ['franchises'] }); }
    catch (e) { setLogoUp({ s: 'error', msg: `${friendlyError(e)} Você pode enviar de novo aqui ou na ficha da franquia.` }); }
  }

  async function runContract(id: string, file: File) {
    setContractUp({ s: 'running' });
    try { const v = await attachContract(id, file); setContractUp({ s: 'ok', msg: `${file.name} guardado como versão ${v}.` }); void qc.invalidateQueries({ queryKey: ['franchise-contracts', id] }); }
    catch (e) { setContractUp({ s: 'error', msg: `${friendlyError(e)} Você pode enviar de novo aqui ou na ficha da franquia.` }); }
  }

  async function submit() {
    for (let i = 0; i < 3; i++) { if (!(await trigger(stepFields(i)))) { setStep(i); return; } }
    const v = getValues();
    setRunError(null); setPhase('running');
    const { data, error } = await supabase.rpc('create_franchise', { p_data: toPayload(v), p_territories: terrPayload(terr) });
    if (error) { setRunError(friendlyError(error)); setPhase('form'); setStep(3); return; }
    const id = data as string;
    clearDraft();
    setCreated({ id, name: v.name.trim(), city: [v.city.trim(), v.state].join('/') });
    setInvite({ s: v.invite_titular ? 'running' : 'skip' }); setOnb({ s: v.assign_onboarding ? 'running' : 'skip' }); setContractUp({ s: contractFile ? 'running' : 'skip' }); setLogoUp({ s: logoFile ? 'running' : 'skip' });
    setPhase('done');
    void qc.invalidateQueries({ queryKey: ['franchises'] }); void qc.invalidateQueries({ queryKey: ['territories-picker'] }); void qc.invalidateQueries({ queryKey: ['territories'] });
    if (v.invite_titular) void runInvite(id, v);
    if (v.assign_onboarding) void runOnboarding(id, v);
    if (contractFile) void runContract(id, contractFile);
    if (logoFile) void runLogo(id, logoFile);
  }
  function again() { clearDraft(); form.reset(EMPTY); setTerr([]); setStep(0); setReached(0); setCreated(null); setInvite({ s: 'skip' }); setOnb({ s: 'skip' }); setContractFile(null); setLogoFile(null); setLogoUp({ s: 'skip' }); setRead({ s: 'idle' }); foundRef.current = {}; autoRef.current = {}; setContractUp({ s: 'skip' }); setRunError(null); setPhase('form'); }

  const crumbs = [{ to: '/admin', label: 'Administração' }, { to: '/admin/franquias', label: 'Franquias' }, { label: 'Nova franquia' }];
  const place = [values.city.trim(), values.state].filter(Boolean).join('/');
  const newTerr = terr.filter((t) => t.kind === 'new').length;

  // ------------------------------------------------------------------ Sucesso / execução
  if (phase !== 'form' && created) {
    const pending = invite.s === 'running' || onb.s === 'running' || contractUp.s === 'running' || logoUp.s === 'running';
    const failed = invite.s === 'error' || onb.s === 'error' || contractUp.s === 'error' || logoUp.s === 'error';
    const item = (icon: React.ReactNode, title: string, s: PostState, msg: string | undefined, retry?: () => void) => s === 'skip' ? null : (
      <li data-s={s === 'running' ? 'run' : s}>
        <span className="st">{s === 'running' ? <Loader2 size={18} className="spin" aria-hidden="true" /> : s === 'ok' ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}</span>
        <span><b className="small">{title}</b><small>{s === 'running' ? 'Em andamento…' : msg}</small></span>
        {s === 'error' && retry ? <button className="btn btn-secondary btn-sm" onClick={retry}>Tentar de novo</button> : <span aria-hidden="true">{icon}</span>}
      </li>
    );
    return (
      <>
        <PageHead title="Nova franquia" crumbs={crumbs} />
        <div className="fw-card" style={{ maxWidth: 760, margin: '0 auto' }}>
          <div className="fw-pane" style={{ paddingTop: 'var(--sp-6)' }}>
            <div className="fw-done" role="status" aria-live="polite">
              <div className="burst"><StarMark className="burst-star" /><Mono name={created.name} size="lg" src={logoPreview} verified /></div>
              <div className="fw-eyebrow" style={{ color: 'var(--brand-primary)' }}>{failed ? 'Quase tudo pronto' : pending ? 'Finalizando' : 'Tudo pronto'}</div>
              <h2>{created.name} está na rede <BadgeCheck className="fw-verified" size={26} aria-label="Franquia cadastrada" /></h2>
              <p className="muted" style={{ maxWidth: 52 + 'ch' }}>{failed ? 'A franquia foi criada, mas um passo precisa de atenção abaixo. Nada foi perdido.' : `${created.city} agora faz parte da rede Boi Delivery.`}</p>
            </div>
            <ul className="fw-run" aria-label="Resultado do cadastro">
              <li data-s="ok"><span className="st"><CheckCircle2 size={18} aria-hidden="true" /></span><span><b className="small">Franquia cadastrada</b><small>{terr.length ? `${terr.length} território${terr.length > 1 ? 's' : ''} vinculado${terr.length > 1 ? 's' : ''}${newTerr ? ` (${newTerr} novo${newTerr > 1 ? 's' : ''})` : ''}.` : 'Sem território por enquanto: atribua em Territórios.'}</small></span><Building2 size={18} aria-hidden="true" /></li>
              {item(<ImagePlus size={18} />, 'Imagem da franquia', logoUp.s, logoUp.msg, logoFile ? () => void runLogo(created.id, logoFile) : undefined)}
              {item(<FileText size={18} />, 'Contrato', contractUp.s, contractUp.msg, contractFile ? () => void runContract(created.id, contractFile) : undefined)}
              {item(<MailCheck size={18} />, 'Convite ao titular', invite.s, invite.msg, () => void runInvite(created.id, getValues()))}
              {item(<Route size={18} />, 'Jornada de implantação', onb.s, onb.msg, () => void runOnboarding(created.id, getValues()))}
            </ul>
            <div className="row" style={{ justifyContent: 'center', marginTop: 'var(--sp-3)' }}>
              <Link to={`/admin/franquias/${created.id}`} className="btn btn-primary"><Rocket size={16} aria-hidden="true" />Abrir a ficha da franquia</Link>
              <button className="btn btn-secondary" onClick={again}>Cadastrar outra</button>
              <Link to="/admin/franquias" className="btn btn-ghost">Voltar à lista</Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ------------------------------------------------------------------ Etapas
  const reviewCard = (title: string, i: number, rows: [string, string | null][]) => (
    <section className="rv-card" aria-label={title}>
      <header><h3>{title}</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(i)} aria-label={`Editar ${title}`}><Pencil size={13} aria-hidden="true" />Editar</button></header>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v ? '' : 'empty'}>{v || 'não informado'}</dd></div>)}</dl>
    </section>
  );

  return (
    <>
      <PageHead title="Nova franquia" crumbs={crumbs} desc="Cadastro completo, em passos: dados, território, titular e jornada. A ficha da franquia se monta enquanto você preenche." />
      <div className="fw">
        <div className="fw-rail"><Stepper current={step} reached={reached} onGo={go} invalid={invalid} /></div>
        <form className="fw-card" noValidate onSubmit={(e) => { e.preventDefault(); if (step < 3) void next(); else void submit(); }} aria-busy={phase === 'running'}>
          <div className="fw-head">
            <div className="fw-eyebrow" aria-hidden="true">Etapa {step + 1} de {STEPS.length}</div>
            <h2 ref={headRef} tabIndex={-1} style={{ outline: 'none' }}>{['Quem é a franquia', 'Onde a franquia atua', 'Ativação e titular', 'Revise antes de criar'][step]}</h2>
            <p>{LEAD[step]}</p>
            <span className="sr-only" role="status" aria-live="polite">Etapa {step + 1} de {STEPS.length}: {STEPS[step]!.title}</span>
          </div>

          <div className="fw-pane" key={step}>
            {runError && <Alert tone="danger" title="Não foi possível criar a franquia.">{runError} Nada foi gravado.</Alert>}

            {step === 0 && <IdentitySection form={form} takenNames={takenNames} logo={{ file: logoFile, onFile: setLogoFile }} contract={{ file: contractFile, onFile: (f) => void chooseContract(f), read, onReplace: () => applyContract(true) }} />}

            {step === 1 && (
              <>
                <LocationSection form={form} />
                <div className="fw-section">
                  <h3>Território de atuação</h3>
                  <p className="small muted" style={{ marginTop: -8 }}>Escolha onde a franquia atua. Um território com dono exclusivo só pode ser usado se for compartilhado. É opcional: dá para atribuir depois.</p>
                  <TerritoryPicker city={values.city} state={values.state} value={terr} onChange={setTerr} />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="fw-section">
                  <h3>Situação</h3>
                  <div className="fw-grid">
                    <div className="field">
                      <label htmlFor="f-status">Status inicial</label>
                      <select id="f-status" className="select" aria-describedby="f-status-h" {...register('status')}>
                        <option value="active">Ativa: os membros já podem acessar</option><option value="suspended">Suspensa: bloqueia o acesso dos membros</option>
                      </select>
                      <span id="f-status-h" className="hint">Dá para mudar a qualquer momento na ficha.</span>
                    </div>
                    <div className="field">
                      <label htmlFor="f-ativ">Data de ativação</label>
                      <input id="f-ativ" type="date" className="input" aria-describedby="f-ativ-h" {...register('activated_on')} />
                      <span id="f-ativ-h" className="hint">Início oficial da operação. Serve de base para os prazos da jornada.</span>
                    </div>
                  </div>
                </div>
                <div className="fw-section">
                  <h3>Titular da franquia</h3>
                  <Switch id="f-conv" checked={values.invite_titular} onChange={(v) => setValue('invite_titular', v, { shouldValidate: true, shouldDirty: true })} title="Convidar o titular agora">
                    A pessoa recebe um e-mail para criar a senha. <strong>O e-mail é enviado de verdade</strong> assim que você confirmar. Se preferir, convide depois pela ficha.
                  </Switch>
                  {values.invite_titular && (
                    <div className="fw-reveal">
                      <div className="fw-grid">
                        <div className="field"><label htmlFor="f-tit-n">Nome do titular</label><input id="f-tit-n" className="input" autoComplete="off" {...register('titular_name')} /></div>
                        <div className="field"><label htmlFor="f-tit-e">E-mail do titular <span className="req" aria-hidden="true">*</span></label>
                          <input id="f-tit-e" type="email" className="input" autoComplete="off" aria-required="true" aria-invalid={!!errors.titular_email} aria-describedby="f-tit-e-e" {...register('titular_email')} />
                          <FieldError id="f-tit-e-e" message={errors.titular_email?.message} /></div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="fw-section">
                  <h3>Jornada de implantação</h3>
                  {(templates.data ?? []).length === 0
                    ? <p className="small muted">Nenhum modelo de jornada publicado ainda. Crie um em Onboarding e atribua depois pela ficha.</p>
                    : (
                      <>
                        <Switch id="f-onb" checked={values.assign_onboarding} onChange={(v) => setValue('assign_onboarding', v, { shouldValidate: true, shouldDirty: true })} title="Atribuir uma jornada de implantação">
                          A franquia recebe a lista de etapas (leituras, cursos e tarefas) com prazos a partir da data de ativação.
                        </Switch>
                        {values.assign_onboarding && (
                          <div className="fw-reveal">
                            <div className="field"><label htmlFor="f-onb-m">Modelo da jornada</label>
                              <select id="f-onb-m" className="select" aria-invalid={!!errors.onboarding_version} aria-describedby="f-onb-e" {...register('onboarding_version')}><option value="">Selecione</option>{(templates.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
                              <FieldError id="f-onb-e" message={errors.onboarding_version?.message} /></div>
                          </div>
                        )}
                        {errors.assign_onboarding && <FieldError id="f-onb-s" message={errors.assign_onboarding.message} />}
                      </>
                    )}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="rv-grid">
                  {reviewCard('Identificação', 0, [['Nome', values.name.trim()], ['Razão social', values.legal_name.trim() || null], ['CNPJ', onlyDigits(values.cnpj) ? maskCnpj(values.cnpj) : null], ['CPF do franqueado', onlyDigits(values.cpf) ? maskCpf(values.cpf) : null], ['E-mail', values.contact_email.trim() || null], ['Telefone', onlyDigits(values.contact_phone) ? maskPhone(values.contact_phone) : null], ['Contrato assinado em', values.contract_signed_on ? fmtDate(values.contract_signed_on) : null], ['Arquivo do contrato', contractFile ? `${contractFile.name} (${fmtSize(contractFile.size)})` : null]])}
                  {reviewCard('Localização', 1, [['Cidade', place || null], ['Estado', UFS.find(([c]) => c === values.state)?.[1] ?? null], ['Região', regionName ?? null], ['Endereço', [values.address.trim(), values.postal_code].filter(Boolean).join(' · ') || null], ['Territórios', terr.length ? terr.map((t) => `${t.name}${t.kind === 'new' ? ' (novo)' : t.shared ? ' (compartilhado)' : ''}`).join(', ') : null]])}
                  {reviewCard('Ativação', 2, [['Status', values.status === 'active' ? 'Ativa' : 'Suspensa'], ['Ativação', values.activated_on ? fmtDate(values.activated_on) : null], ['Titular', values.invite_titular ? (values.titular_name.trim() ? `${values.titular_name.trim()} · ${values.titular_email.trim()}` : values.titular_email.trim()) : 'convidar depois'], ['Jornada', values.assign_onboarding ? (templates.data ?? []).find((t) => t.id === values.onboarding_version)?.label ?? null : 'atribuir depois']])}
                  <section className="rv-card" aria-label="O que vai acontecer">
                    <header><h3>O que vai acontecer</h3></header>
                    <ul className="rv-plan">
                      <li><span className="ic"><Building2 size={16} aria-hidden="true" /></span><span>Cadastrar <b>{values.name.trim() || 'a franquia'}</b><small>Tudo numa só operação: se algo falhar, nada fica gravado.</small></span></li>
                      <li><span className="ic"><MapPinned size={16} aria-hidden="true" /></span><span>{terr.length ? `Vincular ${terr.length} território${terr.length > 1 ? 's' : ''}${newTerr ? `, criando ${newTerr}` : ''}` : 'Sem território agora'}<small>{terr.length ? terr.map((t) => t.name).join(', ') : 'Atribua depois em Territórios.'}</small></span></li>
                      <li><span className="ic"><UserPlus size={16} aria-hidden="true" /></span><span>{values.invite_titular ? <>Enviar convite para <b>{values.titular_email.trim()}</b></> : 'Nenhum convite agora'}<small>{values.invite_titular ? 'Um e-mail real será enviado ao titular.' : 'Convide o titular quando quiser, pela ficha.'}</small></span></li>
                      {contractFile && <li><span className="ic"><FileText size={16} aria-hidden="true" /></span><span>Guardar o contrato <b>{contractFile.name}</b><small>Enviado em área privada logo após criar a franquia. Se o envio falhar, a franquia continua criada e você tenta de novo.</small></span></li>}
                      {values.assign_onboarding && <li><span className="ic"><Route size={16} aria-hidden="true" /></span><span>Atribuir a jornada de implantação<small>Com prazos a partir de {values.activated_on ? fmtDate(values.activated_on) : 'hoje'}.</small></span></li>}
                    </ul>
                  </section>
                </div>
                {terr.some((t) => t.kind === 'existing' && t.shared) && <Alert tone="warning">Você escolheu território(s) com dono exclusivo: ao criar, o dono atual passa a dividir o território com esta franquia.</Alert>}
                {values.status === 'suspended' && <Alert tone="warning">A franquia nascerá suspensa: os membros não conseguirão acessar até você ativá-la.</Alert>}
                {values.invite_titular && values.status !== 'active' && <Alert tone="warning">O titular receberá o convite, mas só acessará depois que a franquia for ativada.</Alert>}
              </>
            )}
          </div>

          <div className="fw-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)} disabled={step === 0 || phase === 'running'}><ArrowLeft size={16} aria-hidden="true" />Voltar</button>
            <div className="row">
              <Link to="/admin/franquias" className="btn btn-ghost">Cancelar</Link>
              {step < 3
                ? <button type="submit" className="btn btn-primary">Continuar<ArrowRight size={16} aria-hidden="true" /></button>
                : <button type="submit" className="btn btn-primary" disabled={phase === 'running'}>{phase === 'running' ? <><Loader2 size={16} className="spin" aria-hidden="true" />Criando…</> : <><Check size={16} aria-hidden="true" />Criar franquia</>}</button>}
            </div>
          </div>
        </form>
        <div className="fw-preview"><FranchisePreview v={values} territories={terr} regionName={regionName} logoUrl={logoPreview} /></div>
      </div>
    </>
  );
}
