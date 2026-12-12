# P9 — Homologação: plano

Autorizada pelo responsável em 12/12/2026. Branch `claude/p9`. Gate do PRD (§10): zero defeitos críticos ou de alta severidade pendentes, fluxos essenciais aprovados e autorização explícita de lançamento.

## Levantamento inicial (12/12/2026)
- `npm audit`: 0 vulnerabilidades (produção e desenvolvimento).
- Supabase Advisors (homologação): segurança com 2 avisos INFO (`map_usage_events` e `opportunity_sightings` têm RLS sem política, de propósito: só o servidor acessa); desempenho com 97 chaves estrangeiras sem índice, 16 índices sem uso e 1 aviso de conexões do Auth (todos INFO).
- Lacunas do PRD ainda abertas no produto:
  - §6 Relatórios: indicadores reais de uso no painel (o item "Relatórios" ainda é página "em breve").
  - §6 Configurações: marca, integrações, segurança e preferências (página "em breve").
  - §4 Busca global no cabeçalho, limitada ao conteúdo autorizado.
  - FR-12 / §6 Notificações: preferências do usuário e histórico de entrega; e-mail transacional opcional.
  - §2 PWA instalável (proposta), sem cache de dados privados.

## Bloco A — Completar o que falta do PRD (sem custo)
1. **Relatórios** (`/admin/relatorios`): usuários ativos e ativação, leituras obrigatórias, downloads, cursos concluídos, chamados por status e SLA, aprovações pendentes, custo e falhas de IA (Boi IA, Studio, mapa, automação). Período selecionável, denominadores explícitos, "sem dados" quando não houver, escopo por permissão. Sem pedidos, receitas ou royalties.
2. **Configurações** (`/admin/configuracoes`): estado real de cada integração (configurada ou não, ligada ou desligada, sem expor chaves), política de senha e MFA, e links para as configurações que já existem em cada módulo.
3. **Busca global** no cabeçalho: documentos, campanhas, cursos, publicações e artigos, sempre pela RLS do usuário.
4. **Notificações:** preferências por tipo de evento (o que é obrigatório não pode ser desligado) e histórico de entrega no painel. E-mail transacional fica como canal "não configurado" até haver provedor autorizado.
5. **PWA:** manifesto e ícones para instalação; service worker sem cache de respostas da API nem de arquivos privados.

## Bloco B — Verificação de homologação
1. **Regressão completa:** pgTAP, unit, API e E2E P1 a P8 na base local zerada.
2. **Segurança:**
   - Revisão das alterações acumuladas (RLS em todas as tabelas expostas, grants de RPCs, funções `security definer`, Storage, segredos no git e no bundle, CSP e cabeçalhos).
   - Acesso cruzado de ponta a ponta na homologação com dados de teste removidos ao final.
   - Correção do que for Crítico ou Alto.
3. **Acessibilidade:** axe em todas as telas a 360, 768, 1024 e 1440 px; navegação só por teclado nos fluxos essenciais; checagem de nomes acessíveis para leitor de tela.
4. **Desempenho:** Lighthouse na homologação (LCP, CLS e TBT como substituto de INP em laboratório) nas páginas principais; índices nas chaves estrangeiras usadas em filtros.
5. **Custos:** relatório do consumo real de IA, mapa e infraestrutura na homologação e projeção para a rede, com os tetos configurados.
6. **Backup e restauração:** cópia da homologação (`pg_dump`) restaurada numa base local nova, conferida pela paridade e pelos testes; runbook de restauração e de rollback; proposta de RPO/RTO conforme o plano contratado.
7. **Documentação:** guia do administrador, guia do franqueado, runbook de operação (deploy, migrations, segredos, incidentes), mapa de dados pessoais para a análise LGPD da franqueadora e checklist de lançamento.

Classificação de defeitos: Crítica, Alta, Média e Baixa (PRD §11), registrada em `docs/p9/defeitos.md`.

## Bloco C — Depende do responsável (pedido de autorização separado)
- **Ambiente de produção** separado da homologação (novo projeto Supabase e site Netlify, com custo), domínio e SMTP de produção.
- **Piloto** com franquias e usuários reais, e o conteúdo oficial (documentos, campanhas, cursos, Brand Kit).
- **Serviços opcionais com custo:** antivírus de arquivos (ADR-0006), e-mail transacional, monitoramento de erros (Sentry ou equivalente), backup com recuperação pontual (PITR).
- **Decisões de política:** retenção de dados, RPO/RTO, quem aprova e publica (delegação), ligar automação e IA em produção.
- **Autorização explícita de lançamento.**

## Critérios de aceite
1. Nenhuma página "em breve" no painel nem no portal; todo botão faz o que diz.
2. Regressão completa verde; nenhum defeito Crítico ou Alto aberto em `docs/p9/defeitos.md`.
3. Acesso cruzado A/B sem vazamento por UI, API, Storage ou IA, também na homologação.
4. axe sem violações e sem rolagem horizontal nas telas testadas; fluxos essenciais operáveis por teclado.
5. Métricas de laboratório dentro das metas do PRD nas páginas principais, ou desvio documentado com plano.
6. Restauração de backup testada e documentada.
7. Documentação de operação e uso entregue.
