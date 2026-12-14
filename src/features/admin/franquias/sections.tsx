import { useState } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarDays, FileText, Hash, Mail, MapPinned, Phone, Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { Alert, FieldError } from '../../../components/ui';
import { LogoPicker } from './logo';
import { ContractPicker, type ReadState } from './contracts';
import { maskCep, maskCnpj, maskCpf, maskPhone, UFS, type FranchiseForm } from './fields';

type F = UseFormReturn<FranchiseForm>;

/** Identificação: nome, razão social, CNPJ, contato e contrato. Usada no cadastro e na edição da ficha. */
export function IdentitySection({ form, takenNames = [], contract, logo }: { form: F; takenNames?: string[]; logo?: { file: File | null; onFile: (f: File | null) => void }; contract?: { file: File | null; onFile: (f: File | null) => void; read?: ReadState; onReplace?: () => void } }) {
  const { register, setValue, control, formState: { errors } } = form;
  const name = (useWatch({ control, name: 'name' }) ?? '').trim().toLowerCase();
  const dup = name.length >= 2 && takenNames.includes(name);
  const mask = (field: 'cnpj' | 'cpf' | 'contact_phone', fn: (v: string) => string) => register(field, { onChange: (e) => setValue(field, fn(e.target.value), { shouldValidate: true, shouldDirty: true }) });
  return (
    <>
      <div className="fw-section">
        <h3>Quem é</h3>
        <div className="fw-grid">
          <div className="field span-2">
            <label htmlFor="f-nome">Nome da franquia <span className="req" aria-hidden="true">*</span></label>
            <div className="input-icon"><Building2 size={18} aria-hidden="true" />
              <input id="f-nome" className="input" autoComplete="off" placeholder="Ex.: Boi Delivery | Catanduva" aria-required="true" aria-invalid={!!errors.name || dup} aria-describedby="f-nome-h f-nome-e" {...register('name')} /></div>
            <span id="f-nome-h" className="hint">Como a franquia aparece para a rede e nos relatórios.</span>
            <FieldError id="f-nome-e" message={errors.name?.message ?? (dup ? 'Já existe uma franquia com este nome.' : undefined)} />
          </div>
          <div className="field">
            <label htmlFor="f-razao">Razão social</label>
            <div className="input-icon"><FileText size={18} aria-hidden="true" />
              <input id="f-razao" className="input" autoComplete="off" placeholder="Nome empresarial" aria-invalid={!!errors.legal_name} aria-describedby="f-razao-e" {...register('legal_name')} /></div>
            <FieldError id="f-razao-e" message={errors.legal_name?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-cnpj">CNPJ</label>
            <div className="input-icon"><Hash size={18} aria-hidden="true" />
              <input id="f-cnpj" className="input" inputMode="numeric" autoComplete="off" placeholder="00.000.000/0000-00" aria-invalid={!!errors.cnpj} aria-describedby="f-cnpj-e" {...mask('cnpj', maskCnpj)} /></div>
            <FieldError id="f-cnpj-e" message={errors.cnpj?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-cpf">CPF do franqueado</label>
            <div className="input-icon"><Hash size={18} aria-hidden="true" />
              <input id="f-cpf" className="input" inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" aria-invalid={!!errors.cpf} aria-describedby="f-cpf-h f-cpf-e" {...mask('cpf', maskCpf)} /></div>
            <span id="f-cpf-h" className="hint">Para franquia aberta em pessoa física (sem CNPJ). Guardado em área restrita: só quem gerencia a rede vê.</span>
            <FieldError id="f-cpf-e" message={errors.cpf?.message} />
          </div>
          {logo && <LogoPicker file={logo.file} onFile={logo.onFile} name={form.getValues('name')} />}
        </div>
      </div>
      <div className="fw-section">
        <h3>Contato e contrato</h3>
        <div className="fw-grid">
          <div className="field">
            <label htmlFor="f-email">E-mail de contato</label>
            <div className="input-icon"><Mail size={18} aria-hidden="true" />
              <input id="f-email" type="email" className="input" autoComplete="off" placeholder="contato@franquia.com.br" aria-invalid={!!errors.contact_email} aria-describedby="f-email-e" {...register('contact_email')} /></div>
            <FieldError id="f-email-e" message={errors.contact_email?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-tel">Telefone / WhatsApp</label>
            <div className="input-icon"><Phone size={18} aria-hidden="true" />
              <input id="f-tel" type="tel" className="input" inputMode="tel" autoComplete="off" placeholder="(00) 00000-0000" aria-invalid={!!errors.contact_phone} aria-describedby="f-tel-e" {...mask('contact_phone', maskPhone)} /></div>
            <FieldError id="f-tel-e" message={errors.contact_phone?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-contrato">Contrato assinado em</label>
            <div className="input-icon"><CalendarDays size={18} aria-hidden="true" /><input id="f-contrato" type="date" className="input" {...register('contract_signed_on')} /></div>
          </div>
          {contract && <ContractPicker file={contract.file} onFile={contract.onFile} read={contract.read} onReplace={contract.onReplace} />}
        </div>
      </div>
    </>
  );
}

/** Localização: cidade, UF, região (com criação na hora), CEP e endereço. */
export function LocationSection({ form }: { form: F }) {
  const qc = useQueryClient();
  const { register, setValue, formState: { errors } } = form;
  const [newRegion, setNewRegion] = useState<string | null>(null);
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => { const { data, error } = await supabase.from('regions').select('id,name').order('name'); if (error) throw error; return data; } });
  const add = useMutation({
    mutationFn: async (name: string) => { const { data, error } = await supabase.from('regions').insert({ name: name.trim() }).select('id').single(); if (error) throw error; return data.id; },
    onSuccess: async (id) => { await qc.invalidateQueries({ queryKey: ['regions'] }); setValue('region_id', id, { shouldDirty: true }); setNewRegion(null); },
  });
  const cep = register('postal_code', { onChange: (e) => setValue('postal_code', maskCep(e.target.value), { shouldValidate: true, shouldDirty: true }) });
  return (
    <>
      <div className="fw-section">
        <h3>Onde fica</h3>
        <div className="fw-grid">
          <div className="field">
            <label htmlFor="f-cidade">Cidade <span className="req" aria-hidden="true">*</span></label>
            <div className="input-icon"><MapPinned size={18} aria-hidden="true" />
              <input id="f-cidade" className="input" autoComplete="off" aria-required="true" aria-invalid={!!errors.city} aria-describedby="f-cidade-e" {...register('city')} /></div>
            <FieldError id="f-cidade-e" message={errors.city?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-uf">Estado <span className="req" aria-hidden="true">*</span></label>
            <select id="f-uf" className="select" aria-required="true" aria-invalid={!!errors.state} aria-describedby="f-uf-e" {...register('state')}>
              <option value="">Selecione</option>{UFS.map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}
            </select>
            <FieldError id="f-uf-e" message={errors.state?.message} />
          </div>
          <div className="field span-2">
            <label htmlFor="f-regiao">Região da rede</label>
            <select id="f-regiao" className="select" {...register('region_id')}><option value="">Sem região</option>{(regions.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          </div>
        </div>
        {newRegion === null
          ? <div><button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewRegion('')}><Plus size={14} aria-hidden="true" />Criar uma região nova</button></div>
          : (
            <div className="stack-sm">
              {add.error && <Alert tone="danger">{friendlyError(add.error)}</Alert>}
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <label htmlFor="nova-regiao-f" className="sr-only">Nome da nova região</label>
                <input id="nova-regiao-f" className="input grow" placeholder="Nome da região" value={newRegion} onChange={(e) => setNewRegion(e.target.value)} />
                <button type="button" className="btn btn-secondary" disabled={add.isPending || newRegion.trim().length < 2} onClick={() => add.mutate(newRegion)}>Criar</button>
                <button type="button" className="btn btn-ghost" onClick={() => setNewRegion(null)}>Cancelar</button>
              </div>
            </div>
          )}
      </div>
      <div className="fw-section">
        <h3>Endereço</h3>
        <div className="fw-grid">
          <div className="field">
            <label htmlFor="f-cep">CEP</label>
            <input id="f-cep" className="input" inputMode="numeric" autoComplete="off" placeholder="00000-000" aria-invalid={!!errors.postal_code} aria-describedby="f-cep-e" {...cep} />
            <FieldError id="f-cep-e" message={errors.postal_code?.message} />
          </div>
          <div className="field">
            <label htmlFor="f-end">Endereço</label>
            <input id="f-end" className="input" autoComplete="off" placeholder="Rua, número, complemento, bairro" aria-invalid={!!errors.address} aria-describedby="f-end-e" {...register('address')} />
            <FieldError id="f-end-e" message={errors.address?.message} />
          </div>
        </div>
      </div>
    </>
  );
}
