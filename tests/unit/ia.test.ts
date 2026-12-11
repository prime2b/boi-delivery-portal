// Renderização segura das respostas do Boi IA: texto puro, [n] vira citação, só links internos citados.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AnswerText } from '../../src/features/ia/AnswerText';
import { safeInternalLink, type Citation } from '../../src/features/ia/api';

const cite = (n: number, link: string | null): Citation => ({ n, source_type: 'document', source_id: 'x', title: 'Manual', version: 2, page: 3, link });
const html = (text: string, citations: Citation[]) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(AnswerText, { text, citations })));

describe('Boi IA · renderização', () => {
  it('aceita só rotas internas do portal', () => {
    expect(safeInternalLink('/portal/documentos/abc-123')).toBe('/portal/documentos/abc-123');
    expect(safeInternalLink('https://malicioso.example')).toBeNull();
    expect(safeInternalLink('//malicioso.example/portal/x')).toBeNull();
    expect(safeInternalLink('javascript:alert(1)')).toBeNull();
    expect(safeInternalLink('/portal/x?y=<script>')).toBeNull();
    expect(safeInternalLink(null)).toBeNull();
  });
  it('[n] vira chip com documento, versão e página; URL e HTML do texto não viram link nem marcação', () => {
    const out = html('Veja https://malicioso.example <img src=x onerror=alert(1)> [1] e [9].', [cite(1, '/portal/documentos/abc')]);
    expect(out).toContain('href="/portal/documentos/abc"');
    expect(out).toContain('aria-label="Fonte 1: Manual, versão 2, página 3"');
    expect(out).not.toContain('href="https://');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
    expect(out).toContain('[9]'); // número sem fonte correspondente fica como texto
  });
  it('citação com link externo injetado não vira link', () => {
    const out = html('Resposta [1]', [cite(1, 'https://malicioso.example')]);
    expect(out).not.toContain('<a');
    expect(out).toContain('class="cite"');
  });
});
