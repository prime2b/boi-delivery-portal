// Configurações (PRD §6 e §9): estado real das integrações, dos agendamentos e da segurança, pela Edge Function
// platform-health (permissão settings.manage conferida no banco). Nenhum valor de segredo chega ao navegador.
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw } from 'lucide-react';
import { functionsUrl, supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { Alert, PageHead, QueryState, StateBox } from '../../components/ui';

type Probe = { ok: boolean; status: number; latency_ms: number; error?: string };
type Provider = { configured: boolean; test_provider?: boolean; probe?: Probe };
type Mod = { enabled: boolean; model?: string; monthly_budget_usd?: number; daily_budget_usd?: number | null; prices_set?: boolean };
type Health = {
  providers: { openai: Provider; gemini: Provider; google_maps: Provider; editorial_worker: Provider };
  platform: {
    modules: { boi_ia: Mod; studio: Mod; mapa: Mod; automacao: Record<string, Mod>; brand_kit_published: boolean };
    jobs: { name: string; schedule: string; active: boolean; last_status: string | null; last_run: string | null; failures_24h: number }[];
    vault: string[];
    security: { staff_without_mfa: number; malware_scan: string };
    checked_at: string;
  };
};

async function health(action: 'status' | 'check'): Promise<Health> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/platform-health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, 'x-correlation-id': crypto.randomUUID() },
    body: JSON.stringify({ action }),
  });
  const body = (await res.json().catch(() => ({}))) as Health & { error?: string };
  if (!res.ok) throw new Error(body.error ?? 'Não foi possível consultar o estado da plataforma.');
  return body;
}

type Tone = 'ok' | 'warn' | 'bad' | 'off';
function Status({ tone, children }: { tone: Tone; children: string }) {
  const cls = tone === 'ok' ? 'badge-success' : tone === 'warn' ? 'badge-warning' : tone === 'bad' ? 'badge-danger' : '';
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'bad' ? XCircle : AlertTriangle;
  return <span className={`badge ${cls}`}>{tone !== 'off' && <Icon size={12} aria-hidden="true" />}{children}</span>;
}

function providerRow(name: string, p: Provider, mod: Mod | null, to: string | null, note: string) {
  let tone: Tone = 'ok', label = 'Configurado';
  if (!p.configured) { tone = 'warn'; label = 'Chave não cadastrada'; }
  else if (p.probe && !p.probe.ok) { tone = 'bad'; label = `Sem resposta (${p.probe.error ?? p.probe.status})`; }
  else if (p.probe?.ok) label = `Respondeu em ${p.probe.latency_ms} ms`;
  if (p.configured && p.test_provider) { tone = 'bad'; label = `Aponta para provedor de TESTE${p.probe ? ` · ${label.toLowerCase()}` : ''}`; }
  return (
    <tr key={name}>
      <td>{to ? <Link to={to}>{name}</Link> : name}<div className="xs muted">{note}</div></td>
      <td><Status tone={tone}>{label}</Status></td>
      <td>{mod ? <Status tone={mod.enabled ? 'ok' : 'off'}>{mod.enabled ? 'Ligado' : 'Desligado'}</Status> : '—'}
        {mod?.model && <div className="xs muted">{mod.model}</div>}
        {mod && mod.prices_set === false && <div className="xs" style={{ color: 'var(--danger)' }}>Preços não informados</div>}</td>
    </tr>
  );
}

// Cron do pg_cron (UTC) em texto. Formas não previstas aparecem como estão.
export function scheduleLabel(cron: string) {
  if (cron === '* * * * *') return 'A cada minuto';
  const m = cron.match(/^(\d{1,2}) (\d{1,2}) \* \* \*$/);
  if (!m) return cron;
  const d = new Date(Date.UTC(2026, 0, 1, Number(m[2]), Number(m[1])));
  return `Diariamente às ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(d)} (Brasília)`;
}

export default function AdminConfiguracoes() {
  const auth = useAuth();
  const allowed = auth.can('settings.manage');
  const q = useQuery({ queryKey: ['platform-health'], enabled: allowed, queryFn: () => health('status') });
  const check = useMutation({ mutationFn: () => health('check') });
  const h = check.data ?? q.data;

  if (!allowed) return <><PageHead title="Configurações" /><div className="card"><StateBox kind="forbidden" title="Sem permissão" text="Configurações da plataforma exigem a permissão de administração." /></div></>;
  const m = h?.platform.modules;
  const worker = h ? h.providers.editorial_worker.configured && h.platform.vault.includes('editorial_worker_secret') && h.platform.vault.includes('editorial_worker_url') : false;
  return (
    <>
      <PageHead title="Configurações" desc="Estado real das integrações, agendamentos e segurança. Chaves nunca aparecem aqui."
        actions={<button className="btn btn-secondary" disabled={check.isPending || !h} onClick={() => check.mutate()}><RefreshCw size={16} aria-hidden="true" />{check.isPending ? 'Testando…' : 'Testar conexões'}</button>} />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        {check.error && <Alert tone="danger">{(check.error as Error).message}</Alert>}
        {check.data && <Alert tone="info">Teste feito em {fmtDateTime(check.data.platform.checked_at)}: OpenAI e Gemini receberam uma chamada gratuita de listagem de modelos. O mapa não tem chamada gratuita e mostra só se a chave existe.</Alert>}
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={false} emptyTitle="" emptyText="">
          {h && m && <>
            <section className="card" aria-labelledby="cf-int">
              <div className="card-head"><h2 id="cf-int" style={{ fontSize: 'var(--text-md)' }}>Integrações</h2></div>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Integrações">
                <table>
                  <thead><tr><th scope="col">Serviço</th><th scope="col">Conexão</th><th scope="col">Módulo</th></tr></thead>
                  <tbody>
                    <tr><td>Autenticação, banco e arquivos (Supabase)<div className="xs muted">Inclui vídeos das aulas (Storage privado, ADR-0007)</div></td><td><Status tone="ok">Conectado</Status></td><td>—</td></tr>
                    {providerRow('Boi IA — texto (OpenAI)', h.providers.openai, m.boi_ia, '/admin/ia', `Orçamento mensal: US$ ${m.boi_ia.monthly_budget_usd}`)}
                    {providerRow('Marketing Studio — imagem (Gemini, Nano Banana 3)', h.providers.gemini, m.studio, '/admin/studio/ia', `Orçamento mensal: US$ ${m.studio.monthly_budget_usd}`)}
                    {providerRow('Mapa de oportunidades (Google Places)', h.providers.google_maps, m.mapa, '/admin/mapa',
                      `Orçamento: US$ ${m.mapa.monthly_budget_usd}/mês${m.mapa.daily_budget_usd != null ? `, US$ ${m.mapa.daily_budget_usd}/dia` : ''}`)}
                    <tr><td><Link to="/admin/conecta">Automação editorial</Link><div className="xs muted">Segredo do worker na função e no Vault; usa a chave da OpenAI</div></td>
                      <td><Status tone={worker ? 'ok' : 'warn'}>{worker ? 'Configurado' : 'Segredo do worker incompleto'}</Status></td>
                      <td>{Object.entries(m.automacao).map(([k, v]) => <div key={k}><Status tone={v.enabled ? 'ok' : 'off'}>{`${k === 'feed_post' ? 'Conecta' : 'Marketing'}: ${v.enabled ? 'ligado' : 'desligado'}`}</Status></div>)}</td></tr>
                    <tr><td><Link to="/admin/studio/brand-kit">Brand Kit</Link></td><td><Status tone={m.brand_kit_published ? 'ok' : 'warn'}>{m.brand_kit_published ? 'Versão publicada' : 'Nenhuma versão publicada'}</Status></td><td>—</td></tr>
                    <tr><td>E-mail de autenticação<div className="xs muted">Convites e recuperação de senha, configurados no painel do Supabase (SMTP)</div></td><td><Status tone="off">Fora do portal</Status></td><td>—</td></tr>
                    <tr><td>E-mail transacional de avisos<div className="xs muted">As notificações ficam na caixa de entrada do portal</div></td><td><Status tone="warn">Não configurado</Status></td><td>—</td></tr>
                    <tr><td>Antivírus de arquivos<div className="xs muted">Tipo e tamanho são validados; varredura exige serviço contratado (ADR-0006)</div></td><td><Status tone="warn">Não configurado</Status></td><td>—</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card" aria-labelledby="cf-jobs">
              <div className="card-head"><h2 id="cf-jobs" style={{ fontSize: 'var(--text-md)' }}>Agendamentos</h2></div>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Agendamentos">
                <table>
                  <thead><tr><th scope="col">Tarefa</th><th scope="col">Frequência</th><th scope="col">Última execução</th><th scope="col">Falhas em 24 h</th></tr></thead>
                  <tbody>
                    {h.platform.jobs.map((j) => (
                      <tr key={j.name}>
                        <td>{({ 'boi-conecta-publicar-agendados': 'Publicar agendados do Boi Conecta', 'boi-ia-retencao': 'Retenção das conversas do Boi IA', 'editorial-tick': 'Agendador da automação editorial' } as Record<string, string>)[j.name] ?? j.name}</td>
                        <td className="small">{scheduleLabel(j.schedule)}</td>
                        <td>{j.last_status ? <Status tone={j.last_status === 'succeeded' ? 'ok' : 'bad'}>{j.last_status === 'succeeded' ? 'Concluída' : 'Falhou'}</Status> : <Status tone="off">Ainda não rodou</Status>}
                          <div className="xs muted">{fmtDateTime(j.last_run)}</div></td>
                        <td>{j.failures_24h ? <Status tone="bad">{String(j.failures_24h)}</Status> : 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card card-pad stack-sm" aria-labelledby="cf-seg">
              <h2 id="cf-seg" style={{ fontSize: 'var(--text-md)' }}>Segurança</h2>
              <ul className="stack-sm small" style={{ margin: 0, paddingLeft: 18 }}>
                <li>Cadastro público desligado: o acesso é só por convite.</li>
                <li>Equipe da franqueadora usa verificação em duas etapas para entrar no painel.{' '}
                  {h.platform.security.staff_without_mfa > 0
                    ? <strong>{h.platform.security.staff_without_mfa} pessoa(s) da equipe ainda não cadastraram o autenticador (serão obrigadas no próximo acesso).</strong>
                    : 'Todos da equipe já cadastraram o autenticador.'}</li>
                <li>Senha com no mínimo 10 caracteres, com maiúscula, minúscula e número.</li>
                <li>Arquivos em armazenamento privado, com links temporários. Toda alteração administrativa fica na <Link to="/admin/auditoria">auditoria</Link>.</li>
              </ul>
              <p className="xs muted">Estado consultado em {fmtDateTime(h.platform.checked_at)}.</p>
            </section>
          </>}
        </QueryState>
      </div>
    </>
  );
}
