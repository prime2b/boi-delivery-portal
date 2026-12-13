import { LINES, MONTHS, meta, type BkAsset, type BkCategory } from './shared';

export type Seg = { label: string; order: number };

const NAMES: Record<string, string> = {
  brand_book: 'Brand Book', paginas: 'Páginas', logotipos: 'Logotipos', 'logo-dark': 'Logo Dark', 'logo-light': 'Logo Light', icone: 'Ícone', 'originais-restritos': 'Originais (restrito)',
  mascote: 'Mascote', 'referencias-principais': 'Referências principais', expressoes: 'Expressões', 'versao-entregador': 'Versão entregador', campanhas_referencia: 'Campanhas de referência',
  acervo_original: 'Posts', 'artes-originais': 'Artes originais', franquias: 'Franquias', 'proposta-comercial': 'Proposta comercial', 'laminas-png': 'Lâminas',
  identidade_visual: 'Identidade visual', paleta: 'Paleta', tipografia: 'Tipografia', grafismos: 'Grafismos', portal_e_digital: 'Digital', design_tokens: 'Tokens de design',
  ai_brand_kit: 'Kit de IA', documentacao: 'Documentação', em_desenvolvimento: 'Em desenvolvimento', images: 'Imagens', 'banco-fotografico': 'Banco fotográfico',
  'templates-editaveis': 'Templates editáveis', 'validacao-tecnica': 'Validação técnica', 'design-system': 'Design system', 'character-sheet': 'Character sheet',
};
const humanize = (s: string) => { const t = s.replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

function seg(raw: string): Seg {
  const m = raw.match(/^(\d+)[_-](.+)$/);
  const key = m ? m[2]! : raw;
  const num = m ? Number(m[1]) : 1000;
  if (MONTHS[raw]) return { label: MONTHS[raw]!, order: Number(raw.slice(0, 2)) };
  if (LINES[raw]) return { label: LINES[raw]!, order: 1000 };
  return { label: NAMES[key] ?? NAMES[raw] ?? humanize(key), order: NAMES[key] || NAMES[raw] ? num : 1000 };
}

/**
 * Pasta virtual de um ativo: vem do campo "folder" (definido no painel) ou do caminho de origem do catálogo; sem nenhum dos dois, da categoria.
 * O acervo histórico de artes vira a pasta "Posts", organizada por mês.
 */
export function folderOf(a: BkAsset, cats: BkCategory[]): Seg[] {
  const custom = meta(a, 'folder');
  if (custom) return custom.split('/').map((s) => s.trim()).filter(Boolean).map((label) => ({ label, order: 1000 }));
  const p = meta(a, 'path');
  if (p && p.includes('/')) {
    const dirs = p.split('/').slice(0, -1);
    if (dirs[0] === '04_campanhas_referencia' && dirs[1] === 'acervo_original') return [{ label: 'Posts', order: 40 }, ...dirs.slice(2).map(seg)];
    return dirs.map(seg);
  }
  const c = cats.find((x) => x.id === a.category_id);
  return [{ label: c?.name ?? 'Outros', order: c?.sort_order ?? 1000 }];
}

export type FolderNode = { label: string; path: string; order: number; count: number; children: Map<string, FolderNode>; items: BkAsset[] };

export function buildTree(assets: BkAsset[], cats: BkCategory[]): FolderNode {
  const root: FolderNode = { label: 'Pastas', path: '', order: 0, count: 0, children: new Map(), items: [] };
  for (const a of assets) {
    let n = root; n.count++;
    let path = '';
    for (const s of folderOf(a, cats)) {
      path = path ? `${path}/${s.label}` : s.label;
      let c = n.children.get(s.label);
      if (!c) { c = { label: s.label, path, order: s.order, count: 0, children: new Map(), items: [] }; n.children.set(s.label, c); }
      c.count++; n = c;
    }
    n.items.push(a);
  }
  return root;
}
export const findNode = (root: FolderNode, path: string): FolderNode | null => { let n: FolderNode | undefined = root; for (const p of path.split('/').filter(Boolean)) { n = n.children.get(p); if (!n) return null; } return n; };
export const sortedChildren = (n: FolderNode) => [...n.children.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'));
export const firstImages = (n: FolderNode, max = 3): BkAsset[] => {
  const out: BkAsset[] = [];
  const walk = (x: FolderNode) => { for (const a of x.items) { if (out.length < max && a.thumbnail_path) out.push(a); } for (const c of sortedChildren(x)) if (out.length < max) walk(c); };
  walk(n); return out;
};
