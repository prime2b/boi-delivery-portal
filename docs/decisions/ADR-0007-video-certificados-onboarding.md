# ADR-0007 — Vídeo, certificados e permissões da P3

- **Status:** aceito pelo responsável no gate P3 (11/12/2026) · **Data:** 10/12/2026

## 1. Provedor de vídeo
**Contexto:** o PRD indica Mux ou Cloudflare Stream "após avaliar custo, URLs assinadas e legendas". Os dois têm custo por minuto armazenado/entregue e exigem conta.
**Decisão provisória:** interface `VideoProvider` no front (`src/lib/video.ts`) com o provedor `storage`: arquivo MP4/WebM no bucket privado `lesson-media` do Supabase, reproduzido por URL assinada (2 h) e legendas WebVTT no mesmo bucket. Sem custo adicional além do tráfego do plano Pro.
**Limitações:** sem transcodificação nem streaming adaptativo (HLS), então vídeos longos exigem boa conexão. O tamanho por arquivo depende do limite global do projeto (no local: 500 MB). Para produção, recomenda-se Mux ou Cloudflare Stream; a troca é feita só no adaptador e no campo `video_provider` da aula.

## 2. Certificado
Emitido no banco pela RPC de avaliação (ou pela conclusão da última aula em curso sem avaliação), com código único aleatório. A página `/portal/certificados/:codigo` é imprimível (o navegador gera o PDF). A verificação do código exige estar autenticado, para não expor publicamente nome e curso (LGPD); uma verificação pública pode ser aberta depois, se a franqueadora quiser.

## 3. Correção e gabarito
A coluna `correct_index` das questões não tem grant de leitura para `authenticated`. Respostas e nota são calculadas na RPC `submit_assessment`. Depois da tentativa o aluno vê só a nota e se foi aprovado, para não revelar o gabarito entre tentativas.

## 4. Onboarding integrado sem duplicar registros
Etapas vinculadas a documento ou curso têm o status **derivado** na consulta: estão concluídas se algum titular ativo da franquia confirmou a leitura da versão vigente do documento, ou tem certificado do curso. Etapas manuais e com evidência guardam o status em `onboarding_progress`.

## 5. Permissões
Nova permissão `onboarding.manage` (superadmin e gestor). Cursos e avaliações usam `courses.manage` (superadmin e treinamento). Relatórios: quem tem `courses.manage` vê todos; o titular vê os membros da própria franquia.
