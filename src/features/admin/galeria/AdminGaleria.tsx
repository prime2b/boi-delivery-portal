import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtSize, safeFileName, uploadPrivate } from '../../../lib/storage';
import { Alert, Modal, PageHead, Progress, QueryState, StatusBadge } from '../../../components/ui';
import { GALLERY_COLUMNS, Thumb, type GalleryItem } from '../../galeria/Galeria';
import { ACCEPT_GALLERY, CATEGORIES, CATEGORY_LABEL, GALLERY_MIMES, KINDS, MAX_BYTES } from '../../galeria/shared';
import '../../../styles/galeria.css';

type Row = GalleryItem & { status: string };
const TABS: [string, string][] = [['', 'Todos'], ['draft', 'Rascunhos'], ['published', 'Publicados'], ['archived', 'Arquivados']];

export const parseTags = (s: string) => [...new Set(s.split(/[,;\n]/).map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 8);
const titleFrom = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) || 'Sem título';

function NewItems({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [poster, setPoster] = useState<File | null>(null);
  const [f, setF] = useState({ title: '', category: 'redes_sociais', format: '', tags: '', description: '' });
  const multi = files.length > 1;
  const [prog, setProg] = useState<{ done: number; total: number; name: string; sentBytes: number; totalBytes: number } | null>(null);
  const create = useMutation({
    mutationFn: async () => {
      if (files.length === 0) throw new Error('Escolha ao menos um arquivo.');
      for (const file of files) {
        if (!GALLERY_MIMES.includes(file.type)) throw new Error(`“${file.name}”: tipo não permitido. Use imagem, MP4/WebM/MOV, PDF, PowerPoint ou ZIP.`);
        if (file.size > MAX_BYTES) throw new Error(`“${file.name}” passa de 100 MB.`);
      }
      if (poster && !poster.type.startsWith('image/')) throw new Error('A capa do vídeo precisa ser uma imagem.');
      if (!multi && f.title.trim().length < 2) throw new Error('Dê um título ao item.');
      const ids: string[] = [];
      const totalBytes = files.reduce((n, x) => n + x.size, 0) + (!multi && poster ? poster.size : 0);
      let doneBytes = 0;
      setProg({ done: 0, total: files.length, name: files[0]!.name, sentBytes: 0, totalBytes });
      try {
      for (const file of files) {
        const id = crypto.randomUUID();
        const upd = (sent: number) => setProg({ done: ids.length, total: files.length, name: file.name, sentBytes: doneBytes + sent, totalBytes });
        const path = await uploadPrivate('gallery', id, file, upd);
        doneBytes += file.size;
        let posterPath: string | null = null;
        if (!multi && poster && file.type.startsWith('video/')) { posterPath = await uploadPrivate('gallery', id, poster, upd); doneBytes += poster.size; }
        const { error } = await supabase.from('gallery_items').insert({
          id, title: multi ? titleFrom(file.name) : f.title.trim(), description: f.description.trim() || null, category: f.category, tags: parseTags(f.tags),
          format: f.format.trim() || null, storage_path: path, poster_path: posterPath, file_name: safeFileName(file.name), mime: file.type, size_bytes: file.size,
        });
        if (error) { await supabase.storage.from('gallery').remove([path, ...(posterPath ? [posterPath] : [])]); throw error; }
        ids.push(id);
        setProg({ done: ids.length, total: files.length, name: file.name, sentBytes: doneBytes, totalBytes });
      }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Falha no envio.';
        throw new Error(ids.length ? `${ids.length} de ${files.length} itens foram criados antes do erro (veja em Rascunhos). ${msg}` : msg, { cause: e });
      }
      return ids;
    },
    onError: async () => { await qc.invalidateQueries({ queryKey: ['admin-gallery'] }); },
    onSettled: () => setProg(null),
    onSuccess: async (ids) => {
      await qc.invalidateQueries({ queryKey: ['admin-gallery'] });
      setFiles([]); setPoster(null); setF({ title: '', category: 'redes_sociais', format: '', tags: '', description: '' }); onClose();
      if (ids.length === 1) nav(`/admin/galeria/${ids[0]}`);
    },
  });
  return (
    <Modal open={open} onOpenChange={(o) => { if (!o && !create.isPending) onClose(); }} title="Adicionar à galeria" description="Os itens entram como rascunho. Depois você define a audiência e publica.">
      <form className="stack" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
        <div className="field"><label htmlFor="ng-f">Arquivo(s)</label>
          <input id="ng-f" className="input" type="file" multiple accept={ACCEPT_GALLERY} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          <span className="xs muted">Imagens, vídeos (MP4, WebM, MOV), PDF, PowerPoint ou ZIP, até 100 MB cada. Vários arquivos de uma vez criam um item para cada.</span></div>
        {!multi && <div className="field"><label htmlFor="ng-t">Título</label><input id="ng-t" className="input" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>}
        {!multi && files[0]?.type.startsWith('video/') && <div className="field"><label htmlFor="ng-p">Capa do vídeo (imagem, opcional)</label>
          <input id="ng-p" className="input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setPoster(e.target.files?.[0] ?? null)} /></div>}
        <div className="grid grid-2">
          <div className="field"><label htmlFor="ng-c">Categoria</label><select id="ng-c" className="select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="ng-fm">Formato (opcional)</label><input id="ng-fm" className="input" maxLength={60} placeholder="Feed 1080×1080" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="ng-tg">Etiquetas (separe por vírgula, até 8)</label><input id="ng-tg" className="input" placeholder="picanha, feed, sábado" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></div>
        <div className="field"><label htmlFor="ng-d">Descrição / como usar (opcional)</label><textarea id="ng-d" className="textarea" rows={3} maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        {prog && (
          <div className="stack-sm" role="status" aria-live="polite">
            <Progress value={prog.totalBytes ? Math.round((prog.sentBytes / prog.totalBytes) * 100) : 0} label="Progresso do envio dos arquivos" />
            <p className="small" style={{ margin: 0 }}>
              <strong>{prog.totalBytes ? Math.round((prog.sentBytes / prog.totalBytes) * 100) : 0}%</strong> · arquivo {Math.min(prog.done + 1, prog.total)} de {prog.total} · {fmtSize(prog.sentBytes)} de {fmtSize(prog.totalBytes)}
            </p>
            <p className="xs muted" style={{ margin: 0, overflowWrap: 'anywhere' }}>Enviando {prog.name}. Não feche esta janela até terminar.</p>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" disabled={create.isPending} onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={create.isPending}>{create.isPending ? 'Enviando…' : multi ? `Criar ${files.length} itens` : 'Criar item'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminGaleria() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('');
  const [cat, setCat] = useState('');
  const [term, setTerm] = useState('');
  const q = useQuery({
    queryKey: ['admin-gallery'],
    queryFn: async () => { const { data, error } = await supabase.from('gallery_items').select(`${GALLERY_COLUMNS},status`).order('created_at', { ascending: false }); if (error) throw error; return data as Row[]; },
  });
  const all = useMemo(() => q.data ?? [], [q.data]);
  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    return all.filter((i) => (!tab || i.status === tab) && (!cat || i.category === cat) && (!t || `${i.title} ${i.tags.join(' ')}`.toLowerCase().includes(t)));
  }, [all, tab, cat, term]);
  const n = (s: string) => all.filter((i) => i.status === s).length;
  return (
    <>
      <PageHead title="Galeria de criativos" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Galeria' }]}
        desc="Artes, vídeos e materiais da franqueadora disponíveis para as franquias baixarem e usarem."
        actions={auth.can('content.edit') && <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Adicionar à galeria</button>} />
      <div className="stack">
        <div className="card gal-toolbar">
          <div className="search gal-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar na galeria" placeholder="Buscar por título ou etiqueta" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
          <div className="chips" role="group" aria-label="Situação">
            {TABS.map(([v, l]) => <button key={v} className="chip" aria-pressed={tab === v} onClick={() => setTab(v)}>{l}{v ? ` (${n(v)})` : ` (${all.length})`}</button>)}
          </div>
          <div className="chips" role="group" aria-label="Categoria">
            <button className="chip" aria-pressed={cat === ''} onClick={() => setCat('')}>Todas as categorias</button>
            {CATEGORIES.map(([c, l]) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{l}</button>)}
          </div>
        </div>
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={list.length === 0} emptyTitle={all.length ? 'Nada encontrado' : 'Galeria vazia'}
          emptyText={all.length ? 'Ajuste os filtros.' : 'Adicione a primeira arte ou vídeo. Eles só aparecem para as franquias depois de publicados.'}>
          <ul className="gal-grid" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {list.map((i) => (
              <li key={i.id}>
                <Link to={`/admin/galeria/${i.id}`} className="gal-card">
                  <Thumb item={i} />
                  <span className="gal-badges"><StatusBadge status={i.status} />{KINDS.find(([k]) => k === i.kind)?.[1] === 'Vídeos' && <span className="badge">Vídeo</span>}</span>
                  <span className="gal-cap"><strong>{i.title}</strong><span className="xs">{CATEGORY_LABEL[i.category]}{i.format ? ` · ${i.format}` : ''}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </QueryState>
      </div>
      <NewItems open={open} onClose={() => setOpen(false)} />
    </>
  );
}
