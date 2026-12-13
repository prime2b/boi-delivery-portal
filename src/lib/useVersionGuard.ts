import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

declare const __BUILD_ID__: string;

// Depois de uma publicação, abas abertas ainda apontam para arquivos da versão antiga (que deixam de existir).
// Antes de cada navegação e quando a aba volta ao foco, comparamos com /version.json; se mudou, recarregamos na mesma
// página para pegar a versão nova, em vez de deixar a tela branca. Sem rede ou sem o arquivo: não faz nada.
async function hasNewVersion(): Promise<boolean> {
  if (__BUILD_ID__ === 'dev') return false;
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return false;
    const { id } = (await r.json()) as { id?: string };
    return !!id && id !== __BUILD_ID__;
  } catch { return false; }
}

export function useVersionGuard() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    let alive = true;
    void hasNewVersion().then((novo) => { if (alive && novo) window.location.assign(pathname + search + hash); });
    return () => { alive = false; };
  }, [pathname, search, hash]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void hasNewVersion().then((n) => { if (n) window.location.reload(); }); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
