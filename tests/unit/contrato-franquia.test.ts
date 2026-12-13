import { describe, expect, it } from 'vitest';
import { parseContract } from '../../src/features/admin/franquias/contractParse';

// Contrato fictício para teste (dados inventados; CNPJ válido gerado só para o teste).
const SAMPLE = `CONTRATO DE FRANQUIA EMPRESARIAL
FRANQUEADORA: BOI DELIVERY FRANCHISING LTDA, pessoa jurídica inscrita no CNPJ sob nº 67.590.817/0001-38, com sede na Rua Independência, 3582, Sala 04, Vila Santo Antonio, São José do Rio Preto/SP, CEP 15014-400.
FRANQUEADA: CATANDUVA CARNES E TECNOLOGIA LTDA, pessoa jurídica inscrita no CNPJ sob nº 11.222.333/0001-81, com sede na Rua Seis, 123, Centro, na cidade de Catanduva, Estado de SP, CEP 15800-000, e-mail financeiro@catanduvacarnes.com.br, telefone (17) 99200-4529, neste ato representada por Rodrigo Teste Bertucci, brasileiro, portador do CPF 000.000.000-00.
São José do Rio Preto, 10 de dezembro de 2026.`;

describe('leitura do contrato da franquia', () => {
  const r = parseContract(SAMPLE);
  it('ignora a franqueadora e pega os dados da franqueada', () => {
    expect(r.cnpj).toBe('11.222.333/0001-81');
    expect(r.legal_name).toBe('Catanduva Carnes e Tecnologia LTDA');
    expect(r.postal_code).toBe('15800-000');
    expect(r.contact_email).toBe('financeiro@catanduvacarnes.com.br');
    expect(r.contact_phone).toBe('(17) 99200-4529');
  });
  it('acha cidade, UF, data e nome sugerido', () => {
    expect(r.city).toBe('Catanduva'); expect(r.state).toBe('SP');
    expect(r.contract_signed_on).toBe('2026-12-10');
    expect(r.name).toBe('Boi Delivery | Catanduva');
    expect(r.titular_name).toBe('Rodrigo Teste Bertucci');
  });
  it('texto sem dados da franqueada não inventa nada', () => {
    expect(parseContract('Texto qualquer sem dados. CNPJ 67.590.817/0001-38.')).toEqual({});
  });
});
