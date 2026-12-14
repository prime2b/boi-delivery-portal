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

  // Formato do contrato real (Quadro Resumo + log do Clicksign), com dados fictícios.
  const QUADRO = `QUADRO RESUMO ITEM 1 - QUALIFICAÇÃO DA FRANQUEADORA: BOI FRANCHISING LTDA – ME, com sede R INDEPENDENCIA, n. 3582, na cidade de São José do Rio Preto/SP, inscrita no CNPJ sob nº 67.590.817/0001-38.
  ITEM 2 - QUALIFICAÇÃO DO FRANQUEADO: Fulano de Tal Souza, brasileiro, solteiro, portador do RG n. 12345678 SSP/SP e CPF n. 529.982.247-25, com endereço na Rua: Tal, 10, Centro, CEP 15800-003, na cidade de Catanduva - SP, doravante "FRANQUEADO".
  ITEM 3 - QUALIFICAÇÃO DO TERRITÓRIO: Cidade: Catanduva - SP Unidade: Boi Delivery - Catanduva Área de atuação: Catanduva - SP
  ITEM 4 – VALOR DA TAXA INICIAL DE FRANQUIA: Valor da Taxa de Franquia: R$ 6.500,00. ITEM 6 – ROYALTIES: 6% sobre o faturamento. VERBA DE MARKETING: R$500,00
  Assinaturas Assinou como franqueado(a) em 09 nov 2026 às 16:43:21 Assinou como franqueador(a) em 13 dez 2026 às 19:19:47
  Eventos 05 nov 2026 Operador com email operador@exemplo.com adicionou à Lista de Assinatura: signatario@exemplo.com CPF informado: 111.111.111-11. Log gerado em 13 de dezembro de 2026.`;
  it('contrato real: preenche unidade, cidade, titular, CPF do franqueado e data; nada de financeiro, RG ou dados do log', () => {
    const q = parseContract(QUADRO);
    expect(q).toEqual({ name: 'Boi Delivery | Catanduva', city: 'Catanduva', state: 'SP', titular_name: 'Fulano de Tal Souza', cpf: '529.982.247-25', legal_name: 'Fulano de Tal Souza', contract_signed_on: '2026-12-13' });
    const dump = JSON.stringify(q);
    expect(dump).not.toMatch(/6\.500|royalt|12345678|111\.111|exemplo\.com|15800|Rua/i);
  });
});
