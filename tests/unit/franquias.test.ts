import { describe, expect, it } from 'vitest';
import { completeness, EMPTY, franchiseSchema, isValidCnpj, isValidCpf, maskCpf, maskCep, maskCnpj, maskPhone, monogram, onlyDigits, toPayload } from '../../src/features/admin/franquias/fields';

describe('CNPJ', () => {
  it('aceita CNPJ válido, com ou sem máscara', () => {
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
  });
  it('recusa dígito verificador errado, repetidos e tamanho errado', () => {
    expect(isValidCnpj('11222333000182')).toBe(false);
    expect(isValidCnpj('00000000000000')).toBe(false);
    expect(isValidCnpj('1122233300018')).toBe(false);
    expect(isValidCnpj('')).toBe(false);
  });
});

describe('máscaras', () => {
  it('CNPJ vai formatando enquanto digita', () => {
    expect(maskCnpj('1')).toBe('1');
    expect(maskCnpj('11222')).toBe('11.222');
    expect(maskCnpj('11222333')).toBe('11.222.333');
    expect(maskCnpj('112223330001')).toBe('11.222.333/0001');
    expect(maskCnpj('11222333000181999')).toBe('11.222.333/0001-81');
  });
  it('telefone com DDD, fixo e celular', () => {
    expect(maskPhone('17')).toBe('(17');
    expect(maskPhone('1799')).toBe('(17) 99');
    expect(maskPhone('1733221100')).toBe('(17) 3322-1100');
    expect(maskPhone('17992004529')).toBe('(17) 99200-4529');
  });
  it('CEP', () => {
    expect(maskCep('15800')).toBe('15800');
    expect(maskCep('15800000')).toBe('15800-000');
  });
  it('onlyDigits', () => expect(onlyDigits('(17) 99200-4529')).toBe('17992004529'));
});

describe('schema da franquia', () => {
  const ok = { ...EMPTY, name: 'Boi Delivery | Catanduva', city: 'Catanduva', state: 'SP' };
  it('aceita o mínimo: nome, cidade e UF', () => expect(franchiseSchema.safeParse(ok).success).toBe(true));
  it('nome curto, sem cidade ou UF inválida são recusados', () => {
    expect(franchiseSchema.safeParse({ ...ok, name: 'A' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, city: '' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, state: 'XX' }).success).toBe(false);
  });
  it('CNPJ, telefone, CEP e e-mail só valem se informados corretamente', () => {
    expect(franchiseSchema.safeParse({ ...ok, cnpj: '11.222.333/0001-82' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, cnpj: maskCnpj('11222333000181') }).success).toBe(true);
    expect(franchiseSchema.safeParse({ ...ok, contact_phone: '(17) 9999' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, postal_code: '1580' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, contact_email: 'sem-arroba' }).success).toBe(false);
  });
  it('convidar o titular exige e-mail válido; jornada exige modelo e franquia ativa', () => {
    expect(franchiseSchema.safeParse({ ...ok, invite_titular: true, titular_email: '' }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, invite_titular: true, titular_email: 'rodrigo@teste.local' }).success).toBe(true);
    expect(franchiseSchema.safeParse({ ...ok, assign_onboarding: true }).success).toBe(false);
    expect(franchiseSchema.safeParse({ ...ok, assign_onboarding: true, onboarding_version: 'abc', status: 'suspended' }).success).toBe(false);
  });
});

describe('payload e ficha', () => {
  it('payload leva só dígitos nos campos numéricos', () => {
    const p = toPayload({ ...EMPTY, name: ' X ', cnpj: '11.222.333/0001-81', contact_phone: '(17) 99200-4529', postal_code: '15800-000', city: 'Catanduva', state: 'SP' });
    expect(p).toMatchObject({ name: 'X', cnpj: '11222333000181', contact_phone: '17992004529', postal_code: '15800000' });
  });
  it('completude sobe conforme a ficha é preenchida e lista o que falta', () => {
    expect(completeness(EMPTY, 0).pct).toBe(0);
    const base = completeness({ ...EMPTY, name: 'Boi Delivery | Catanduva', city: 'Catanduva', state: 'SP' }, 0);
    expect(base.pct).toBeGreaterThan(0);
    expect(base.missing).toContain('CNPJ ou CPF');
    expect(completeness({ ...EMPTY, name: 'Boi Delivery | Catanduva', city: 'Catanduva', state: 'SP', cnpj: '11.222.333/0001-81' }, 1).pct).toBeGreaterThan(base.pct);
  });
  it('monograma ignora "Boi Delivery" e conectivos', () => {
    expect(monogram('Boi Delivery | Catanduva')).toBe('CA');
    expect(monogram('Boi Delivery São José do Rio Preto')).toBe('SJ');
    expect(monogram('Franquia Centro')).toBe('FC');
    expect(monogram('')).toBe('?');
  });
});

describe('CPF', () => {
  it('valida dígitos verificadores e máscara', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224726')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(maskCpf('52998224725')).toBe('529.982.247-25');
  });
});
