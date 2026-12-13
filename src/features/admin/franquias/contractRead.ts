// Extração de texto do contrato no navegador (o arquivo não sai da máquina para ler os dados).
export async function readContractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), enableXfa: false });
    const doc = await task.promise;
    try {
      let out = '';
      for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
        const tc = await (await doc.getPage(i)).getTextContent();
        out += tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('') + '\n';
      }
      return out;
    } finally { void task.destroy(); }
  }
  if (name.endsWith('.docx')) {
    const zip = await import('@zip.js/zip.js');
    const reader = new zip.ZipReader(new zip.BlobReader(file));
    try {
      const entry = (await reader.getEntries()).find((e) => e.filename === 'word/document.xml');
      if (!entry || entry.directory) return '';
      const xml = await entry.getData(new zip.TextWriter());
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    } finally { await reader.close(); }
  }
  return '';   // imagem digitalizada: sem OCR, o cadastro é preenchido à mão
}
