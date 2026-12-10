# P2 — Conteúdo e relacionamento: plano e critérios de aceite

**Autorizada em 10/12/2026.** Branch: `claude/p2` (a homologação só recebe a P2 após aprovação do gate). Ambiente de desenvolvimento: Supabase local.

## Escopo (PRD FR-03, FR-04, FR-07, FR-08, FR-12)
1. **Documentos:** categorias; versões imutáveis com vigência; uma versão vigente por documento; audiência (rede, região, franquia, papel); confirmação de leitura por usuário e versão; download privado por URL assinada curta; validação de tipo e tamanho; favoritos; relatório de leituras.
2. **Central de Marketing (manual):** campanhas B2C, B2B e institucionais com descrição, objetivo, instruções, legendas, vigência, audiência e peças em Storage privado; favoritos; publicação manual.
3. **Boi Conecta:** feed oficial e unilateral. Rascunho → revisão → aprovação de versão imutável → publicação ou agendamento (America/Sao_Paulo); editar invalida a aprovação; fixação; leitura obrigatória com confirmação por versão; feed na home e página de detalhe; franqueado não publica (recusado no backend); relatório de leituras. Sem curtidas, comentários ou enquetes.
4. **Atendimento:** chamados com assunto, descrição, categoria, departamento, prioridade e anexos; estados (aberto, em atendimento, aguardando franqueado, resolvido, encerrado) com reabertura; timeline; notas internas invisíveis ao solicitante; atribuição; SLA por prioridade com prazos e alerta de atraso; satisfação após resolução.
5. **Notificações:** novo comunicado, leitura obrigatória, documento atualizado, nova campanha, resposta e mudança de status de chamado, novo chamado para a equipe do departamento.

## Decisões provisórias (registradas em ADR-0006)
- Varredura de malware: sem provedor contratado, arquivos ficam com `scan_status = not_configured`, o painel mostra esse estado e a integração fica preparada (o bloqueio até `clean` é ativado quando houver scanner).
- SLA em horas corridas até a rede definir horário útil e pausas.
- Chamados: cada solicitante vê os próprios chamados (privacidade padrão do PRD); a visibilidade para o titular fica configurável depois.
- Campanhas sem versionamento formal nesta fase (Documentos e Conecta têm versões imutáveis).

## Critérios de aceite (gate P2, PRD §10/§11) — resultado em `docs/p2/README.md`
- [x] Admin cadastra documento, publica versão vigente com audiência; usuário elegível abre, confirma leitura e baixa; outro franqueado não obtém o documento nem por URL/API/Storage
- [x] Nova versão substitui a vigente e pode exigir novo aceite; leitura é registrada por versão
- [x] Campanha publicada para uma região chega só a ela; rascunho e fora da vigência ficam invisíveis
- [x] Post do Conecta só aparece após aprovação + publicação, apenas para a audiência; edição invalida aprovação; agendamento respeita horário; franqueado não consegue criar post
- [x] Chamado completo: criar, atribuir, responder, nota interna invisível ao solicitante, resolver, avaliar; prazos de SLA e atraso visíveis; outro franqueado não vê o chamado
- [x] Notificações geradas uma vez por usuário elegível
- [x] Lint, typecheck, build e testes passando
