import { lazy, Suspense } from 'react';
import { useVersionGuard } from '../lib/useVersionGuard';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import Login from '../features/auth/Login';
import RecuperarSenha from '../features/auth/RecuperarSenha';
import DefinirSenha from '../features/auth/DefinirSenha';
import Mfa from '../features/auth/Mfa';
import SemAcesso from '../features/auth/SemAcesso';
import Privacidade from '../features/auth/Privacidade';
const Home = lazy(() => import('../features/home/Home'));
const Notificacoes = lazy(() => import('../features/notificacoes/Notificacoes'));
const Perfil = lazy(() => import('../features/perfil/Perfil'));
const Equipe = lazy(() => import('../features/members/Equipe'));
const EmBreve = lazy(() => import('../features/admin/EmBreve'));
const Documentos = lazy(() => import('../features/documentos/Documentos'));
const DocumentoDetalhe = lazy(() => import('../features/documentos/DocumentoDetalhe'));
const Marketing = lazy(() => import('../features/marketing/Marketing'));
const CampanhaDetalhe = lazy(() => import('../features/marketing/CampanhaDetalhe'));
const Ensina = lazy(() => import('../features/ensina/Ensina'));
const Curso = lazy(() => import('../features/ensina/Curso'));
const Aula = lazy(() => import('../features/ensina/Aula'));
const Avaliacao = lazy(() => import('../features/ensina/Avaliacao'));
const Certificado = lazy(() => import('../features/ensina/Certificado'));
const Jornada = lazy(() => import('../features/jornada/Jornada'));
const Oportunidades = lazy(() => import('../features/oportunidades/Oportunidades'));
const AdminMapa = lazy(() => import('../features/admin/AdminMapa'));
const ConectaDetalhe = lazy(() => import('../features/conecta/Conecta').then((m) => ({ default: m.ConectaDetalhe })));
const ConectaLista = lazy(() => import('../features/conecta/Conecta').then((m) => ({ default: m.ConectaLista })));
const AtendimentoLista = lazy(() => import('../features/atendimento/Atendimento').then((m) => ({ default: m.AtendimentoLista })));
const ChamadoDetalhe = lazy(() => import('../features/atendimento/Atendimento').then((m) => ({ default: m.ChamadoDetalhe })));
const SugestaoDetalhe = lazy(() => import('../features/sugestoes/Sugestoes').then((m) => ({ default: m.SugestaoDetalhe })));
const SugestoesLista = lazy(() => import('../features/sugestoes/Sugestoes').then((m) => ({ default: m.SugestoesLista })));
const Usuarios = lazy(() => import('../features/members/Usuarios'));
const AdminDashboard = lazy(() => import('../features/admin/AdminDashboard'));
const AdminRelatorios = lazy(() => import('../features/admin/AdminRelatorios'));
const AdminConfiguracoes = lazy(() => import('../features/admin/AdminConfiguracoes'));
const Franquias = lazy(() => import('../features/admin/Franquias'));
const FranquiaWizard = lazy(() => import('../features/admin/franquias/FranquiaWizard'));
const FranquiaFicha = lazy(() => import('../features/admin/franquias/FranquiaFicha'));
const Territorios = lazy(() => import('../features/admin/Territorios'));
const Banners = lazy(() => import('../features/admin/Banners'));
const Auditoria = lazy(() => import('../features/admin/Auditoria'));
const AdminNotificacoes = lazy(() => import('../features/admin/AdminNotificacoes'));
const AdminDocumentos = lazy(() => import('../features/admin/content/AdminDocumentos'));
const AdminDocumento = lazy(() => import('../features/admin/content/AdminDocumento'));
const AdminMarketing = lazy(() => import('../features/admin/content/AdminMarketing'));
const AdminCampanha = lazy(() => import('../features/admin/content/AdminCampanha'));
const AdminConecta = lazy(() => import('../features/admin/content/AdminConecta'));
const AdminPost = lazy(() => import('../features/admin/content/AdminPost'));
const AdminAtendimentoFila = lazy(() => import('../features/admin/content/AdminAtendimento').then((m) => ({ default: m.AdminAtendimentoFila })));
const AdminSugestoesFila = lazy(() => import('../features/admin/content/AdminSugestoes').then((m) => ({ default: m.AdminSugestoesFila })));
const AdminSugestao = lazy(() => import('../features/admin/content/AdminSugestoes').then((m) => ({ default: m.AdminSugestao })));
const AdminChamado = lazy(() => import('../features/admin/content/AdminAtendimento').then((m) => ({ default: m.AdminChamado })));
const AdminEnsina = lazy(() => import('../features/admin/learning/AdminEnsina'));
const AdminCurso = lazy(() => import('../features/admin/learning/AdminCurso'));
const AdminOnboarding = lazy(() => import('../features/admin/learning/AdminOnboarding'));
const AdminModelo = lazy(() => import('../features/admin/learning/AdminOnboarding').then((m) => ({ default: m.AdminModelo })));
const BoiIA = lazy(() => import('../features/ia/BoiIA'));
const AdminIA = lazy(() => import('../features/admin/ia/AdminIA'));
// Marketing Studio: telas preservadas no código, mas desligadas ("Em breve") até a liberação. Rotas abaixo mostram o aviso.
const BrandKit = lazy(() => import('../features/brandkit/BrandKit'));
const AdminBrandKit = lazy(() => import('../features/admin/brandkit/AdminBrandKit'));
const Galeria = lazy(() => import('../features/galeria/Galeria'));
const SolicitacoesLista = lazy(() => import('../features/galeria/Solicitacoes').then((m) => ({ default: m.SolicitacoesLista })));
const SolicitacaoNova = lazy(() => import('../features/galeria/Solicitacoes').then((m) => ({ default: m.SolicitacaoNova })));
const SolicitacaoDetalhe = lazy(() => import('../features/galeria/Solicitacoes').then((m) => ({ default: m.SolicitacaoDetalhe })));
const AdminGaleria = lazy(() => import('../features/admin/galeria/AdminGaleria'));
const AdminGaleriaItem = lazy(() => import('../features/admin/galeria/AdminGaleriaItem'));
const AdminSolicitacoes = lazy(() => import('../features/admin/galeria/AdminSolicitacoes').then((m) => ({ default: m.AdminSolicitacoes })));
const AdminSolicitacao = lazy(() => import('../features/admin/galeria/AdminSolicitacoes').then((m) => ({ default: m.AdminSolicitacao })));
const AdminJornada = lazy(() => import('../features/admin/learning/AdminOnboarding').then((m) => ({ default: m.AdminJornada })));

function Splash() {
  return <div className="full-center" aria-busy="true"><p className="muted">Carregando…</p></div>;
}

// Exige sessão; destino inicial conforme vínculos e MFA.
function RequireSession() {
  const auth = useAuth();
  const loc = useLocation();
  if (auth.loading) return <Splash />;
  if (!auth.session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <Outlet />;
}

function needsMfa(auth: ReturnType<typeof useAuth>) {
  return auth.isNetwork && auth.aal?.currentLevel !== 'aal2';
}

function HomeRedirect() {
  const auth = useAuth();
  if (auth.recovery) return <Navigate to="/redefinir-senha" replace />;
  if (auth.active.length === 0) return <Navigate to="/sem-acesso" replace />;
  if (needsMfa(auth)) return <Navigate to="/mfa" replace />;
  return <Navigate to={auth.isNetwork && !auth.hasFranchise ? '/admin' : '/portal'} replace />;
}

function RequireActive() {
  const auth = useAuth();
  if (auth.active.length === 0) return <Navigate to="/sem-acesso" replace />;
  if (needsMfa(auth)) return <Navigate to="/mfa" replace />;
  return <Outlet />;
}

function RequireNetwork() {
  const auth = useAuth();
  if (!auth.isNetwork) return <Navigate to="/portal" replace />;
  if (needsMfa(auth)) return <Navigate to="/mfa" replace />;
  return <Outlet />;
}

function SoonRoute({ area }: { area: 'portal' | 'admin' }) {
  const { modulo = '' } = useParams();
  return <EmBreve area={area} modulo={modulo} />;
}

function VersionGuard() { useVersionGuard(); return null; }

export default function App() {
  return (
    <BrowserRouter>
      <VersionGuard />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar-senha" element={<RecuperarSenha />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/convite" element={<DefinirSenha mode="convite" />} />
        <Route path="/redefinir-senha" element={<DefinirSenha mode="redefinir" />} />
        <Route element={<RequireSession />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/mfa" element={<Mfa />} />
          <Route path="/sem-acesso" element={<SemAcesso />} />
          <Route element={<RequireActive />}>
            <Route element={<Shell area="portal" />}>
              <Route path="/portal" element={<Home />} />
              <Route path="/portal/notificacoes" element={<Notificacoes />} />
              <Route path="/portal/perfil" element={<Perfil />} />
              <Route path="/portal/equipe" element={<Equipe />} />
              <Route path="/portal/documentos" element={<Documentos />} />
              <Route path="/portal/documentos/:id" element={<DocumentoDetalhe />} />
              <Route path="/portal/marketing" element={<Marketing />} />
              <Route path="/portal/marketing/:id" element={<CampanhaDetalhe />} />
              <Route path="/portal/conecta" element={<ConectaLista />} />
              <Route path="/portal/conecta/:id" element={<ConectaDetalhe />} />
              <Route path="/portal/atendimento" element={<AtendimentoLista />} />
              <Route path="/portal/atendimento/:id" element={<ChamadoDetalhe />} />
              <Route path="/portal/oportunidades" element={<Oportunidades />} />
              <Route path="/portal/sugestoes" element={<SugestoesLista />} />
              <Route path="/portal/sugestoes/:id" element={<SugestaoDetalhe />} />
              <Route path="/portal/ensina" element={<Ensina />} />
              <Route path="/portal/ensina/:id" element={<Curso />} />
              <Route path="/portal/ensina/:id/aula/:lessonId" element={<Aula />} />
              <Route path="/portal/ensina/:id/avaliacao" element={<Avaliacao />} />
              <Route path="/portal/certificados/:code" element={<Certificado />} />
              <Route path="/portal/jornada" element={<Jornada />} />
              <Route path="/portal/ia" element={<Suspense fallback={<Splash />}><BoiIA /></Suspense>} />
              <Route path="/portal/brand-kit" element={<BrandKit />} />
              <Route path="/portal/galeria" element={<Galeria />} />
              <Route path="/portal/solicitacoes" element={<SolicitacoesLista />} />
              <Route path="/portal/solicitacoes/nova" element={<SolicitacaoNova />} />
              <Route path="/portal/solicitacoes/:id" element={<SolicitacaoDetalhe />} />
              <Route path="/portal/studio/*" element={<EmBreve area="portal" modulo="studio" />} />
              <Route path="/portal/em-breve/:modulo" element={<SoonRoute area="portal" />} />
            </Route>
            <Route element={<RequireNetwork />}>
              <Route element={<Suspense fallback={<Splash />}><Shell area="admin" /></Suspense>}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/franquias" element={<Franquias />} />
                <Route path="/admin/franquias/nova" element={<FranquiaWizard />} />
                <Route path="/admin/franquias/:id" element={<FranquiaFicha />} />
                <Route path="/admin/territorios" element={<Territorios />} />
                <Route path="/admin/mapa" element={<AdminMapa />} />
                <Route path="/admin/usuarios" element={<Usuarios />} />
                <Route path="/admin/home" element={<Banners />} />
                <Route path="/admin/auditoria" element={<Auditoria />} />
                <Route path="/admin/notificacoes" element={<AdminNotificacoes />} />
                <Route path="/admin/relatorios" element={<AdminRelatorios />} />
                <Route path="/admin/configuracoes" element={<AdminConfiguracoes />} />
                <Route path="/admin/documentos" element={<AdminDocumentos />} />
                <Route path="/admin/documentos/:id" element={<AdminDocumento />} />
                <Route path="/admin/marketing" element={<AdminMarketing />} />
                <Route path="/admin/marketing/:id" element={<AdminCampanha />} />
                <Route path="/admin/conecta" element={<AdminConecta />} />
                <Route path="/admin/conecta/:id" element={<AdminPost />} />
                <Route path="/admin/atendimento" element={<AdminAtendimentoFila />} />
                <Route path="/admin/atendimento/:id" element={<AdminChamado />} />
                <Route path="/admin/sugestoes" element={<AdminSugestoesFila />} />
                <Route path="/admin/sugestoes/:id" element={<AdminSugestao />} />
                <Route path="/admin/ensina" element={<AdminEnsina />} />
                <Route path="/admin/ensina/:id" element={<AdminCurso />} />
                <Route path="/admin/onboarding" element={<AdminOnboarding />} />
                <Route path="/admin/onboarding/modelos/:id" element={<AdminModelo />} />
                <Route path="/admin/onboarding/jornadas/:id" element={<AdminJornada />} />
                <Route path="/admin/ia" element={<AdminIA />} />
                <Route path="/admin/brand-kit" element={<AdminBrandKit />} />
                <Route path="/admin/galeria" element={<AdminGaleria />} />
                <Route path="/admin/galeria/:id" element={<AdminGaleriaItem />} />
                <Route path="/admin/solicitacoes" element={<AdminSolicitacoes />} />
                <Route path="/admin/solicitacoes/:id" element={<AdminSolicitacao />} />
                <Route path="/admin/studio/*" element={<EmBreve area="admin" modulo="studio" />} />
                <Route path="/admin/em-breve/:modulo" element={<SoonRoute area="admin" />} />
              </Route>
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
