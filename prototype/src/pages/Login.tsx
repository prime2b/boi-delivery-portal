import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, LogIn } from 'lucide-react';
import logoBranco from '../assets/logo-branco.webp';
import logoVermelho from '../assets/logo-vermelho.webp';
import { img } from '../data/demo';

export default function Login() {
  const nav = useNavigate();
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!String(data.get('email')).includes('@') || !String(data.get('senha'))) {
      setError('Informe e-mail e senha válidos.');
      return;
    }
    setError('');
    setLoading(true);
    // Protótipo: sem autenticação real. Apenas simula a transição visual.
    setTimeout(() => nav(String(data.get('email')).startsWith('admin') ? '/admin' : '/portal'), 500);
  }

  return (
    <>
      <div className="demo-bar" role="note">Protótipo P0 · login simulado, sem autenticação real · use qualquer e-mail (iniciando com “admin” abre o painel)</div>
      <div className="login">
        <section className="login-art" aria-label="Boi Delivery">
          <img src={logoBranco} alt="Boi Delivery" style={{ width: 120, position: 'relative' }} />
          <div style={{ position: 'relative', maxWidth: 420 }}>
            <h1 style={{ fontSize: 'var(--text-display)', color: 'var(--brand-on-primary)' }}>Portal do Franqueado</h1>
            <p style={{ color: 'var(--brand-on-primary-muted)', marginTop: 8 }}>Comunicados oficiais, marketing, treinamento e suporte da rede em um só lugar.</p>
          </div>
          <img className="art" src={img.fixado} alt="" />
        </section>
        <section className="login-form">
          <form onSubmit={submit} noValidate aria-describedby={error ? 'login-erro' : undefined}>
            <img src={logoVermelho} alt="" style={{ width: 72 }} />
            <div>
              <h2>Entrar</h2>
              <p className="muted small">Acesso somente por convite. Não há cadastro público.</p>
            </div>
            {error && <div id="login-erro" className="alert alert-danger" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
            <div className="field">
              <label htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" className="input" autoComplete="email" aria-invalid={!!error} required />
            </div>
            <div className="field">
              <div className="row-between"><label htmlFor="senha">Senha</label><Link to="/recuperar-senha" className="small">Esqueci minha senha</Link></div>
              <div style={{ position: 'relative' }}>
                <input id="senha" name="senha" type={show ? 'text' : 'password'} className="input" autoComplete="current-password" aria-invalid={!!error} required style={{ paddingRight: 48 }} />
                <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show} style={{ position: 'absolute', right: 2, top: 2 }}>
                  {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button className="btn btn-primary btn-block" type="submit" disabled={loading} aria-busy={loading}>
              <LogIn size={18} aria-hidden="true" />{loading ? 'Entrando…' : 'Entrar'}
            </button>
            <p className="xs muted">Administradores usarão verificação em duas etapas (MFA) — definida no PRD, a implementar na P1.</p>
          </form>
        </section>
      </div>
    </>
  );
}
