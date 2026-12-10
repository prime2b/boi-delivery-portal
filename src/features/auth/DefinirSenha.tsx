import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { useAuth } from '../../lib/auth';
import AuthLayout from './AuthLayout';
import { FloatField, passwordHint, passwordRule } from './fields';

// Usada em dois fluxos: aceitar convite (com nome) e redefinir senha.
export default function DefinirSenha({ mode }: { mode: 'convite' | 'redefinir' }) {
  const nav = useNavigate();
  const auth = useAuth();
  const [error, setError] = useState('');
  const schema = z.object({
    full_name: mode === 'convite' ? z.string().trim().min(2, 'Informe seu nome.').max(120) : z.string().optional(),
    password: z.string().regex(passwordRule, passwordHint),
    confirm: z.string(),
  }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem.' });
  type Form = z.infer<typeof schema>;
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  if (!auth.loading && !auth.session) {
    return (
      <AuthLayout title="Link inválido ou expirado" subtitle={mode === 'convite' ? 'Peça à franqueadora ou ao titular da franquia um novo convite.' : 'Solicite um novo link de redefinição.'}>
        <div style={{ marginTop: 24 }}><Link className="lg-link" to={mode === 'convite' ? '/login' : '/recuperar-senha'}>{mode === 'convite' ? 'Ir para o login' : 'Solicitar novo link'}</Link></div>
      </AuthLayout>
    );
  }

  async function onSubmit(v: Form) {
    setError('');
    const { error: e } = await supabase.auth.updateUser({ password: v.password });
    if (e) { setError(friendlyError(e)); return; }
    if (mode === 'convite' && v.full_name && auth.session) {
      await supabase.from('profiles').update({ full_name: v.full_name }).eq('id', auth.session.user.id);
      await supabase.rpc('accept_invitations');
    }
    await auth.refresh();
    nav('/', { replace: true });
  }

  return (
    <AuthLayout title={mode === 'convite' ? 'Aceitar convite' : 'Nova senha'} subtitle={mode === 'convite' ? `Crie sua senha para ${auth.session?.user.email ?? 'seu acesso'}.` : 'Defina uma nova senha de acesso.'}>
      <form className="lg-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && <div className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
        {mode === 'convite' && <FloatField id="nome" label="Seu nome completo" autoComplete="name" error={errors.full_name?.message} {...register('full_name')} />}
        <FloatField id="senha" label="Nova senha" type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
        <FloatField id="confirmar" label="Confirmar senha" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
        <p className="hint">{passwordHint}</p>
        <button className="lg-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>{isSubmitting ? 'Salvando…' : mode === 'convite' ? 'Criar senha e entrar' : 'Salvar nova senha'}</button>
      </form>
    </AuthLayout>
  );
}
