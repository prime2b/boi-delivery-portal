import { supabase } from './supabase';

/**
 * Camada de integração Brand Kit → Marketing Studio (e motor de IA).
 * Devolve só ativos aprovados e marcados pela franqueadora como referência de IA (`ai_reference_enabled`), respeitando a RLS de quem chama.
 * O Studio continua com o próprio fluxo de aprovação; esta camada não depende dele. Preços, datas e ofertas de peças históricas NÃO devem ser
 * reproduzidos: use as referências apenas como estilo visual e aplique logotipo e textos oficiais por composição, depois da geração.
 */
export type BrandReference = { id: string; title: string; category_slug: string; storage_path: string; mime_type: string | null; width: number | null; height: number | null; tags: string[]; metadata: Record<string, unknown> };

export async function getBrandReferences(categorySlugs?: string[]): Promise<BrandReference[]> {
  const { data, error } = await supabase.rpc('brand_kit_ai_references', categorySlugs?.length ? { p_category_slugs: categorySlugs } : {});
  if (error) throw error;
  return data as BrandReference[];
}

// Regras de consistência e restrições que acompanham toda geração (fonte: Brand Book 1.1).
export const BRAND_CONSISTENCY_RULES = [
  'Preservar o mesmo rosto, anatomia, proporções e materiais do mascote; variar só a expressão.',
  'Não redesenhar, esticar, inclinar ou recolorir o logotipo: aplicá-lo por composição após a geração.',
  'Usar somente as cores e as fontes oficiais (Nunito para títulos, Inter para textos).',
  'Não reproduzir preços, datas, ofertas ou condições de peças históricas.',
  'Imagens sintéticas são ilustrativas: respeitar anatomia do corte, fibras e aparência natural.',
] as const;
