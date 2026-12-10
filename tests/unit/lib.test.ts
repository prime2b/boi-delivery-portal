import { describe, expect, it } from 'vitest';
import { friendlyError } from '../../src/lib/errors';
import { fromLocalInput, initials, toLocalInput } from '../../src/lib/format';
import { passwordRule } from '../../src/features/auth/fields';

describe('friendlyError', () => {
  it('traduz credenciais inválidas sem revelar detalhes', () => {
    expect(friendlyError({ message: 'Invalid login credentials' })).toBe('E-mail ou senha incorretos.');
  });
  it('mapeia permissão negada do Postgres', () => {
    expect(friendlyError({ code: '42501', message: 'new row violates row-level security policy' })).toBe('Você não tem permissão para esta ação.');
  });
  it('não devolve mensagens técnicas longas', () => {
    expect(friendlyError({ message: 'x'.repeat(500) })).toBe('Algo deu errado. Tente novamente.');
  });
});

describe('datas no fuso America/Sao_Paulo', () => {
  it('converte ida e volta do input datetime-local', () => {
    const iso = fromLocalInput('2026-12-11T09:00');
    expect(iso).toBe('2026-12-11T12:00:00.000Z');
    expect(toLocalInput(iso)).toBe('2026-12-11T09:00');
  });
  it('vazio vira null', () => { expect(fromLocalInput('')).toBeNull(); });
});

describe('regras de interface', () => {
  it('iniciais do nome', () => { expect(initials('Ana Maria Ribeiro')).toBe('AM'); expect(initials('', 'X')).toBe('X'); });
  it('senha forte: 10+ caracteres com maiúscula, minúscula e número', () => {
    expect(passwordRule.test('Abcdefghi1')).toBe(true);
    expect(passwordRule.test('abcdefghi1')).toBe(false);
    expect(passwordRule.test('Abc1')).toBe(false);
  });
});
