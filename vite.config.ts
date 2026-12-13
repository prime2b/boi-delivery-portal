import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Identifica cada build: o app compara com /version.json para saber se há versão nova publicada.
const BUILD_ID = Date.now().toString(36);
const versionFile = (): Plugin => ({
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) }); },
});

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(process.env.NODE_ENV === 'production' || process.argv.includes('build') ? BUILD_ID : 'dev') },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: { sourcemap: false },
});
