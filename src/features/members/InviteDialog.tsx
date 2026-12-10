import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { friendlyError } from '../../lib/errors';
import { Alert, FieldError, Modal } from '../../components/ui';
import { inviteMember } from './api';

export type RoleOption = { key: string; name: string; scope: 'network' | 'franchise' };
export type FranchiseOption = { id: string; name: string };

const schema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  full_name: z.string().trim().max(120).optional(),
  role_key: z.string().min(1, 'Escolha o papel.'),
  franchise_id: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export default function InviteDialog({ roles, franchises, fixedFranchise, label = 'Convidar' }: {
  roles: RoleOption[]; franchises?: FranchiseOption[]; fixedFranchise?: FranchiseOption; label?: string;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const { register, handleSubmit, control, reset, setError, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { role_key: roles.length === 1 ? roles[0]!.key : '' },
  });
  const roleKey = useWatch({ control, name: 'role_key' });
  const role = roles.find((r) => r.key === roleKey);
  const m = useMutation({ mutationFn: inviteMember });

  async function onSubmit(v: Form) {
    const franchise_id = role?.scope === 'network' ? null : fixedFranchise?.id ?? v.franchise_id ?? null;
    if (role?.scope === 'franchise' && !franchise_id) { setError('franchise_id', { message: 'Escolha a franquia.' }); return; }
    try {
      const r = await m.mutateAsync({ email: v.email, role_key: v.role_key, franchise_id, full_name: v.full_name || undefined });
      setResult(r.email_sent ? `Convite enviado para ${v.email}.` : `${v.email} já tem conta: o novo acesso será ativado no próximo login.`);
      reset({ email: '', full_name: '', role_key: roles.length === 1 ? roles[0]!.key : '', franchise_id: '' });
      await qc.invalidateQueries({ queryKey: ['members'] });
    } catch { /* erro exibido abaixo */ }
  }

  return (
    <>
      <button className="btn btn-primary" onClick={() => { setOpen(true); setResult(null); m.reset(); }}><UserPlus size={16} aria-hidden="true" />{label}</button>
      <Modal open={open} onOpenChange={setOpen} title="Convidar pessoa" description="A pessoa recebe um e-mail para criar a senha. O acesso só vale após o aceite.">
        <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          {result && <Alert tone="success">{result}</Alert>}
          {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
          <div className="field"><label htmlFor="inv-email">E-mail</label><input id="inv-email" type="email" className="input" autoComplete="off" aria-invalid={!!errors.email} aria-describedby="inv-email-e" {...register('email')} /><FieldError id="inv-email-e" message={errors.email?.message} /></div>
          <div className="field"><label htmlFor="inv-nome">Nome (opcional)</label><input id="inv-nome" className="input" {...register('full_name')} /></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="inv-papel">Papel</label>
              <select id="inv-papel" className="select" aria-invalid={!!errors.role_key} aria-describedby="inv-papel-e" {...register('role_key')}>
                {roles.length > 1 && <option value="">Selecione…</option>}
                {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
              </select><FieldError id="inv-papel-e" message={errors.role_key?.message} />
            </div>
            {fixedFranchise ? (
              <div className="field"><label htmlFor="inv-fr">Franquia</label><input id="inv-fr" className="input" value={fixedFranchise.name} readOnly /></div>
            ) : role?.scope === 'franchise' && (
              <div className="field"><label htmlFor="inv-fr">Franquia</label>
                <select id="inv-fr" className="select" aria-invalid={!!errors.franchise_id} aria-describedby="inv-fr-e" {...register('franchise_id')}>
                  <option value="">Selecione…</option>
                  {(franchises ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select><FieldError id="inv-fr-e" message={errors.franchise_id?.message} />
              </div>
            )}
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Fechar</button>
            <button type="submit" className="btn btn-primary" disabled={m.isPending}>{m.isPending ? 'Enviando…' : 'Enviar convite'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
