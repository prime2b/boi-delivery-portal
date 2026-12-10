import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { useAuth } from '../../lib/auth';
import AuthLayout from './AuthLayout';

type Enroll = { factorId: string; qr: string; secret: string };

// Verificação em duas etapas (TOTP) obrigatória para papéis da franqueadora.
// O banco só concede permissões de rede com sessão aal2.
export default function Mfa() {
  const nav = useNavigate();
  const auth = useAuth();
  const [mode, setMode] = useState<'loading' | 'enroll' | 'verify'>('loading');
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const { data, error: e } = await supabase.auth.mfa.listFactors();
      if (cancel) return;
      if (e) { setError(friendlyError(e)); return; }
      const verified = data.totp.find((f) => f.status === 'verified');
      if (verified) { setFactorId(verified.id); setMode('verify'); return; }
      // Remove fatores não verificados de tentativas anteriores e inicia novo cadastro.
      for (const f of data.all.filter((x) => x.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error: enErr } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Portal ${new Date().toISOString().slice(0, 10)}` });
      if (cancel) return;
      if (enErr) { setError(friendlyError(enErr)); return; }
      setEnroll({ factorId: en.id, qr: en.totp.qr_code, secret: en.totp.secret });
      setFactorId(en.id);
      setMode('enroll');
    })();
    return () => { cancel = true; };
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId || !/^\d{6}$/.test(code)) { setError('Digite o código de 6 dígitos.'); return; }
    setBusy(true); setError('');
    const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (vErr) { setError(friendlyError(vErr)); return; }
    await auth.refresh();
    nav('/admin', { replace: true });
  }

  return (
    <AuthLayout title="Verificação em duas etapas" subtitle={mode === 'enroll' ? 'Configure um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, 1Password…).' : 'Digite o código do seu aplicativo autenticador.'}
      footer={<button className="lg-link" style={{ border: 0, background: 'none', cursor: 'pointer' }} onClick={() => { void auth.signOut().then(() => nav('/login')); }}>Sair e entrar com outra conta</button>}>
      <form className="lg-form" onSubmit={verify} noValidate>
        {error && <div className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
        {mode === 'loading' && !error && <p className="muted small" aria-busy="true">Preparando…</p>}
        {mode === 'enroll' && enroll && (
          <div className="stack-sm" style={{ alignItems: 'center' }}>
            <img className="qr" src={enroll.qr} alt="QR code para cadastrar o portal no aplicativo autenticador" />
            <p className="xs muted" style={{ textAlign: 'center' }}>Não consegue ler? Digite a chave: <code style={{ wordBreak: 'break-all' }}>{enroll.secret}</code></p>
          </div>
        )}
        {mode !== 'loading' && (
          <>
            <div className="field">
              <label htmlFor="otp" className="small" style={{ fontWeight: 600 }}>Código de 6 dígitos</label>
              <input id="otp" className="input otp-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-invalid={!!error} />
            </div>
            <button className="lg-submit" type="submit" disabled={busy} aria-busy={busy}><ShieldCheck size={18} aria-hidden="true" /><span>{busy ? 'Verificando…' : 'Verificar e continuar'}</span></button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
