import { describe, expect, it } from 'vitest';
import { friendlyError } from '../../src/lib/errors';
import { fmtDate, fromLocalInput, initials, todaySP, toLocalInput } from '../../src/lib/format';
import { passwordRule } from '../../src/features/auth/fields';

describe('friendlyError', () => {
  it('traduz credenciais inválidas sem revelar detalhes', () => {
    expect(friendlyError({ message: 'Invalid login credentials' })).toBe('E-mail ou senha incorretos.');
    expect(friendlyError({ message: 'Challenge and verify IP addresses mismatch.' })).toBe('Sua conexão mudou durante a verificação. Digite o código atual e tente de novo.');
  });
  it('mapeia permissão negada do Postgres', () => {
    expect(friendlyError({ code: '42501', message: 'new row violates row-level security policy' })).toBe('Você não tem permissão para esta ação.');
  });
  it('não devolve mensagens técnicas longas', () => {
    expect(friendlyError({ message: 'x'.repeat(500) })).toBe('Algo deu errado. Tente novamente.');
  });
});

describe('datas no fuso America/Sao_Paulo', () => {
  it('data sem hora não recua um dia (coluna date)', () => {
    expect(fmtDate('2026-12-10')).toBe('10/12/2026');
    expect(fmtDate('2026-01-01')).toBe('01/01/2026');
  });
  it('timestamp é exibido no fuso de São Paulo', () => {
    expect(fmtDate('2026-12-11T01:30:00Z')).toBe('10/12/2026');
  });
  it('hoje em São Paulo vira o dia só à meia-noite local', () => {
    expect(todaySP(new Date('2026-12-11T02:59:00Z'))).toBe('2026-12-10');
    expect(todaySP(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-11');
  });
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

describe('P9 · rótulos', () => {
  it('iniciais ignoram símbolos', async () => {
    const { initials } = await import('../../src/lib/format');
    expect(initials('[TESTE P9] super')).toBe('TP');
    expect(initials('(Ana) — Souza')).toBe('AS');
    expect(initials('Ana Souza')).toBe('AS');
    expect(initials('  ')).toBe('?');
  });
  it('agendamento diário em horário de Brasília', async () => {
    const { scheduleLabel } = await import('../../src/features/admin/AdminConfiguracoes');
    expect(scheduleLabel('17 3 * * *')).toBe('Diariamente às 00:17 (Brasília)');
    expect(scheduleLabel('* * * * *')).toBe('A cada minuto');
    expect(scheduleLabel('*/5 * * * *')).toBe('*/5 * * * *');
  });
});

describe('friendlyError: mensagens do banco para o usuário', () => {
  it('mantém a mensagem escrita para o usuário em violação de unicidade', async () => {
    const { friendlyError } = await import('../../src/lib/errors');
    expect(friendlyError({ code: '23505', message: 'Já existe uma franquia cadastrada com este CNPJ.' })).toBe('Já existe uma franquia cadastrada com este CNPJ.');
  });
  it('esconde o texto técnico do Postgres', async () => {
    const { friendlyError } = await import('../../src/lib/errors');
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "franchises_cnpj_key"' })).toBe('Já existe um registro com esses dados.');
  });
});
