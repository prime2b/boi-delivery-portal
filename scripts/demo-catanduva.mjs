// DADOS FICTÍCIOS DE DEMONSTRAÇÃO para uma franquia já cadastrada (autorizado pelo responsável em 13/12/2026).
// Tudo que este script cria é marcado "[DEMO]" (ou "(DEMO)" nos nomes) e pode ser removido com --remove.
// - Os dados nascem pelos fluxos reais do sistema (funções publish_*, create_ticket, submit_assessment...), executadas como
//   usuários demo, para que notificações, auditoria e relatórios se comportem como no uso de verdade.
// - Usuários demo usam e-mails @demo.invalid (não recebem e-mail) e senha aleatória descartada: ninguém consegue entrar com eles.
// - Não aciona nenhum serviço pago (IA, Studio, mapa continuam como estão).
// - O responsável ganha um vínculo temporário de titular na franquia, para ver o portal como a franquia vê. --remove tira.
// Uso:
//   NODE_USE_ENV_PROXY=1 node scripts/demo-catanduva.mjs --ref <project-ref> --franchise "<nome>" --titular-email <e-mail> [--remove [--confirm]]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = (n) => process.argv.includes(`--${n}`);
const ref = arg('ref'), franchiseName = arg('franchise'), titularEmail = (arg('titular-email') ?? '').trim().toLowerCase();
if (!/^[a-z0-9]{20}$/.test(ref ?? '') || !franchiseName || !/^\S+@\S+\.\S+$/.test(titularEmail)) throw new Error('Uso: --ref <ref> --franchise "<nome>" --titular-email <e-mail> [--remove [--confirm]]');
const REMOVE = flag('remove');

const mgmt = { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN ?? 'proxy-injected'}` };
async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: mgmt, body: JSON.stringify({ query }) });
  const t = await r.text();
  if (!r.ok) throw new Error(`SQL HTTP ${r.status}: ${t.slice(0, 500)}`);
  return t ? JSON.parse(t) : [];
}
const lit = (s) => (s === null || s === undefined ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
// Executa SQL como um usuário (papel authenticated, com o JWT dele), como o app faria.
const as = (uid, body) => sql(`begin;\nselect set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: uid, role: 'authenticated', aal: 'aal2' }))}, true);\nset local role authenticated;\n${body};\ncommit;`);

const keys = await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: mgmt })).json();
const secret = (keys.find((k) => k.type === 'secret') ?? keys.find((k) => k.name === 'service_role'))?.api_key;
if (!secret) throw new Error('Chave de servidor não encontrada');
const admin = createClient(`https://${ref}.supabase.co`, secret, { auth: { persistSession: false } });

const root = path.resolve(import.meta.dirname, '..');
const mascot = fs.readFileSync(path.join(root, 'src/assets/login-hero-800.webp'));
const D = '[DEMO] ';
const EMAILS = { admin: 'demo.equipe@demo.invalid', camila: 'demo.camila@demo.invalid', marcos: 'demo.marcos@demo.invalid' };
const upload = async (bucket, p, body, contentType) => { const { error } = await admin.storage.from(bucket).upload(p, body, { contentType, upsert: true }); if (error) throw new Error(`upload ${bucket}/${p}: ${error.message}`); };
const one = async (q) => (await sql(q))[0];

// PDF mínimo e válido (texto em Helvetica), só para o documento de exemplo ter conteúdo real.
function pdf(title, lines) {
  const esc = (s) => s.replace(/[\\()]/g, '\\$&').normalize('NFC').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');
  const content = ['BT /F1 18 Tf 56 780 Td (' + esc(title) + ') Tj ET', ...lines.map((l, i) => `BT /F1 11 Tf 56 ${740 - i * 18} Td (${esc(l)}) Tj ET`)].join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const F = (await one(`select id from public.franchises where name = ${lit(franchiseName)}`))?.id;
if (!F) throw new Error(`Franquia não encontrada: ${franchiseName}`);
const U = (await one(`select id from auth.users where lower(email) = ${lit(titularEmail)}`))?.id;
if (!U) throw new Error('Usuário titular (responsável) não encontrado neste projeto');

// ===================================================================================== REMOÇÃO
if (REMOVE) {
  const demoUsers = (await sql(`select id from auth.users where email like '%@demo.invalid'`)).map((r) => r.id);
  const list = (a) => a.length ? a.map(lit).join(',') : "'00000000-0000-0000-0000-000000000000'";
  const ids = async (q) => (await sql(q)).map((r) => r.id);
  const docs = await ids(`select id from public.documents where title like '[DEMO]%'`);
  const camps = await ids(`select id from public.campaigns where title like '[DEMO]%'`);
  const posts = await ids(`select p.id from public.feed_posts p join public.feed_post_versions v on v.post_id = p.id where v.title like '[DEMO]%'`);
  const banners = await ids(`select id from public.banners where title like '[DEMO]%'`);
  const courses = await ids(`select id from public.courses where title like '[DEMO]%'`);
  const tpls = await ids(`select id from public.onboarding_templates where name like '[DEMO]%'`);
  const counts = await one(`select (select count(*) from public.tickets where franchise_id = ${lit(F)}) tickets, (select count(*) from public.suggestions where franchise_id = ${lit(F)}) sugestoes,
    (select count(*) from public.notifications where user_id in (${list([U, ...demoUsers])})) notificacoes`);
  console.log(`Removeria: ${docs.length} documentos, ${camps.length} campanhas, ${posts.length} posts, ${banners.length} banners, ${courses.length} cursos, ${tpls.length} jornadas, ${counts.tickets} chamados, ${counts.sugestoes} sugestões, ${counts.notificacoes} notificações (do responsável e dos usuários demo), ${demoUsers.length} usuários demo e o vínculo temporário do responsável.`);
  if (!flag('confirm')) { console.log('Nada foi removido. Repita com --confirm para remover.'); process.exit(0); }
  const rm = async (bucket, prefixes) => { for (const pre of prefixes) { const { data } = await admin.storage.from(bucket).list(pre, { limit: 1000 }); const paths = []; for (const e of data ?? []) { if (e.id === null) { const { data: sub } = await admin.storage.from(bucket).list(`${pre}/${e.name}`, { limit: 1000 }); for (const s of sub ?? []) paths.push(`${pre}/${e.name}/${s.name}`); } else paths.push(`${pre}/${e.name}`); } if (paths.length) await admin.storage.from(bucket).remove(paths); } };
  await rm('documents', docs); await rm('campaigns', camps); await rm('banners', banners);
  const auds = [...docs, ...camps, ...posts, ...banners, ...courses];
  await sql(`begin;
    delete from public.notifications where user_id in (${list([U, ...demoUsers])});
    delete from public.tickets where franchise_id = ${lit(F)};
    delete from public.suggestions where franchise_id = ${lit(F)};
    delete from public.onboarding_assignments where franchise_id = ${lit(F)};
    delete from public.onboarding_templates where id in (${list(tpls)});
    delete from public.content_audiences where content_id in (${list(auds)});
    delete from public.documents where id in (${list(docs)});
    delete from public.campaigns where id in (${list(camps)});
    delete from public.feed_posts where id in (${list(posts)});
    delete from public.banners where id in (${list(banners)});
    delete from public.courses where id in (${list(courses)});
    delete from public.franchise_territories where territory_id in (select id from public.territories where notes like '[DEMO]%');
    delete from public.territories where notes like '[DEMO]%';
    delete from public.memberships where franchise_id = ${lit(F)} and (user_id in (${list(demoUsers)}) or created_by in (${list(demoUsers)}));
    delete from public.memberships where user_id in (${list(demoUsers)});
    commit;`);
  for (const id of demoUsers) { const { error } = await admin.auth.admin.deleteUser(id); if (error) console.log('aviso: usuário demo não removido:', error.message); }
  console.log('Dados de demonstração removidos.');
  process.exit(0);
}

// ===================================================================================== CRIAÇÃO
const roleId = async (k) => (await one(`select id from public.roles where key = ${lit(k)}`)).id;
async function demoUser(email, name) {
  let id = (await one(`select id from auth.users where email = ${lit(email)}`))?.id;
  if (!id) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: crypto.randomBytes(32).toString('base64url'), email_confirm: true, user_metadata: { full_name: name } });
    if (error) throw error; id = data.user.id;
  }
  await sql(`insert into public.profiles(id, full_name) values (${lit(id)}, ${lit(name)}) on conflict (id) do update set full_name = excluded.full_name`);
  return id;
}
async function member(user, franchise, role, createdBy) {
  const rid = await roleId(role);
  const ex = await one(`select id from public.memberships where user_id = ${lit(user)} and role_id = ${lit(rid)} and status <> 'revoked' and franchise_id ${franchise ? '= ' + lit(franchise) : 'is null'}`);
  if (!ex) await sql(`insert into public.memberships(user_id, franchise_id, role_id, status, activated_at, created_by) values (${lit(user)}, ${franchise ? lit(franchise) : 'null'}, ${lit(rid)}, 'active', now(), ${lit(createdBy)})`);
}
const audience = (type, id) => sql(`insert into public.content_audiences(content_type, content_id, kind, target_id) select ${lit(type)}, ${lit(id)}, 'franchise', ${lit(F)} where not exists (select 1 from public.content_audiences where content_type = ${lit(type)} and content_id = ${lit(id)})`);
const exists = async (table, col, val) => (await one(`select id from public.${table} where ${col} = ${lit(val)}`))?.id;
const log = (m) => console.log('·', m);

// --- Pessoas
const A = await demoUser(EMAILS.admin, 'Equipe Franqueadora (DEMO)');
const C = await demoUser(EMAILS.camila, 'Camila Souza (DEMO)');
const M = await demoUser(EMAILS.marcos, 'Marcos Lima (DEMO)');
await member(A, null, 'superadmin', A);
await sql(`insert into public.staff_departments(user_id, department_id) select ${lit(A)}, d.id from public.departments d on conflict do nothing`);
await member(C, F, 'equipe', A); await member(M, F, 'equipe', A);
await member(U, F, 'titular', A); // temporário, marcado por created_by = usuário demo; --remove tira
log('pessoas e vínculos: equipe demo, Camila, Marcos e o responsável como titular temporário');

// --- Território (área provisória de Catanduva: centro da cidade, raio de 8 km; o responsável ajusta depois)
let T = (await one(`select id from public.territories where name = 'Catanduva' and city = 'Catanduva' and state = 'SP'`))?.id;
if (!T) T = (await one(`insert into public.territories(name, city, state, notes, center_lat, center_lng, radius_m) values ('Catanduva','Catanduva','SP','[DEMO] área provisória: ajustar o centro e o raio reais', -21.1378, -48.9728, 8000) returning id`)).id;
await sql(`insert into public.franchise_territories(franchise_id, territory_id) values (${lit(F)}, ${lit(T)}) on conflict do nothing`);
log('território de Catanduva (provisório)');

// --- Banner
if (!(await exists('banners', 'title', D + 'Catanduva entra na rede Boi Delivery'))) {
  const id = crypto.randomUUID(); await upload('banners', `${id}/demo.webp`, mascot, 'image/webp');
  await sql(`insert into public.banners(id, title, subtitle, image_path, link_route, link_label, position, status, created_by) values (${lit(id)}, ${lit(D + 'Catanduva entra na rede Boi Delivery')}, 'Exemplo de banner da home: comunicados de destaque da franqueadora.', ${lit(`${id}/demo.webp`)}, '/portal/jornada', 'Ver minha jornada', 1, 'published', ${lit(A)})`);
  await audience('banner', id);
}
log('banner da home');

// --- Documentos
const DOCS = [
  { t: 'Manual de operação da franquia (exemplo)', d: 'Documento de exemplo com versão, vigência e leitura obrigatória.', cat: 'Operação', must: true, lines: ['Este e um documento de demonstracao (DEMO).', 'Mostra como a franqueadora publica manuais com versao e leitura obrigatoria.', '1. Abertura e fechamento da operacao.', '2. Atendimento a estabelecimentos parceiros.', '3. Canais oficiais de suporte da rede.'] },
  { t: 'Guia de uso da marca (exemplo)', d: 'Regras de uso do logotipo e das cores da rede.', cat: 'Marca', must: false, lines: ['Documento de demonstracao (DEMO).', 'Use somente o logotipo e a paleta oficiais fornecidos pela franqueadora.', 'Nao altere proporcoes nem cores.'] },
  { t: 'Checklist de credenciamento de estabelecimentos (exemplo)', d: 'Passo a passo para credenciar um novo estabelecimento.', cat: 'Comercial', must: false, lines: ['Documento de demonstracao (DEMO).', '[ ] Dados cadastrais do estabelecimento', '[ ] Cardapio e horarios', '[ ] Treinamento inicial da equipe do parceiro'] },
];
const docIds = {};
for (const x of DOCS) {
  let id = await exists('documents', 'title', D + x.t);
  if (!id) {
    id = crypto.randomUUID(); const ver = crypto.randomUUID(); const file = `${x.t.split(' (')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`; const body = pdf(D + x.t, x.lines);
    await upload('documents', `${id}/v1/${file}`, body, 'application/pdf');
    await sql(`insert into public.documents(id, title, description, category_id, created_by) values (${lit(id)}, ${lit(D + x.t)}, ${lit(x.d)}, (select id from public.document_categories where name = ${lit(x.cat)}), ${lit(A)});
      insert into public.document_versions(id, document_id, version, storage_path, file_name, mime, size_bytes, requires_read, notes, scan_status, created_by) values (${lit(ver)}, ${lit(id)}, 1, ${lit(`${id}/v1/${file}`)}, ${lit(file)}, 'application/pdf', ${body.length}, ${x.must}, 'Versão de demonstração', 'not_configured', ${lit(A)})`);
    await audience('document', id);
    await as(A, `select public.publish_document(${lit(id)}, ${lit(ver)})`);
  }
  docIds[x.t] = id;
}
log('3 documentos publicados (1 com leitura obrigatória)');

// --- Campanhas (Marketing)
const CAMPS = [
  { t: 'Semana do cliente (exemplo)', aud: 'B2C', obj: 'Estimular pedidos na região na semana de comemoração.', ins: 'Publique a peça no Instagram e nos stories da franquia entre segunda e sexta.', cap: 'Esta semana é de vocês! Peça pelo Boi Delivery e aproveite. #BoiDelivery', cta: 'Peça agora' },
  { t: 'Novos parceiros: convite para estabelecimentos (exemplo)', aud: 'B2B', obj: 'Atrair novos estabelecimentos para a plataforma.', ins: 'Use a peça em conversas com estabelecimentos e em grupos de comerciantes da cidade.', cap: 'Seu estabelecimento mais perto de quem tem fome. Fale com a gente.', cta: 'Quero ser parceiro' },
];
for (const x of CAMPS) {
  if (await exists('campaigns', 'title', D + x.t)) continue;
  const id = crypto.randomUUID(); await upload('campaigns', `${id}/peca-1.webp`, mascot, 'image/webp');
  await sql(`insert into public.campaigns(id, title, description, audience_type, objective, instructions, captions, cta_text, created_by) values (${lit(id)}, ${lit(D + x.t)}, 'Campanha de demonstração com peça oficial para download.', ${lit(x.aud)}, ${lit(x.obj)}, ${lit(x.ins)}, ${lit(x.cap)}, ${lit(x.cta)}, ${lit(A)});
    insert into public.campaign_assets(campaign_id, title, format, storage_path, file_name, mime, size_bytes, scan_status, position, created_by) values (${lit(id)}, 'Peça principal (exemplo)', 'Post 1080x1080', ${lit(`${id}/peca-1.webp`)}, 'peca-1.webp', 'image/webp', ${mascot.length}, 'not_configured', 1, ${lit(A)})`);
  await audience('campaign', id);
  await as(A, `select public.publish_campaign(${lit(id)})`);
}
log('2 campanhas publicadas com peça para download');

// --- Boi Conecta (feed)
const POSTS = [
  { t: 'Bem-vindos à rede: primeiros passos', b: 'Esta é uma publicação de demonstração do Boi Conecta. Aqui a franqueadora publica comunicados oficiais para a rede, sem comentários nem curtidas.\n\nAcompanhe sua jornada de implantação em "Minha jornada".', type: 'comunicado', must: true, cta: ['/portal/jornada', 'Ver minha jornada'] },
  { t: 'Campanha da semana disponível no Marketing', b: 'A nova campanha já está na Central de Marketing, com a peça oficial e as legendas sugeridas. Baixe, aplique e publique nos canais da sua franquia.', type: 'campanha', must: false, cta: ['/portal/marketing', 'Abrir Marketing'] },
  { t: 'Boa prática: responda chamados em até um dia útil', b: 'Dica de demonstração: mantenha o Atendimento em dia. Chamados respondidos rapidamente aumentam a satisfação dos parceiros.', type: 'boas_praticas', must: false, cta: ['/portal/atendimento', 'Abrir Atendimento'] },
];
for (const x of POSTS) {
  if (await one(`select 1 x from public.feed_post_versions where title = ${lit(D + x.t)}`)) continue;
  const id = crypto.randomUUID(), v = crypto.randomUUID();
  await sql(`insert into public.feed_posts(id, status, created_by) values (${lit(id)}, 'draft', ${lit(A)});
    insert into public.feed_post_versions(id, post_id, version, title, body, post_type, cta_route, cta_label, must_read, author_id) values (${lit(v)}, ${lit(id)}, 1, ${lit(D + x.t)}, ${lit(x.b)}, ${lit(x.type)}, ${lit(x.cta[0])}, ${lit(x.cta[1])}, ${x.must}, ${lit(A)});
    update public.feed_posts set current_version_id = ${lit(v)}, approved_version_id = ${lit(v)}, status = 'approved' where id = ${lit(id)}`);
  await audience('feed_post', id);
  await as(A, `select public.publish_feed_post(${lit(id)}, null)`);
}
log('3 publicações no Boi Conecta (1 de leitura obrigatória)');

// --- Boi Ensina
let course = await exists('courses', 'title', D + 'Padrão de atendimento Boi Delivery (exemplo)');
if (!course) {
  course = crypto.randomUUID(); const mod = crypto.randomUUID();
  const lessons = [
    ['Por que o atendimento importa', 'Nesta aula de demonstração: o atendimento é o que o parceiro lembra da rede.\n\n- Responda rápido.\n- Seja claro e cordial.\n- Registre tudo no Atendimento do portal.', 240],
    ['Como responder um estabelecimento', 'Passo a passo de demonstração:\n\n1. Cumprimente pelo nome.\n2. Confirme o que entendeu do pedido.\n3. Dê um prazo realista.\n4. Retorne quando resolver.', 300],
    ['Medindo a satisfação', 'Ao encerrar um chamado, peça a avaliação do parceiro. Use as notas para melhorar a rotina da franquia.', 180],
  ];
  await sql(`insert into public.courses(id, title, description, track, required, status, position, created_by) values (${lit(course)}, ${lit(D + 'Padrão de atendimento Boi Delivery (exemplo)')}, 'Curso de demonstração com 3 aulas e avaliação, para mostrar o fluxo completo do Boi Ensina até o certificado.', 'Operação', true, 'draft', 1, ${lit(A)});
    insert into public.course_modules(id, course_id, title, position) values (${lit(mod)}, ${lit(course)}, 'Fundamentos', 1);
    ${lessons.map((l, i) => `insert into public.lessons(course_id, module_id, title, content, duration_seconds, position) values (${lit(course)}, ${lit(mod)}, ${lit(l[0])}, ${lit(l[1])}, ${l[2]}, ${i + 1});`).join('\n')}
    insert into public.assessments(course_id, version, title, min_score, max_attempts, status, created_by) values (${lit(course)}, 1, 'Avaliação final (exemplo)', 70, 3, 'published', ${lit(A)})`);
  const as_ = (await one(`select id from public.assessments where course_id = ${lit(course)}`)).id;
  const qs = [
    ['Qual é o primeiro passo ao responder um estabelecimento?', ['Cumprimentar e confirmar o que entendeu', 'Ignorar até ter a solução', 'Encaminhar sem responder'], 0],
    ['Onde registrar o atendimento a um parceiro?', ['Em anotações pessoais', 'No Atendimento do portal', 'Somente por telefone'], 1],
    ['Quando pedir a avaliação de satisfação?', ['Antes de começar', 'Ao encerrar o chamado', 'Nunca'], 1],
    ['O que fazer se o prazo prometido não puder ser cumprido?', ['Avisar e combinar novo prazo', 'Não dizer nada', 'Cancelar o pedido'], 0],
  ];
  await sql(qs.map((q, i) => `insert into public.assessment_questions(assessment_id, position, prompt, options, correct_index) values (${lit(as_)}, ${i + 1}, ${lit(q[0])}, ${lit(JSON.stringify(q[1]))}::jsonb, ${q[2]});`).join('\n'));
  await audience('course', course);
  await as(A, `select public.set_course_status(${lit(course)}, 'published')`);
}
const lessonIds = (await sql(`select id from public.lessons where course_id = ${lit(course)} order by position`)).map((r) => r.id);
const assessmentId = (await one(`select id from public.assessments where course_id = ${lit(course)}`)).id;
// Marcos conclui o curso (certificado); Camila faz 2 das 3 aulas; o responsável começa do zero para testar sozinho.
for (const l of lessonIds) await as(M, `select public.save_lesson_progress(${lit(l)}, 120, true)`);
if (!(await one(`select 1 x from public.certificates where course_id = ${lit(course)} and user_id = ${lit(M)}`))) await as(M, `select public.submit_assessment(${lit(assessmentId)}, array[0,1,1,0])`);
for (const l of lessonIds.slice(0, 2)) await as(C, `select public.save_lesson_progress(${lit(l)}, 90, true)`);
log('curso com 3 aulas e avaliação; Marcos com certificado, Camila em andamento');

// --- Onboarding (jornada)
let tpl = await exists('onboarding_templates', 'name', D + 'Jornada de implantação da franquia (exemplo)');
if (!tpl) tpl = (await one(`insert into public.onboarding_templates(name, description, created_by) values (${lit(D + 'Jornada de implantação da franquia (exemplo)')}, 'Jornada de demonstração com leitura, curso e tarefas.', ${lit(A)}) returning id`)).id;
if (!(await one(`select 1 x from public.onboarding_template_versions where template_id = ${lit(tpl)}`))) {
  const steps = [
    { phase: 'Antes da inauguração', title: 'Ler o manual de operação', description: 'Concluída automaticamente quando você lê o documento.', link_type: 'document', link_id: docIds['Manual de operação da franquia (exemplo)'], due_days: 3 },
    { phase: 'Antes da inauguração', title: 'Concluir o curso de padrão de atendimento', description: 'Concluída automaticamente com o certificado do curso.', link_type: 'course', link_id: course, due_days: 7 },
    { phase: 'Antes da inauguração', title: 'Definir o horário de funcionamento da franquia', description: 'Tarefa simples: marque como concluída quando definir.', due_days: 5 },
    { phase: 'Primeiro mês', title: 'Publicar a primeira campanha local', description: 'Use uma peça da Central de Marketing.', due_days: 20 },
    { phase: 'Primeiro mês', title: 'Reunião de acompanhamento com a franqueadora', due_days: 30 },
  ];
  await as(A, `select public.publish_onboarding_version(${lit(tpl)}, ${lit(JSON.stringify(steps))}::jsonb)`);
}
const verId = (await one(`select id from public.onboarding_template_versions where template_id = ${lit(tpl)} order by version desc limit 1`)).id;
if (!(await one(`select 1 x from public.onboarding_assignments where franchise_id = ${lit(F)}`))) await as(A, `select public.assign_onboarding(${lit(F)}, ${lit(verId)}, (current_date - 6), ${lit(U)})`);
// Só o titular conclui etapas simples (regra do sistema): ficam para o responsável concluir no teste.
// Leitura do manual por Camila e Marcos (conclui a etapa de leitura e alimenta os relatórios)
const manualVer = (await one(`select id from public.document_versions where document_id = ${lit(docIds['Manual de operação da franquia (exemplo)'])} order by version desc limit 1`)).id;
for (const u of [C, M]) await sql(`insert into public.document_reads(user_id, document_version_id) values (${lit(u)}, ${lit(manualVer)}) on conflict do nothing`);
log('jornada de implantação atribuída ao responsável');

// --- Atendimento
const cat = async (n) => (await one(`select id from public.ticket_categories where name = ${lit(n)}`)).id;
const TICKETS = [
  { u: C, subj: D + 'Preciso da arte da campanha em outro formato', body: 'Olá! Gostaria de receber a peça da Semana do cliente em formato vertical para stories. (chamado de demonstração)', c: 'Material de campanha', p: 'media', flow: 'resolved' },
  { u: M, subj: D + 'Dúvida sobre credenciamento de um restaurante', body: 'Um restaurante da cidade quer entrar na plataforma. Quais documentos eu preciso pedir a ele? (chamado de demonstração)', c: 'Dúvida operacional', p: 'baixa', flow: 'waiting' },
  { u: C, subj: D + 'Não consigo abrir o certificado do curso', body: 'Ao clicar em "Ver certificado" nada acontece no meu celular. (chamado de demonstração)', c: 'Problema técnico', p: 'alta', flow: 'open' },
];
for (const x of TICKETS) {
  if (await one(`select 1 x from public.tickets where subject = ${lit(x.subj)}`)) continue;
  await as(x.u, `select public.create_ticket(${lit(F)}, ${lit(await cat(x.c))}, ${lit(x.subj)}, ${lit(x.body)}, ${lit(x.p)})`);
  const id = (await one(`select id from public.tickets where subject = ${lit(x.subj)}`)).id;
  if (x.flow !== 'open') await as(A, `select public.reply_ticket(${lit(id)}, ${lit(x.flow === 'resolved' ? 'Oi, Camila! Já enviamos a arte vertical em Marketing > Semana do cliente. Qualquer ajuste é só falar.' : 'Olá, Marcos! Peça ao restaurante: CNPJ, cardápio e horários. Pode enviar por aqui quando tiver. (resposta de demonstração)')}, false)`);
  if (x.flow === 'resolved') { await as(A, `select public.change_ticket_status(${lit(id)}, 'resolvido')`); await as(C, `select public.rate_ticket(${lit(id)}, 5, 'Atendimento rápido, obrigada! (demonstração)')`); }
  if (x.flow === 'waiting') await as(A, `select public.change_ticket_status(${lit(id)}, 'aguardando_franqueado')`);
}
log('3 chamados em estados diferentes (aberto, aguardando franqueado, resolvido com avaliação)');

// --- Sugestões
const scat = async (n) => (await one(`select id from public.suggestion_categories where name = ${lit(n)}`)).id;
const SUGS = [
  { u: M, t: D + 'Material impresso para balcão dos parceiros', d: 'Sugiro um kit de adesivos e displays de balcão para os estabelecimentos parceiros divulgarem o Boi Delivery. (sugestão de demonstração)', c: 'Marketing e campanhas', st: 'em_analise', reply: 'Obrigado, Marcos! Vamos avaliar custo e prazo com o time de Marketing. (resposta de demonstração)' },
  { u: C, t: D + 'Filtro por bairro no mapa de oportunidades', d: 'Seria útil poder filtrar as oportunidades do mapa por bairro. (sugestão de demonstração)', c: 'Tecnologia e portal', st: 'recebida' },
];
for (const x of SUGS) {
  if (await one(`select 1 x from public.suggestions where title = ${lit(x.t)}`)) continue;
  await as(x.u, `select public.submit_suggestion(${lit(F)}, ${lit(await scat(x.c))}, ${lit(x.t)}, ${lit(x.d)})`);
  const id = (await one(`select id from public.suggestions where title = ${lit(x.t)}`)).id;
  if (x.reply) await as(A, `select public.reply_suggestion(${lit(id)}, ${lit(x.reply)}, false)`);
  if (x.st !== 'recebida') await as(A, `select public.change_suggestion_status(${lit(id)}, ${lit(x.st)}, 'Em análise pela equipe (demonstração)')`);
}
log('2 sugestões (uma em análise com resposta)');

// --- A conta técnica da equipe demo não precisa mais de acesso: sem permissões e sem login possível.
await sql(`update public.memberships set status = 'revoked', revoked_at = now() where user_id = ${lit(A)} and franchise_id is null and status = 'active'`);
await admin.auth.admin.updateUserById(A, { ban_duration: '876000h' });
const resumo = await one(`select (select count(*) from public.notifications where user_id = ${lit(U)}) notificacoes_do_responsavel, (select count(*) from public.notifications where user_id = ${lit(U)} and read_at is null) nao_lidas`);
console.log('Pronto.', JSON.stringify(resumo));
