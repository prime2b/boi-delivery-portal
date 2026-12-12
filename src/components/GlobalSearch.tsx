import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { supabase } from '../lib/supabase';

const KIND_LABEL: Record<string, string> = { document: 'Documento', campaign: 'Campanha', course: 'Curso', feed_post: 'Boi Conecta' };

type Hit = { kind: string; id: string; title: string; snippet: string; link: string };

/** Busca global do cabeçalho (PRD §4). Os resultados vêm de `global_search`, que roda com a RLS do próprio usuário. */
export default function GlobalSearch({ area }: { area: 'portal' | 'admin' }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const nav = useNavigate();
  const listId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const res = useQuery({
    queryKey: ['global-search', area, q],
    enabled: q.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('global_search', { p_q: q, p_area: area });
      if (error) throw error;
      return (data ?? []) as Hit[];
    },
  });
  const hits = q.length >= 2 ? res.data ?? [] : [];
  const showList = open && q.length >= 2;

  const go = (h: Hit) => { setOpen(false); setText(''); setQ(''); nav(h.link); };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && active >= 0 && hits[active]) { e.preventDefault(); go(hits[active]); }
    else if (e.key === 'Escape') { if (open) { e.stopPropagation(); setOpen(false); } }
  };

  let status = '';
  if (q.length >= 2) {
    if (res.isFetching) status = 'Buscando…';
    else if (res.isError) status = 'Não foi possível buscar agora. Tente novamente.';
    else status = hits.length ? `${hits.length} resultado${hits.length > 1 ? 's' : ''}` : 'Nenhum resultado para esta busca.';
  }

  return (
    <div className="search" ref={wrap} role="search">
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        role="combobox"
        aria-label="Buscar documentos, campanhas, cursos e publicações"
        placeholder="Buscar no portal"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        value={text}
        maxLength={80}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
      />
      <span className="sr-only" aria-live="polite">{showList ? status : ''}</span>
      {showList && (
        <div className="search-pop">
          {hits.length === 0 ? (
            <p className="small muted search-empty">{status}</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Resultados da busca">
              {hits.map((h, i) => (
                <li
                  key={`${h.kind}-${h.id}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? 'search-hit active' : 'search-hit'}
                  onMouseDown={(e) => { e.preventDefault(); go(h); }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="xs muted">{KIND_LABEL[h.kind] ?? h.kind}</span>
                  <span className="small search-title">{h.title}</span>
                  {h.snippet && <span className="xs muted search-snippet">{h.snippet}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
