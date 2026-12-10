import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import { Placeholder } from './components/ui';
import Login from './pages/Login';
import Home from './pages/Home';
import Documentos from './pages/Documentos';
import Marketing from './pages/Marketing';
import Studio from './pages/Studio';
import Ensina from './pages/Ensina';
import BoiIA from './pages/BoiIA';
import Mapa from './pages/Mapa';
import DesignSystem from './pages/DesignSystem';
import { Atendimento, Jornada, Notificacoes, Sugestoes } from './pages/Secondary';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminConecta from './pages/admin/AdminConecta';
import AdminAprovacoes from './pages/admin/AdminAprovacoes';
import BrandKit from './pages/admin/BrandKit';

// Rotas conforme PRD §4. HashRouter permite abrir o protótipo como arquivo único, sem servidor.
const adminPlaceholders: [string, string, string, string[]][] = [
  ['franquias', 'Franquias', 'PRD §6 · P1', ['Cadastro, status e equipes por franquia', 'Revogação de vínculos com efeito imediato', 'Auditoria de ações administrativas']],
  ['territorios', 'Territórios', 'FR-02 · P1/P6', ['Cidades e áreas atribuídas', 'Regra configurável para territórios sobrepostos']],
  ['usuarios', 'Usuários e convites', 'PRD §3 · P1', ['Convites com expiração', 'Papéis e permissões separadas (editar, aprovar, publicar…)', 'MFA para administradores']],
  ['home', 'Home e banners', 'FR-01 · P1', ['Banners segmentados com início/fim', 'Ordem, destaque e audiência', 'Mudança reflete na home dos elegíveis']],
  ['documentos', 'Documentos (admin)', 'FR-03 · P2', ['Versionamento imutável e vigência', 'Segmentação nacional/regional/privada', 'Acompanhamento de leituras por versão']],
  ['marketing', 'Marketing (admin)', 'FR-04 · P2/P8', ['Campanhas, peças, vigência e audiência', 'Calendário editorial interno', 'Automação: somente rascunhos com aprovação humana']],
  ['ensina', 'Boi Ensina (admin)', 'FR-06 · P3', ['Cursos, módulos, aulas e pré-requisitos', 'Avaliações versionadas e certificados', 'Relatórios individuais e agregados']],
  ['onboarding', 'Onboarding (admin)', 'FR-10 · P3', ['Templates de jornada versionados', 'Atribuição e validação de evidências']],
  ['atendimento', 'Atendimento (admin)', 'FR-07 · P2', ['Filas, responsáveis e SLAs', 'Notas internas invisíveis ao solicitante', 'Satisfação após resolução']],
  ['sugestoes', 'Sugestões (admin)', 'FR-11 · P7', ['Triagem, responsáveis e status com justificativa', 'Sem votação pública ou ranking']],
  ['notificacoes', 'Notificações (admin)', 'FR-12 · P1/P2', ['Canais (inbox, e-mail, push opcional)', 'Histórico de entrega e deduplicação']],
  ['ia', 'Boi IA (admin)', 'FR-09 · P4', ['Base de conhecimento e ingestão', 'Modelo, instruções, limites e custos', 'Testes de perguntas com referência']],
  ['relatorios', 'Relatórios', 'PRD §6', ['Indicadores reais de uso com denominadores definidos', 'Sem pedidos, receitas ou royalties']],
  ['configuracoes', 'Configurações', 'PRD §6', ['Marca, integrações, segurança e feature flags']],
  ['auditoria', 'Auditoria', 'PRD §9', ['Trilha de ações sensíveis, sem segredos ou conteúdo desnecessário']],
];

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar-senha" element={<Navigate to="/login" replace />} />
        <Route element={<Shell area="portal" />}>
          <Route path="/portal" element={<Home />} />
          <Route path="/portal/jornada" element={<Jornada />} />
          <Route path="/portal/oportunidades" element={<Mapa />} />
          <Route path="/portal/documentos" element={<Documentos />} />
          <Route path="/portal/marketing" element={<Marketing />} />
          <Route path="/portal/studio" element={<Studio />} />
          <Route path="/portal/ensina" element={<Ensina />} />
          <Route path="/portal/ia" element={<BoiIA />} />
          <Route path="/portal/atendimento" element={<Atendimento />} />
          <Route path="/portal/sugestoes" element={<Sugestoes />} />
          <Route path="/portal/notificacoes" element={<Notificacoes />} />
          <Route path="/portal/perfil" element={<Placeholder title="Perfil e equipe" fr="PRD §3 · P1" items={['Dados do usuário e preferências de notificação', 'Titular convida e administra equipe local, se autorizado', 'Colaborador não pode elevar privilégios']} />} />
          <Route path="/design-system" element={<DesignSystem />} />
        </Route>
        <Route element={<Shell area="admin" />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/conecta" element={<AdminConecta />} />
          <Route path="/admin/studio/aprovacoes" element={<AdminAprovacoes />} />
          <Route path="/admin/brand-kit" element={<BrandKit />} />
          {adminPlaceholders.map(([p, t, fr, items]) => <Route key={p} path={`/admin/${p}`} element={<Placeholder title={t} fr={fr} items={items} />} />)}
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </HashRouter>
  );
}
