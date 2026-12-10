# ADR-0006 — Decisões provisórias da P2 (conteúdo e atendimento)

- **Status:** aceito (gate P2 aprovado em 10/12/2026) · **Data:** 10/12/2026 · **Fase:** P2

## 1. Varredura de malware em arquivos
**Contexto:** o PRD pede varredura antes de disponibilizar arquivos, mas não há provedor de antivírus contratado.
**Decisão:** versões de documentos, peças de campanha e anexos têm `scan_status` (`pending`, `clean`, `infected`, `not_configured`). Sem provedor, o valor é `not_configured`, o arquivo fica disponível e o painel mostra o aviso. `infected` bloqueia publicação e download (já implementado nas políticas e RPCs). Validação de tipo (lista de MIME) e tamanho ocorre no app, na RPC e no bucket.
**Para ativar:** contratar um scanner (ClamAV em worker, ou serviço gerenciado), mudar o padrão para `pending` e exigir `clean` nas políticas de leitura. Requer autorização de custo.

## 2. SLA em horas corridas
Prazos de primeira resposta e resolução por prioridade (urgente 2/8 h, alta 4/24 h, média 8/48 h, baixa 24/120 h), editáveis pela administração. Horário útil, feriados e pausas ("aguardando franqueado") serão definidos com a rede.

## 3. Privacidade dos chamados
Cada solicitante vê apenas os próprios chamados, conforme o padrão do PRD ("conversas privadas não são públicas dentro da franquia"). A equipe vê os chamados do seu departamento ou os atribuídos a ela; quem tem `settings.manage` vê todos. Abrir os chamados da franquia para o titular é uma configuração futura.

## 4. Permissões editoriais
Pela matriz do PRD, Marketing tem `content.edit` (cria e edita). Aprovar (`content.approve`) e publicar (`content.publish`) ficam por padrão só com o superadmin ("Delegado" na matriz). Para delegar, basta conceder as permissões ao papel em `role_permissions`.

## 5. Campanhas sem versionamento formal
Documentos e Boi Conecta têm versões imutáveis e aprovação por versão. Campanhas são editáveis com auditoria de cada alteração; o versionamento de campanhas pode entrar junto com a automação da P8, se necessário.

## 6. Agendamento do Conecta
`pg_cron` executa a cada minuto `authz.publish_due_feed_posts()` (idempotente, `skip locked`), que efetiva os agendados e notifica uma única vez. Uma publicação que já está no ar só pode ser atualizada imediatamente: agendar uma substituição não é permitido nesta fase.
