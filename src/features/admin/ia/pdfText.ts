// Extração de texto no navegador do administrador (o PDF não sai do Storage privado para terceiros).
// Carregado sob demanda para não pesar no restante do painel.
export async function extractPages(file: Blob, mime: string): Promise<{ page: number; text: string }[]> {
  if (mime === 'text/plain' || mime === 'text/markdown') return [{ page: 1, text: await file.text() }];
  if (mime !== 'application/pdf') throw new Error('Somente PDF ou texto podem ser indexados. Publique uma versão em PDF deste documento.');
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), enableXfa: false });
  const doc = await task.promise;
  try {
    const pages: { page: number; text: string }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const tc = await p.getTextContent();
      const text = tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').trim();
      if (text) pages.push({ page: i, text });
    }
    if (pages.reduce((n, p) => n + p.text.length, 0) < 20) throw new Error('O PDF não tem texto selecionável (provavelmente é digitalizado). Envie uma versão com texto para indexar.');
    return pages;
  } finally {
    void task.destroy();
  }
}
