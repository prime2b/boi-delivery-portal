import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import AuthLayout from './AuthLayout';
import { FloatField } from './fields';

const schema = z.object({ email: z.string().trim().email('Informe um e-mail válido.') });

export default function RecuperarSenha() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string }>({ resolver: zodResolver(schema) });

  async function onSubmit(v: { email: string }) {
    setError('');
    const { error: e } = await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: `${window.location.origin}/redefinir-senha` });
    // Resposta neutra para não revelar se o e-mail existe; só erros de infraestrutura aparecem.
    if (e && !/not found|user/i.test(e.message)) { setError(friendlyError(e)); return; }
    setSent(true);
  }

  return (
    <AuthLayout title="Recuperar senha" subtitle="Enviaremos um link para você criar uma nova senha.">
      {sent ? (
        <div className="stack" style={{ marginTop: 24 }}>
          <div className="alert alert-success" role="status"><CheckCircle2 size={18} aria-hidden="true" /><div>Se houver um acesso com este e-mail, você receberá o link em instantes.</div></div>
          <Link to="/login" className="lg-link">Voltar ao login</Link>
        </div>
      ) : (
        <form className="lg-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          {error && <div className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
          <FloatField id="email" label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <button className="lg-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>{isSubmitting ? 'Enviando…' : 'Enviar link'}</button>
          <Link to="/login" className="lg-link small">Voltar ao login</Link>
        </form>
      )}
    </AuthLayout>
  );
}
