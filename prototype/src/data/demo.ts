/**
 * DADOS FICTÍCIOS — exclusivos do protótipo P0.
 * Nenhum valor aqui é informação oficial, métrica real ou integração.
 * Imagens: derivados otimizados das artes oficiais em references/marketing/selecionadas.
 */
import fixado from '../assets/marketing/fixado-post.webp';
import premium from '../assets/marketing/sem-titulo-1-03.webp';
import selecione from '../assets/marketing/sem-titulo-1-04.webp';
import churrascoPraia from '../assets/marketing/avulsos-boidia-do-trabalho.webp';
import balcao from '../assets/marketing/boi-delivery-julhopost-2.webp';
import corte from '../assets/marketing/boi-delivery-julhopost-3.webp';
import celular from '../assets/marketing/boi-delivery-novembropost-4.webp';
import natal from '../assets/marketing/boi-dezembropost-1.webp';
import dezembro from '../assets/marketing/boi-dezembropost-3.webp';
import conquiste from '../assets/marketing/boi-junhopost-8.webp';
import clique from '../assets/marketing/boi-postspost-2.webp';
import churrasco from '../assets/marketing/carrossel-2-02.webp';
import notificacao from '../assets/marketing/posts-do-boipost-6.webp';
import capa from '../assets/marketing/proposta-comercial-boi-deliverycapa.webp';
import ondeEntra from '../assets/marketing/proposta-comercial-boi-deliveryonde-o-franqueado-entra.webp';
import quebrar from '../assets/marketing/proposta-comercial-boi-deliveryquebrar-franquia-tradicional.webp';
import sozinho from '../assets/marketing/proposta-comercial-boi-deliveryvoce-nao-comeca-sozinho.webp';

export const img = { fixado, premium, selecione, churrascoPraia, balcao, corte, celular, natal, dezembro, conquiste, clique, churrasco, notificacao, capa, ondeEntra, quebrar, sozinho };

export const demoUser = { name: 'Ana Ribeiro', initials: 'AR', role: 'Franqueada titular', franchise: 'Franquia Exemplo — Campinas/SP' };
export const demoAdmin = { name: 'Carlos Lima', initials: 'CL', role: 'Marketing / editor', franchise: 'Franqueadora' };

export type FeedPost = { id: string; title: string; excerpt: string; type: string; date: string; image: string; pinned?: boolean; mustRead?: boolean; read?: boolean; cta?: string };
export const feed: FeedPost[] = [
  { id: 'p1', title: 'Campanha de Dezembro disponível na Central de Marketing', excerpt: 'Peças para feed e stories com o tema “Dezembro chegou”. Personalize a região no Studio usando o template oficial.', type: 'Campanha', date: '10/12/2026', image: dezembro, pinned: true, cta: 'Abrir campanha' },
  { id: 'p2', title: 'Novo guia de abordagem para acougues parceiros', excerpt: 'Documento atualizado com roteiro de primeira visita. Leitura obrigatória para titulares.', type: 'Comunicado', date: '09/12/2026', image: balcao, mustRead: true, cta: 'Ler documento' },
  { id: 'p3', title: 'Curso: Prospecção de estabelecimentos — módulo 2 liberado', excerpt: 'Aulas curtas sobre preparação de visita e apresentação da plataforma.', type: 'Boi Ensina', date: '05/12/2026', image: conquiste, read: true, cta: 'Ver curso' },
  { id: 'p4', title: 'Peças de Natal para redes sociais', excerpt: 'Material sazonal aprovado. Uso livre com o template oficial.', type: 'Campanha', date: '02/12/2026', image: natal, read: true, cta: 'Ver peças' },
];

export const docs = [
  { id: 'd1', title: 'Guia de abordagem a acougues parceiros', category: 'Comercial', version: 'v3', updated: '09/12/2026', format: 'PDF', size: '2,4 MB', scope: 'Nacional', mustRead: true, read: false },
  { id: 'd2', title: 'Manual de uso da marca no ponto de venda', category: 'Marca', version: 'v1', updated: '20/11/2026', format: 'PDF', size: '8,1 MB', scope: 'Nacional', mustRead: false, read: true },
  { id: 'd3', title: 'Checklist de credenciamento de estabelecimento', category: 'Operação', version: 'v2', updated: '14/11/2026', format: 'DOCX', size: '120 KB', scope: 'Nacional', mustRead: true, read: true },
  { id: 'd4', title: 'Comunicado regional — Interior de SP', category: 'Comunicados', version: 'v1', updated: '01/11/2026', format: 'PDF', size: '340 KB', scope: 'Regional', mustRead: false, read: false },
  { id: 'd5', title: 'Apresentação institucional da franquia', category: 'Comercial', version: 'v4', updated: '28/10/2026', format: 'PPTX', size: '15 MB', scope: 'Nacional', mustRead: false, read: true },
];

export type Campaign = { id: string; title: string; audience: 'B2C' | 'B2B' | 'Institucional'; formats: string; until: string; image: string; template?: boolean };
export const campaigns: Campaign[] = [
  { id: 'c1', title: 'Dezembro chegou', audience: 'B2C', formats: 'Feed 1080×1350 · Stories', until: '31/12/2026', image: dezembro, template: true },
  { id: 'c2', title: 'Feliz Natal', audience: 'B2C', formats: 'Feed 1080×1350', until: '26/12/2026', image: natal },
  { id: 'c3', title: 'Seu acougue tem balcão', audience: 'B2B', formats: 'Feed · Apresentação', until: 'Sem prazo', image: balcao, template: true },
  { id: 'c4', title: 'Conquiste novos clientes', audience: 'B2B', formats: 'Feed 1080×1350', until: 'Sem prazo', image: conquiste },
  { id: 'c5', title: 'Churrasco é obrigação', audience: 'B2C', formats: 'Feed · Stories', until: 'Sazonal', image: churrascoPraia, template: true },
  { id: 'c6', title: 'A parte difícil é escolher o corte', audience: 'B2C', formats: 'Feed 1080×1350', until: 'Sem prazo', image: corte },
  { id: 'c7', title: 'Seu próximo cliente está com o celular na mão', audience: 'B2B', formats: 'Feed 1080×1350', until: 'Sem prazo', image: celular },
  { id: 'c8', title: 'Apresentação institucional', audience: 'Institucional', formats: 'Slides 1920×1080', until: 'Uso interno', image: capa },
];

export const courses = [
  { id: 'k1', title: 'Boas-vindas à rede', lessons: 6, done: 6, required: true, image: sozinho, track: 'Onboarding' },
  { id: 'k2', title: 'Prospecção de estabelecimentos', lessons: 8, done: 3, required: true, image: conquiste, track: 'Comercial' },
  { id: 'k3', title: 'Modelo de negócio e papéis', lessons: 5, done: 0, required: true, image: ondeEntra, track: 'Onboarding' },
  { id: 'k4', title: 'Marketing regional com o Studio', lessons: 4, done: 0, required: false, image: churrasco, track: 'Marketing' },
  { id: 'k5', title: 'Relacionamento com parceiros', lessons: 7, done: 0, required: false, image: notificacao, track: 'Comercial' },
  { id: 'k6', title: 'Uso da marca', lessons: 3, done: 1, required: false, image: quebrar, track: 'Marca' },
];

export const places = [
  { id: 'm1', name: 'Açougue Exemplo Centro', cat: 'acougue' as const, district: 'Centro', dist: '1,2 km', rating: '4,6', x: 34, y: 38, status: 'Desconhecido' },
  { id: 'm2', name: 'Casa de Carnes Fictícia', cat: 'casa' as const, district: 'Cambuí', dist: '2,8 km', rating: '4,4', x: 52, y: 30, status: 'Desconhecido' },
  { id: 'm3', name: 'Boutique de Carnes Demo', cat: 'boutique' as const, district: 'Taquaral', dist: '4,1 km', rating: '4,8', x: 66, y: 52, status: 'Desconhecido' },
  { id: 'm4', name: 'Açougue Modelo Bairro', cat: 'acougue' as const, district: 'Barão Geraldo', dist: '6,5 km', rating: '—', x: 44, y: 66, status: 'Desconhecido' },
  { id: 'm5', name: 'Empório de Carnes Teste', cat: 'boutique' as const, district: 'Nova Campinas', dist: '3,3 km', rating: '4,2', x: 28, y: 58, status: 'Desconhecido' },
];

export const approvals = [
  { id: 'a1', title: 'Post “Churrasco de fim de ano” — criação livre', origin: 'Studio · Franquia Exemplo — Campinas', status: 'in_review', submitted: '10/12/2026 14:20', image: churrascoPraia, version: 'v2' },
  { id: 'a2', title: 'Feed: Dicas de abordagem para dezembro', origin: 'Boi Conecta · rascunho gerado por IA', status: 'draft', submitted: '10/12/2026 06:00', image: balcao, version: 'v1', ai: true },
  { id: 'a3', title: 'Campanha B2B “Conquiste clientes” — briefing', origin: 'Marketing · rascunho gerado por IA', status: 'changes_requested', submitted: '09/12/2026 06:00', image: conquiste, version: 'v1', ai: true },
  { id: 'a4', title: 'Story “Selecione as carnes” — criação livre', origin: 'Studio · Franquia Exemplo — Ribeirão Preto', status: 'approved', submitted: '08/12/2026 10:02', image: selecione, version: 'v3' },
];

export const statusLabel: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Rascunho', tone: '' },
  in_review: { label: 'Em revisão', tone: 'badge-info' },
  changes_requested: { label: 'Ajustes solicitados', tone: 'badge-warning' },
  approved: { label: 'Aprovado', tone: 'badge-success' },
  scheduled: { label: 'Agendado', tone: 'badge-brand' },
  published: { label: 'Publicado', tone: 'badge-success' },
  rejected: { label: 'Rejeitado', tone: 'badge-danger' },
  archived: { label: 'Arquivado', tone: '' },
};

export const notifications = [
  { id: 'n1', title: 'Leitura obrigatória: Guia de abordagem v3', time: 'há 2 h', unread: true, link: '/portal/documentos' },
  { id: 'n2', title: 'Sua criação “Churrasco de fim de ano” está em revisão', time: 'há 3 h', unread: true, link: '/portal/studio' },
  { id: 'n3', title: 'Chamado #1042 respondido pela equipe de Suporte', time: 'ontem', unread: true, link: '/portal/atendimento' },
  { id: 'n4', title: 'Nova campanha: Dezembro chegou', time: 'ontem', unread: false, link: '/portal/marketing' },
  { id: 'n5', title: 'Etapa de onboarding concluída: Documentação inicial', time: '05/12', unread: false, link: '/portal/jornada' },
];

export const tickets = [
  { id: '#1042', subject: 'Dúvida sobre credenciamento de estabelecimento', dept: 'Suporte à rede', status: 'Aguardando franqueado', sla: 'No prazo', updated: 'ontem' },
  { id: '#1031', subject: 'Acesso de colaborador ao portal', dept: 'Tecnologia', status: 'Em atendimento', sla: 'Vence em 4 h', updated: '08/12' },
  { id: '#1019', subject: 'Material de marca em alta resolução', dept: 'Marketing', status: 'Resolvido', sla: '—', updated: '01/12' },
];

export const onboarding = [
  { phase: 'Boas-vindas', steps: [{ t: 'Aceitar convite e criar senha', done: true }, { t: 'Assistir “Boas-vindas à rede”', done: true }] },
  { phase: 'Documentação inicial', steps: [{ t: 'Confirmar leitura do Manual de marca', done: true }, { t: 'Enviar comprovante de dados cadastrais', done: true, evidence: true }] },
  { phase: 'Preparação comercial', steps: [{ t: 'Concluir “Prospecção de estabelecimentos”', done: false }, { t: 'Confirmar leitura do Guia de abordagem v3', done: false }, { t: 'Criar primeira lista de visitas no Mapa', done: false, optional: true }] },
  { phase: 'Ativação', steps: [{ t: 'Primeira reunião com o gestor da rede', done: false, evidence: true }] },
];

export const suggestions = [
  { id: 's1', title: 'Template de story para inauguração de parceiro', category: 'Marketing', status: 'Em análise', date: '03/12/2026' },
  { id: 's2', title: 'Filtro por bairro na lista de visitas', category: 'Portal', status: 'Planejada', date: '18/11/2026' },
];
