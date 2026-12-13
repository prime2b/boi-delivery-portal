// Tradução de erros técnicos para mensagens claras, sem expor detalhes internos.
type Err = { message?: string; code?: string; status?: number } | null | undefined;

export function friendlyError(e: unknown): string {
  const err = e as Err;
  const msg = err?.message ?? '';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Seu e-mail ainda não foi confirmado.';
  if (/Password should|weak password|Password is known/i.test(msg)) return 'A senha precisa ter ao menos 10 caracteres, com letras maiúsculas, minúsculas e números.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (/IP addresses mismatch/i.test(msg)) return 'Sua conexão mudou durante a verificação. Digite o código atual e tente de novo.';
  if (/Invalid TOTP|invalid.*code/i.test(msg)) return 'Código inválido ou expirado. Confira o aplicativo autenticador.';
  if (err?.code === '42501') return 'Você não tem permissão para esta ação.';
  // Mensagens já escritas para o usuário (funções do banco) passam; texto técnico do Postgres vira uma frase genérica.
  if (err?.code === '23505') return msg && !/duplicate key|violates|constraint|unique/i.test(msg) && msg.length < 200 ? msg : 'Já existe um registro com esses dados.';
  if (err?.code === '23514' || err?.code === '22023') return msg || 'Dados inválidos.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Não foi possível conectar ao servidor. Verifique sua conexão.';
  return msg && msg.length < 160 ? msg : 'Algo deu errado. Tente novamente.';
}
