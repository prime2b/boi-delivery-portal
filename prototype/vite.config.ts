import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Protótipo P0: build em arquivo único (HTML autocontido) para revisão offline.
// SINGLE=0 gera build multi-arquivo comum.
const single = process.env.SINGLE !== '0';

export default defineConfig({
  base: './',
  plugins: [react(), ...(single ? [viteSingleFile()] : [])],
  build: { assetsInlineLimit: single ? 100_000_000 : 4096, outDir: 'dist' },
});
