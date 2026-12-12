// Importado antes de tudo em main.tsx: sem a sonda de `new Function` do zod. A CSP (sem 'unsafe-eval') a bloqueia e o
// navegador registra violação mesmo com o erro capturado. Precisa rodar antes de qualquer módulo que crie schemas.
import { z } from 'zod';

z.config({ jitless: true });
