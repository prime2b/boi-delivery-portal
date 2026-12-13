import type { ReactNode } from 'react';
import { FileText, Film, Image as ImageIcon } from 'lucide-react';

export const CATEGORIES: [string, string][] = [
  ['redes_sociais', 'Redes sociais'], ['promocoes', 'Promoções'], ['datas_comemorativas', 'Datas comemorativas'],
  ['institucional', 'Institucional'], ['impressos', 'Impressos'], ['delivery', 'Delivery e apps'], ['outros', 'Outros'],
];
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES) as Record<string, string>;
export const KINDS: [string, string][] = [['image', 'Imagens'], ['video', 'Vídeos'], ['document', 'Documentos']];
export const KIND_LABEL: Record<string, string> = { image: 'Imagem', video: 'Vídeo', document: 'Documento' };
export const KIND_ICON = { image: ImageIcon, video: Film, document: FileText } as const;

export const GALLERY_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'];
export const MATERIAL_MIMES = [...GALLERY_MIMES, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
export const MAX_BYTES = 100 * 1024 * 1024;
export const ACCEPT_GALLERY = '.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.pdf,.pptx,.zip';

export const REQUEST_KINDS: [string, string][] = [
  ['arte_redes', 'Arte para redes sociais'], ['video', 'Vídeo'], ['impresso', 'Material impresso'],
  ['banner_delivery', 'Banner para delivery / apps'], ['apresentacao', 'Apresentação'], ['outro', 'Outro material'],
];
export const REQUEST_KIND_LABEL = Object.fromEntries(REQUEST_KINDS) as Record<string, string>;
// [rótulo, classe do selo, explicação curta para a franquia]
export const REQUEST_STATUS: Record<string, [string, string, string]> = {
  nova: ['Nova', 'badge-info', 'Recebemos o pedido e logo alguém da franqueadora vai olhar.'],
  em_analise: ['Em análise', 'badge-brand', 'A equipe de marketing está avaliando o pedido.'],
  aguardando_informacoes: ['Aguardando você', 'badge-warning', 'Precisamos de mais informações para seguir. Responda na conversa.'],
  em_producao: ['Em produção', 'badge-brand', 'Seu material está sendo criado.'],
  entregue: ['Entregue', 'badge-success', 'O material está pronto: baixe os arquivos abaixo.'],
  recusada: ['Recusada', 'badge-danger', 'A franqueadora não vai produzir este pedido. Veja o motivo na conversa.'],
  cancelada: ['Cancelada', '', 'Pedido cancelado pela franquia.'],
};
export const OPEN_STATUSES = ['nova', 'em_analise', 'aguardando_informacoes', 'em_producao'];

export function RequestStatus({ s }: { s: string }) {
  const [label, tone] = REQUEST_STATUS[s] ?? [s, ''];
  return <span className={`badge ${tone}`}>{label}</span>;
}

export function KindIcon({ kind, size = 28 }: { kind: string; size?: number }): ReactNode {
  const I = KIND_ICON[kind as keyof typeof KIND_ICON] ?? FileText;
  return <I size={size} aria-hidden="true" />;
}

export const isNew = (publishedAt: string | null) => !!publishedAt && Date.now() - new Date(publishedAt).getTime() < 7 * 86400_000;
