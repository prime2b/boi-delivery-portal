import type { ReactNode } from 'react';
import logoBranco from '../../assets/logo-branco.webp';
import logoVermelho from '../../assets/logo-vermelho.webp';
import hero from '../../assets/login-hero.webp';
import heroSmall from '../../assets/login-hero-800.webp';
import '../../styles/login.css';

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 0c.9 6.4 5.6 11.1 12 12-6.4.9-11.1 5.6-12 12-.9-6.4-5.6-11.1-12-12C6.4 11.1 11.1 6.4 12 0Z" />
    </svg>
  );
}

// Layout das telas públicas (login, convite, recuperação, MFA) — design aprovado na P0.
export default function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="lg">
      <section className="lg-visual" aria-label="Boi Delivery">
        <img className="lg-visual__img" src={hero} srcSet={`${heroSmall} 800w, ${hero} 1400w`} sizes="(max-width: 1023px) 100vw, 50vw" width={1400} height={1235} fetchPriority="high" alt="Mascote do Boi Delivery acenando em uma moto de entrega" />
        <Star className="lg-star lg-star--1" /><Star className="lg-star lg-star--2" /><Star className="lg-star lg-star--3" />
        <div className="lg-top lg-in">
          <img src={logoBranco} alt="Boi Delivery" />
          <span className="lg-pill"><i aria-hidden="true" /><span>Rede de franqueados</span></span>
        </div>
        <div className="lg-copy">
          <span className="lg-eyebrow lg-in lg-d1">Portal do Franqueado</span>
          <p className="lg-title lg-in lg-d2">Sua região,<br />com a força<br /><em>da rede.</em></p>
          <p className="lg-lede lg-in lg-d3">Comunicados oficiais, campanhas, treinamento e suporte da franqueadora em um só lugar.</p>
        </div>
      </section>
      <main className="lg-panel">
        <div className="lg-form-wrap">
          <img className="lg-mark lg-in lg-d1" src={logoVermelho} alt="" />
          <h1 className="lg-h lg-in lg-d2">{title}</h1>
          {subtitle && <p className="lg-sub lg-in lg-d2">{subtitle}</p>}
          <div className="lg-in lg-d3">{children}</div>
        </div>
        {footer && <footer className="lg-foot">{footer}</footer>}
      </main>
    </div>
  );
}
