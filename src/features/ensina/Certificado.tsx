import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import logoVermelho from '../../assets/logo-vermelho.webp';
import { supabase } from '../../lib/supabase';
import { fmtDate } from '../../lib/format';
import { LoadingRows, StateBox } from '../../components/ui';

// Certificado imprimível (o navegador gera o PDF). Verificação exige estar autenticado (ADR-0007).
export default function Certificado() {
  const { code = '' } = useParams();
  const q = useQuery({
    queryKey: ['certificate', code],
    queryFn: async () => { const { data, error } = await supabase.rpc('verify_certificate', { p_code: code }); if (error) throw error; return data?.[0] ?? null; },
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (!q.data) return <div className="card"><StateBox kind="empty" title="Certificado não encontrado" text="Confira o código informado." /></div>;
  const c = q.data;
  return (
    <div className="stack">
      <div className="row no-print"><button className="btn btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />Imprimir ou salvar em PDF</button></div>
      <article className="certificate" aria-label="Certificado">
        <img src={logoVermelho} alt="Boi Delivery" style={{ width: 96, margin: '0 auto' }} />
        <p className="cert-eyebrow">Boi Ensina · Certificado de conclusão</p>
        <p className="cert-text">Certificamos que</p>
        <h1 className="cert-name">{c.holder ?? 'Participante'}</h1>
        <p className="cert-text">concluiu o curso</p>
        <h2 className="cert-course">{c.course}</h2>
        <p className="cert-text">em {fmtDate(c.issued_at)}{c.score != null ? `, com nota ${c.score}` : ''}.</p>
        <p className="cert-code">Código de verificação: <strong>{code.toUpperCase()}</strong></p>
      </article>
    </div>
  );
}
