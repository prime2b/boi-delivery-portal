import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowRight, MailOpen, ShieldCheck } from 'lucide-react';
import { supabase, supabaseConfigured } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import AuthLayout from './AuthLayout';
import { FloatField } from './fields';

const schema = z.object({ email: z.string().trim().email('Informe um e-mail válido.'), password: z.string().min(1, 'Informe sua senha.') });
type Form = z.infer<typeof schema>;

export default function Login() {
  const nav = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  async function onSubmit(v: Form) {
    setError('');
    const { error: e } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
    if (e) { setError(friendlyError(e)); return; }
    nav('/', { replace: true });
  }

  return (
    <AuthLayout title="Bem-vindo de volta" subtitle="Entre com o e-mail cadastrado no seu convite."
      footer={<span><ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2 }} /> Equipe da franqueadora usa verificação em duas etapas. · <Link to="/privacidade" className="lg-link">Privacidade</Link></span>}>
      {!supabaseConfigured && <div className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />Ambiente não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.</div>}
      <form className="lg-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && <div className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
        <FloatField id="email" label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <FloatField id="senha" label="Senha" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <div className="lg-row"><span /><Link to="/recuperar-senha" className="lg-link">Esqueci minha senha</Link></div>
        <button className="lg-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting ? <><span className="lg-spinner" aria-hidden="true" /><span>Entrando…</span></> : <><span>Entrar no portal</span><ArrowRight size={20} aria-hidden="true" /></>}
        </button>
        <div className="lg-divider" aria-hidden="true">primeiro acesso</div>
        <div className="lg-invite"><MailOpen size={18} aria-hidden="true" /><span>O acesso é <strong>somente por convite</strong>. Use o link enviado ao seu e-mail para criar a senha.</span></div>
      </form>
    </AuthLayout>
  );
}
