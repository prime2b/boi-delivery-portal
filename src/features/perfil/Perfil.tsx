import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { Alert, FieldError, PageHead, StatusBadge } from '../../components/ui';
import PreferenciasNotificacao from './PreferenciasNotificacao';

const schema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome.').max(120),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
});
type Form = z.infer<typeof schema>;

export default function Perfil() {
  const auth = useAuth();
  const qc = useQueryClient();
  const uid = auth.session!.user.id;
  const [saved, setSaved] = useState(false);
  const profile = useQuery({
    queryKey: ['profile', uid],
    queryFn: async () => { const { data, error } = await supabase.from('profiles').select('full_name,phone').eq('id', uid).single(); if (error) throw error; return data; },
  });
  const factors = useQuery({
    queryKey: ['mfa-factors', uid],
    queryFn: async () => { const { data, error } = await supabase.auth.mfa.listFactors(); if (error) throw error; return data.totp.filter((f) => f.status === 'verified'); },
  });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });
  useEffect(() => { if (profile.data) reset({ full_name: profile.data.full_name ?? '', phone: profile.data.phone ?? '' }); }, [profile.data, reset]);

  const save = useMutation({
    mutationFn: async (v: Form) => { const { error } = await supabase.from('profiles').update({ full_name: v.full_name, phone: v.phone || null }).eq('id', uid); if (error) throw error; },
    onSuccess: async () => { setSaved(true); await qc.invalidateQueries({ queryKey: ['profile'] }); await auth.refresh(); },
  });

  return (
    <>
      <PageHead title="Meu perfil e segurança" />
      <div className="grid grid-2">
        <form className="card card-pad stack" onSubmit={handleSubmit((v) => { setSaved(false); return save.mutateAsync(v).catch(() => undefined); })} noValidate>
          <h2 style={{ fontSize: 'var(--text-md)' }}>Dados pessoais</h2>
          {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
          {saved && <Alert tone="success">Perfil atualizado.</Alert>}
          <div className="field"><label htmlFor="p-email">E-mail</label><input id="p-email" className="input" value={auth.session?.user.email ?? ''} readOnly aria-describedby="p-email-h" /><span id="p-email-h" className="hint">Para alterar o e-mail, fale com a franqueadora.</span></div>
          <div className="field"><label htmlFor="p-nome">Nome completo</label><input id="p-nome" className="input" aria-invalid={!!errors.full_name} aria-describedby="p-nome-e" {...register('full_name')} /><FieldError id="p-nome-e" message={errors.full_name?.message} /></div>
          <div className="field"><label htmlFor="p-tel">Telefone</label><input id="p-tel" className="input" inputMode="tel" {...register('phone')} /></div>
          <button className="btn btn-primary" type="submit" disabled={isSubmitting} style={{ alignSelf: 'flex-start' }}>{isSubmitting ? 'Salvando…' : 'Salvar'}</button>
        </form>
        <div className="stack">
          <section className="card card-pad stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}>Meus vínculos</h2>
            <ul className="list-plain">
              {auth.memberships.map((m) => <li key={m.membership_id}><span className="grow"><strong>{m.role_name}</strong><span className="xs muted" style={{ display: 'block' }}>{m.franchise_name ?? 'Franqueadora'}</span></span><StatusBadge status={m.status} /></li>)}
            </ul>
          </section>
          <section className="card card-pad stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}><ShieldCheck size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Verificação em duas etapas</h2>
            {factors.data && factors.data.length > 0
              ? <p className="small">Ativa com aplicativo autenticador. Sessão atual: <strong>{auth.aal?.currentLevel === 'aal2' ? 'verificada' : 'sem verificação'}</strong>.</p>
              : <p className="small muted">Não configurada.{auth.isNetwork ? ' Obrigatória para a equipe da franqueadora.' : ' Opcional para franqueados.'}</p>}
            {(!factors.data || factors.data.length === 0) && <Link to="/mfa" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>Configurar agora</Link>}
          </section>
          <PreferenciasNotificacao uid={uid} />
        </div>
      </div>
    </>
  );
}
