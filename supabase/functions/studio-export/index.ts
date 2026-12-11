// Marketing Studio — exportação e prévia renderizadas NO SERVIDOR (PRD FR-05, contrato `exportApprovedVersion`).
// export:  JWT do usuário → composição válida → (template) conformidade completa, incluindo quebra de linhas →
//          studio_export_check (RLS + estado: template conforme ou versão APROVADA com o mesmo hash) →
//          imagens resolvidas só do dono/Brand Kit → render PNG/JPG → Storage privado → registro → URL assinada curta.
// preview: prévia com marca RASCUNHO da versão enviada para revisão (dono ou revisor), gravada para a fila de aprovação.
// Antes de renderizar, a carga estimada (renderLoad) é conferida: acima do limite de CPU da função, 422 `render_limit`.
import { corsHeaders, json } from '../_shared/http.ts';
import { conformance, type Composition, type Editable, RENDER_LIMIT_MESSAGE, renderLoad, validateComposition } from '../_shared/studio/compose.ts';
import { render } from '../_shared/studio_render.ts';
import { context, httpStatus, resolveAll, signedUrl, upload } from '../_shared/studio_server.ts';

const PREVIEW_WIDTH = 720;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);
  const ctx = await context(req);
  if (!ctx) return json(req, 401, { error: 'Sessão inválida' }, correlationId);
  const body = (await req.json().catch(() => null)) as { action?: string; project_id?: string; version_id?: string; format?: string } | null;
  if (!body || !UUID.test(String(body.project_id))) return json(req, 400, { error: 'Projeto inválido' }, correlationId);

  try {
    if (body.action === 'preview') {
      if (!UUID.test(String(body.version_id))) return json(req, 400, { error: 'Versão inválida' }, correlationId);
      // Leitura com o JWT do usuário: só o dono ou um revisor enxergam a versão enviada.
      const v = ((await (await ctx.rest(ctx.asUser, `studio_versions?id=eq.${body.version_id}&project_id=eq.${body.project_id}&reason=eq.submitted&select=id,composition,studio_projects(owner_id)`)).json()) as
        { id: string; composition: Composition; studio_projects: { owner_id: string } }[])[0];
      if (!v) return json(req, 404, { error: 'Versão inexistente' }, correlationId);
      const res = await resolveAll(ctx, v.composition, v.studio_projects.owner_id, null);
      if ('error' in res) return json(req, 422, { error: res.error }, correlationId);
      // Prévia para revisão em 720 px (o revisor confere a peça; o arquivo final sai em tamanho cheio). A carga é a da
      // EXPORTAÇÃO em tamanho cheio: peça que não poderia ser exportada não vai para aprovação.
      const load = renderLoad(v.composition, res.resolve);
      if (!load.ok) return json(req, 422, { error: RENDER_LIMIT_MESSAGE, code: 'render_limit', load: load.cost }, correlationId);
      const out = await render(v.composition, res.resolve, 'png', { watermark: true, maxWidth: PREVIEW_WIDTH });
      const path = `previews/${body.project_id}/${v.id}.png`;
      if (!(await upload(ctx, 'studio-out', path, out.bytes, out.mime, true))) return json(req, 500, { error: 'Falha ao gravar a prévia' }, correlationId);
      await ctx.rpc(ctx.asService, 'studio_set_preview', { p_version: v.id, p_path: path });
      return json(req, 200, { preview_path: path, render_ms: out.ms }, correlationId);
    }

    if (body.action !== 'export') return json(req, 400, { error: 'Ação inválida' }, correlationId);
    const format = body.format === 'jpg' ? 'jpg' : body.format === 'png' ? 'png' : null;
    if (!format) return json(req, 400, { error: 'Formato inválido (png ou jpg)' }, correlationId);

    const p = ((await (await ctx.rest(ctx.asUser, `studio_projects?id=eq.${body.project_id}&owner_id=eq.${ctx.userId}&select=id,title,kind,template_version_id,composition`)).json()) as
      { id: string; title: string; kind: 'template' | 'free'; template_version_id: string | null; composition: Composition }[])[0];
    if (!p) return json(req, 404, { error: 'Projeto inexistente' }, correlationId);
    const valid = validateComposition(p.composition);
    if (!valid.ok) return json(req, 422, { error: valid.error }, correlationId);

    let brandKit: string | null = null;
    if (p.kind === 'template' && p.template_version_id) {
      const tv = ((await (await ctx.rest(ctx.asService, `template_versions?id=eq.${p.template_version_id}&select=composition,editable,brand_kit_version_id`)).json()) as
        { composition: Composition; editable: Editable; brand_kit_version_id: string | null }[])[0];
      if (!tv) return json(req, 409, { error: 'Versão do template indisponível' }, correlationId);
      const why = conformance(tv.composition, tv.editable, p.composition);
      if (why) return json(req, 409, { error: `${why}. Ajuste o texto ou envie como criação livre para aprovação.`, code: 'not_conformant' }, correlationId);
      brandKit = tv.brand_kit_version_id;
    }

    const chk = await ctx.rpc(ctx.asUser, 'studio_export_check', { p_project: p.id });
    if (!chk.ok) return json(req, httpStatus(chk.code), { error: chk.message ?? 'Exportação recusada', code: chk.code }, correlationId);
    const row = (chk.data as { version_id: string; kind: 'template' | 'free'; content_hash: string; composition: Composition; franchise_id: string | null }[])[0]!;

    const res = await resolveAll(ctx, row.composition, ctx.userId, brandKit);
    if ('error' in res) return json(req, 422, { error: res.error }, correlationId);
    const load = renderLoad(row.composition, res.resolve);
    if (!load.ok) return json(req, 422, { error: RENDER_LIMIT_MESSAGE, code: 'render_limit', load: load.cost }, correlationId);
    const out = await render(row.composition, res.resolve, format);
    const exportId = crypto.randomUUID();
    const path = `exports/${ctx.userId}/${exportId}.${format}`;
    if (!(await upload(ctx, 'studio-out', path, out.bytes, out.mime))) return json(req, 500, { error: 'Falha ao gravar o arquivo exportado' }, correlationId);
    const ins = await ctx.rest(ctx.asService, 'studio_exports', { method: 'POST', body: JSON.stringify({
      id: exportId, project_id: p.id, version_id: row.version_id, user_id: ctx.userId, franchise_id: row.franchise_id, kind: row.kind,
      format, width: out.width, height: out.height, storage_path: path, size_bytes: out.bytes.length, content_hash: row.content_hash }) });
    if (!ins.ok) return json(req, 500, { error: 'Falha ao registrar a exportação' }, correlationId);
    const safe = p.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'peca';
    const downloadPath = await signedUrl(ctx, 'studio-out', path, 120, `${safe}.${format}`);
    return json(req, 200, { export_id: exportId, download_path: downloadPath, width: out.width, height: out.height, size_bytes: out.bytes.length, kind: row.kind, render_ms: out.ms }, correlationId);
  } catch (e) {
    console.error(JSON.stringify({ fn: 'studio-export', correlationId, error: String((e as Error).message ?? e).slice(0, 300) }));
    return json(req, 500, { error: 'Falha ao gerar o arquivo. Nenhum arquivo foi criado.' }, correlationId);
  }
});
