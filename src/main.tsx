import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/inter';
import '@fontsource-variable/nunito';
import './styles/tokens.css';
import './styles/base.css';
import { AuthProvider } from './lib/auth';
import App from './app/App';
import { z } from 'zod';

// Sem a sonda de `new Function` do zod: a CSP (sem 'unsafe-eval') a bloqueia e o navegador registra violação.
z.config({ jitless: true });

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
