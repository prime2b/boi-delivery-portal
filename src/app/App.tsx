import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import Login from '../features/auth/Login';
import RecuperarSenha from '../features/auth/RecuperarSenha';
import DefinirSenha from '../features/auth/DefinirSenha';
import Mfa from '../features/auth/Mfa';
import SemAcesso from '../features/auth/SemAcesso';
import Home from '../features/home/Home';
import Notificacoes from '../features/notificacoes/Notificacoes';
import Perfil from '../features/perfil/Perfil';
import Equipe from '../features/members/Equipe';
const Usuarios = lazy(() => import('../features/members/Usuarios'));
const AdminDashboard = lazy(() => import('../features/admin/AdminDashboard'));
const Franquias = lazy(() => import('../features/admin/Franquias'));
const Territorios = lazy(() => import('../features/admin/Territorios'));
const Banners = lazy(() => import('../features/admin/Banners'));
const Auditoria = lazy(() => import('../features/admin/Auditoria'));
import EmBreve from '../features/admin/EmBreve';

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

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar-senha" element={<RecuperarSenha />} />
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
              <Route path="/portal/em-breve/:modulo" element={<SoonRoute area="portal" />} />
            </Route>
            <Route element={<RequireNetwork />}>
              <Route element={<Suspense fallback={<Splash />}><Shell area="admin" /></Suspense>}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/franquias" element={<Franquias />} />
                <Route path="/admin/territorios" element={<Territorios />} />
                <Route path="/admin/usuarios" element={<Usuarios />} />
                <Route path="/admin/home" element={<Banners />} />
                <Route path="/admin/auditoria" element={<Auditoria />} />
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
