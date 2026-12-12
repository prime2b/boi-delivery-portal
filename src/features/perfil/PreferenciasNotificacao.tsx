import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { Alert } from '../../components/ui';

const OPCIONAIS = [
  { key: 'conecta', label: 'Comunicados do Boi Conecta', hint: 'Comunicados de leitura obrigatória chegam sempre.' },
  { key: 'documentos', label: 'Documentos novos ou atualizados', hint: 'Documentos de leitura obrigatória chegam sempre.' },
  { key: 'marketing', label: 'Campanhas e templates do Studio' },
  { key: 'ensina', label: 'Cursos novos e certificados' },
] as const;
type Cat = (typeof OPCIONAIS)[number]['key'];

/** FR-12: preferências da caixa de entrada. Só as categorias informativas podem ser desligadas. */
export default function PreferenciasNotificacao({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const [local, setLocal] = useState<Partial<Record<Cat, boolean>>>({});
  const prefs = useQuery({
    queryKey: ['notification-prefs', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('category,inbox_enabled').eq('user_id', uid);
      if (error) throw error;
      return Object.fromEntries(data.map((p) => [p.category, p.inbox_enabled])) as Partial<Record<Cat, boolean>>;
    },
  });
  const save = useMutation({
    mutationFn: async ({ category, on }: { category: Cat; on: boolean }) => {
      const { error } = await supabase.from('notification_preferences').upsert({ user_id: uid, category, inbox_enabled: on });
      if (error) throw error;
    },
    onError: (_e, { category, on }) => setLocal((l) => ({ ...l, [category]: !on })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['notification-prefs', uid] }),
  });

  return (
    <section className="card card-pad stack-sm" aria-labelledby="pref-notif">
      <h2 id="pref-notif" style={{ fontSize: 'var(--text-md)' }}><Bell size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Notificações</h2>
      <p className="small muted">Escolha o que chega na sua caixa de entrada. Leituras obrigatórias, respostas de chamados e sugestões, onboarding e aprovações do Studio são sempre enviadas.</p>
      {prefs.isError && <Alert tone="danger">{friendlyError(prefs.error)}</Alert>}
      {save.isError && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
      {prefs.isPending ? <p className="small muted">Carregando preferências…</p> : !prefs.isError && (
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">Categorias informativas</legend>
        {OPCIONAIS.map((o) => (
          <div key={o.key}>
            <label className="toggle">
              <input type="checkbox" checked={local[o.key] ?? prefs.data?.[o.key] ?? true} aria-describedby={'hint' in o ? `pn-${o.key}` : undefined}
                onChange={(e) => { const on = e.target.checked; setLocal((l) => ({ ...l, [o.key]: on })); save.mutate({ category: o.key, on }); }} />
              {o.label}
            </label>
            {'hint' in o && <span id={`pn-${o.key}`} className="hint" style={{ display: 'block' }}>{o.hint}</span>}
          </div>
        ))}
      </fieldset>
      )}
      <p className="sr-only" aria-live="polite">{save.isSuccess ? 'Preferência salva.' : ''}</p>
      <p className="xs muted">Canal disponível: caixa de entrada do portal. E-mail ainda não está configurado.</p>
    </section>
  );
}
