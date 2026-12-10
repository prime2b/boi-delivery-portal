import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, MailOpen, ShieldCheck } from 'lucide-react';
import logoBranco from '../assets/logo-branco.webp';
import logoVermelho from '../assets/logo-vermelho.webp';
import hero from '../assets/login-hero.webp';
import '../styles/login.css';

// Estrela de 4 pontas — ornamento recorrente nas artes oficiais.
function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 0c.9 6.4 5.6 11.1 12 12-6.4.9-11.1 5.6-12 12-.9-6.4-5.6-11.1-12-12C6.4 11.1 11.1 6.4 12 0Z" />
    </svg>
  );
}

// Borda ondulada (faixa amarela + recorte creme), inspirada nas ondas das peças.
function Wave() {
  const wave = (x: number) => {
    let d = `M${x} 0`;
    for (let y = 0; y < 1000; y += 100) d += ` Q${x - 14} ${y + 25} ${x} ${y + 50} T${x} ${y + 100}`;
    return d;
  };
  return (
    <svg className="lg-wave" viewBox="0 0 36 1000" preserveAspectRatio="none" aria-hidden="true">
      <path d={`${wave(18)} L36 1000 L36 0 Z`} />
      <path d={`${wave(30)} L36 1000 L36 0 Z`} />
    </svg>
  );
}

export default function Login() {
  const nav = useNavigate();
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get('email'));
    if (!/^\S+@\S+\.\S+$/.test(email) || !String(data.get('senha'))) {
      setError('Informe um e-mail válido e sua senha.');
      return;
    }
    setError('');
    setLoading(true);
    // Protótipo: sem autenticação real; apenas simula a transição.
    setTimeout(() => nav(email.startsWith('admin') ? '/admin' : '/portal'), 700);
  }

  return (
    <div className="lg">
      <section className="lg-visual" aria-label="Boi Delivery">
        <img className="lg-visual__img" src={hero} alt="Mascote do Boi Delivery acenando em uma moto de entrega" />
        <Star className="lg-star lg-star--1" />
        <Star className="lg-star lg-star--2" />
        <Star className="lg-star lg-star--3" />
        <div className="lg-top lg-in">
          <img src={logoBranco} alt="Boi Delivery" />
          <span className="lg-pill"><i aria-hidden="true" /><span>Rede de franqueados</span></span>
        </div>
        <div className="lg-copy">
          <span className="lg-eyebrow lg-in lg-d1">Portal do Franqueado</span>
          <h1 className="lg-title lg-in lg-d2">Sua região,<br />com a força<br /><em>da rede.</em></h1>
          <p className="lg-lede lg-in lg-d3">Comunicados oficiais, campanhas, treinamento e suporte da franqueadora em um só lugar.</p>
          <ul className="lg-tags lg-in lg-d4" aria-label="Recursos do portal">
            <li>Boi Conecta</li><li>Marketing Studio</li><li>Boi Ensina</li><li>Boi IA</li>
          </ul>
        </div>
        <Wave />
      </section>

      <main className="lg-panel">
        <div className="lg-panel__head lg-in"><span className="lg-demo" role="note">Protótipo · login simulado</span></div>

        <div className="lg-form-wrap">
          <img className="lg-mark lg-in lg-d1" src={logoVermelho} alt="" />
          <h2 className="lg-h lg-in lg-d2">Bem-vindo de volta</h2>
          <p className="lg-sub lg-in lg-d2">Entre com o e-mail cadastrado no seu convite.</p>

          <form className="lg-form" onSubmit={submit} noValidate aria-describedby={error ? 'lg-erro' : undefined}>
            {error && <div id="lg-erro" className="lg-error" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</div>}
            <div className="lg-field lg-in lg-d3">
              <input id="email" name="email" type="email" placeholder=" " autoComplete="email" aria-invalid={!!error} required />
              <label htmlFor="email">E-mail</label>
            </div>
            <div className="lg-field lg-field--pw lg-in lg-d4">
              <input id="senha" name="senha" type={show ? 'text' : 'password'} placeholder=" " autoComplete="current-password" aria-invalid={!!error} required />
              <label htmlFor="senha">Senha</label>
              <button type="button" className="lg-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show}>
                {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
              </button>
            </div>
            <div className="lg-row lg-in lg-d4">
              <label className="lg-check"><input type="checkbox" name="lembrar" /> Manter conectado</label>
              <Link to="/recuperar-senha" className="lg-link">Esqueci minha senha</Link>
            </div>
            <button className="lg-submit lg-in lg-d5" type="submit" disabled={loading} aria-busy={loading}>
              {loading ? <><span className="lg-spinner" aria-hidden="true" /><span>Entrando…</span></> : <><span>Entrar no portal</span><ArrowRight size={20} aria-hidden="true" /></>}
            </button>

            <div className="lg-divider lg-in lg-d6" aria-hidden="true">primeiro acesso</div>
            <div className="lg-invite lg-in lg-d6">
              <MailOpen size={18} aria-hidden="true" />
              <span>O acesso é <strong>somente por convite</strong>. Use o link enviado ao seu e-mail para criar a senha.</span>
            </div>
          </form>
        </div>

        <footer className="lg-foot lg-in lg-d6">
          <span><ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2 }} /> Administradores usarão verificação em duas etapas (P1)</span>
          <span>Dica da demo: e-mail iniciando com “admin” abre o painel</span>
        </footer>
      </main>
    </div>
  );
}
