import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import AuthLayout from './AuthLayout';

export default function SemAcesso() {
  const auth = useAuth();
  const nav = useNavigate();
  const pending = auth.memberships.some((m) => m.status === 'pending');
  const suspended = auth.memberships.some((m) => m.status === 'suspended');
  return (
    <AuthLayout title="Acesso indisponível" subtitle={
      suspended ? 'Seu acesso está suspenso. Fale com a franqueadora ou com o titular da sua franquia.'
      : pending ? 'Seu convite ainda não foi ativado. Abra o link do e-mail de convite ou peça um novo convite.'
      : 'Não há vínculo ativo com nenhuma franquia ou com a franqueadora para esta conta.'}>
      <div className="stack" style={{ marginTop: 24 }}>
        <p className="small muted">Conta: {auth.session?.user.email}</p>
        <button className="lg-submit" onClick={() => { void auth.signOut().then(() => nav('/login')); }}>Sair</button>
      </div>
    </AuthLayout>
  );
}
