# Instruções do projeto — Portal do Franqueado Boi Delivery

## Fonte de verdade
- Leia `docs/PRD.md` integralmente no início de cada fase; versão vigente inicial: 1.4.
- Leia também `docs/DESIGN_SYSTEM.md` e examine `references/logotipos/` e `references/marketing/` antes de propor qualquer interface. Use https://boidelivery.com.br/ como referência digital primária; valide CSS e fontes no navegador durante P0. Paleta complementar e fontes provisórias exigem aprovação.
- Consulte `docs/progress.md` e `docs/decisions/` se existirem. Se houver conflito com instruções anteriores, siga o PRD vigente e decisões explicitamente aprovadas.
- Responda em português do Brasil; código e nomes técnicos podem estar em inglês.

## Escopo imutável sem autorização
- 12 módulos: Home, Mapa de Oportunidades, Documentos, Marketing, Marketing Studio, Boi Ensina, Atendimento, Boi Conecta, Boi IA, Onboarding, Sugestões, Notificações; painel completo da franqueadora.
- Não recriar gestão operacional existente do Boi Delivery. Não construir Boi Content Engine, central de agentes, Central Comercial, clube de benefícios, agenda da rede, comunidade interativa, gamificação, rankings, carteira de créditos ou pagamentos.
- Boi Conecta: publicação somente pela franqueadora, feed na home, sem interação social.
- Automação editorial somente em Boi Conecta e Marketing: geração de rascunhos + revisão e aprovação humana antes de publicação. Sem autopublicação externa. Não ativar em produção sem autorização.
- Studio: Nano Banana 3 via backend, validar modelo e conta; templates oficiais livres apenas em campos permitidos; novas criações requerem aprovação antes da exportação externa. Sem créditos ou cobranças; limites internos administráveis.

## Processo obrigatório
1. Inspecione código, assets, git status, documentação e dependências antes de editar. Não sobrescreva mudanças do usuário.
2. Planeje uma fase de cada vez, registre tarefas e critérios de aceite. Comece por P0, sem implementar P1 até aprovação.
3. Solicite autorização antes de alterar design aprovado, usar infra paga, criar recursos externos, executar ação destrutiva, mudar configuração de produção ou fazer deploy. Não solicite chaves em chat; use mecanismo seguro de secrets.
4. Preserve checkpoints e migrations versionadas; evite reescritas amplas não justificadas. Atualize `docs/progress.md` e ADRs.
5. Rode lint, typecheck, build e testes pertinentes; informe resultados reais e pendências. Não invente dados, testes, integrações ou sucesso. Não declare tarefa concluída com botão falso ou mock em produção.
6. Apresente evidências, riscos, rollback e resumo para aprovação antes de avançar ao próximo gate.

## Engenharia e segurança
- Stack proposta no PRD: validar versões e docs oficiais antes de implementar. Supabase multi-tenant com RLS e autorização server-side, Storage privado, React/TypeScript, Netlify, adaptadores para provedores de IA/mapa/vídeo.
- Nunca expor service-role/segredos no front ou git. Não confiar em user_metadata para autorização; validar membership ativo e escopo. Testar acesso cruzado também via API, storage e RAG.
- Jobs persistentes, idempotência, retentativas limitadas, timeout, limite de custos, histórico e falhas visíveis. Nenhuma geração de IA pode aprovar sua própria saída.
- Design system premium com identidade oficial, responsividade, acessibilidade, feedback real e estados vazio/erro/loading. Não alterar logo/paleta oficiais sem aprovação.
- Mocks apenas em testes ou demos explicitamente rotuladas. Nenhum acesso pago ou deploy produtivo sem autorização.
