import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { PageHead } from '../../components/ui';

const modules: Record<string, [string, string, string]> = {
  jornada: ['Minha jornada (Onboarding)', 'P3', 'Etapas, checklist e evidências da jornada de ativação.'],
  oportunidades: ['Mapa de oportunidades', 'P6', 'Busca territorial de estabelecimentos, favoritos e listas de visita.'],
  documentos: ['Documentos', 'P2', 'Biblioteca oficial com versão vigente, confirmação de leitura e download privado.'],
  marketing: ['Central de Marketing', 'P2', 'Campanhas e peças oficiais segmentadas por região.'],
  studio: ['Marketing Studio', 'breve', 'Editor com modelos oficiais e criação de artes com a marca da rede.'],
  ensina: ['Boi Ensina', 'P3', 'Cursos, trilhas, avaliações e certificados.'],
  ia: ['Boi IA', 'P4', 'Assistente com respostas baseadas em documentos oficiais autorizados.'],
  atendimento: ['Atendimento', 'P2', 'Chamados com a franqueadora, SLA e histórico.'],
  sugestoes: ['Sugestões', 'P7', 'Canal privado de sugestões com retorno da franqueadora.'],
  conecta: ['Boi Conecta', 'P2', 'Feed oficial e unilateral da franqueadora, com aprovação e agendamento.'],
  'brand-kit': ['Brand Kit', 'P5', 'Ativos de marca versionados para o Studio.'],
  aprovacoes: ['Aprovações Studio', 'P5', 'Fila de revisão das criações livres.'],
  onboarding: ['Onboarding (admin)', 'P3', 'Templates de jornada, atribuição e validação de evidências.'],
  relatorios: ['Relatórios', 'P9', 'Relatórios consolidados de uso. Os relatórios de leitura já estão em cada documento e publicação.'],
  configuracoes: ['Configurações', 'P1+', 'Marca, integrações e segurança.'],
};

// Rota honesta para módulos ainda não implementados: sem botões falsos nem dados de exemplo.
export default function EmBreve({ area, modulo }: { area: 'portal' | 'admin'; modulo: string }) {
  const [title, phase, desc] = modules[modulo] ?? ['Módulo', '—', 'Módulo previsto no PRD.'];
  if (phase === 'breve') {
    const base = area === 'admin' ? '/admin' : '/portal';
    return (
      <>
        <PageHead title={<>{title} <span className="badge badge-accent" style={{ verticalAlign: 'middle' }}>Em breve</span></>} />
        <div className="card card-pad state">
          <div className="state-icon"><Clock size={26} aria-hidden="true" /></div>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Estamos preparando o {title}</h2>
          <p className="small muted" style={{ maxWidth: 480 }}>{desc} Ele ainda não está liberado. Enquanto isso, use a galeria de criativos da franqueadora{area === 'portal' ? ' ou peça um material sob medida para a equipe de marketing' : ' e atenda as solicitações de material das franquias'}.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn btn-primary" to={`${base}/galeria`}>Abrir a galeria de criativos</Link>
            <Link className="btn btn-secondary" to={area === 'admin' ? '/admin/solicitacoes' : '/portal/solicitacoes'}>{area === 'admin' ? 'Ver solicitações' : 'Solicitar material'}</Link>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHead title={title} />
      <div className="card card-pad state">
        <div className="state-icon"><Clock size={26} aria-hidden="true" /></div>
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Disponível na fase {phase}</h2>
        <p className="small muted" style={{ maxWidth: 460 }}>{desc} Este módulo ainda não foi implementado; nenhuma informação aqui é real.</p>
        <Link className="btn btn-secondary" to={area === 'admin' ? '/admin' : '/portal'}>Voltar ao início</Link>
      </div>
    </>
  );
}
