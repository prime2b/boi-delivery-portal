import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { safeInternalLink, type Citation } from './api';

// Texto puro: [n] vira chip de citação; nenhuma URL do texto é clicável.
export function AnswerText({ text, citations }: { text: string; citations: Citation[] }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = /^\[(\d{1,2})\]$/.exec(p);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        const c = citations.find((x) => x.n === Number(m[1]));
        if (!c) return <Fragment key={i}>{p}</Fragment>;
        const label = citeLabel(c);
        const link = safeInternalLink(c.link);
        return link ? <Link key={i} to={link} className="cite" title={label} aria-label={`Fonte ${c.n}: ${label}`}>{c.n}</Link>
          : <span key={i} className="cite" title={label} aria-label={`Fonte ${c.n}: ${label}`}>{c.n}</span>;
      })}
    </>
  );
}

export const citeLabel = (c: Citation) => [c.title, c.version ? `versão ${c.version}` : null, c.page ? `página ${c.page}` : null].filter(Boolean).join(', ');
