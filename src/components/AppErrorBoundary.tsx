import { Component, type ReactNode } from 'react';

// Depois de um deploy, uma aba antiga pode pedir arquivos (chunks) que não existem mais: sem tratamento a tela fica branca.
// Aqui a página recarrega sozinha uma vez (pega a versão nova) e, se persistir, mostra um aviso com botão em vez de tela branca.
const CHUNK = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Unexpected token '<'/i;
const FLAG = 'chunk-reload-at';

export function reloadOnceForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(FLAG) ?? 0);
    if (Date.now() - last < 60_000) return false; // já tentou há pouco: não entra em laço de recarga
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch { /* sessionStorage indisponível: recarrega mesmo assim */ }
  window.location.reload();
  return true;
}

export function installChunkRecovery() {
  // O Vite dispara este evento quando um módulo pré-carregado falha (versão nova publicada).
  window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); reloadOnceForNewVersion(); });
}

export default class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    if (CHUNK.test(error.message)) reloadOnceForNewVersion();
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stale = CHUNK.test(error.message);
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--canvas)' }}>
        <div className="card card-pad stack" style={{ maxWidth: 460, textAlign: 'center' }}>
          <h1 style={{ fontSize: 'var(--text-xl)' }}>{stale ? 'Há uma versão nova do portal' : 'Algo deu errado nesta tela'}</h1>
          <p className="muted">{stale ? 'Atualizamos o portal enquanto esta página estava aberta. Recarregue para continuar de onde parou.' : 'Nenhum dado foi perdido. Recarregue a página; se o problema continuar, avise a equipe da franqueadora.'}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Recarregar a página</button>
        </div>
      </div>
    );
  }
}
