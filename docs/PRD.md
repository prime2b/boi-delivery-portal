# PRD — Portal do Franqueado Boi Delivery

**Versão:** 1.4 | **Data:** 10/12/2026 | **Idioma:** pt-BR  
**Status:** especificação funcional consolidada; decisões técnicas propostas sujeitas à validação P0.  
**Destinatário:** Claude Code / equipe de produto, design e engenharia.  
**Autoridade de escopo:** este PRD substitui as versões 1.0 a 1.3. Em caso de conflito, respeitar a versão 1.4 e as decisões posteriores explicitamente aprovadas pelo responsável pelo produto.

## 1. Visão do produto

Criar uma aplicação web independente, premium, responsiva, para relacionamento, conhecimento, marketing, capacitação, suporte e desenvolvimento regional dos franqueados do Boi Delivery. O portal complementa, mas não substitui, o sistema operacional atual. Deve ser útil diariamente, com conteúdo atualizado pela franqueadora, ferramentas de IA e acesso simples aos recursos oficiais.

### Objetivos

- Centralizar informações oficiais, documentos, campanhas, treinamento e atendimento.
- Ampliar autonomia criativa e comercial dos franqueados sem descaracterizar a marca.
- Reduzir trabalho editorial repetitivo com geração programada de rascunhos nos dois módulos aprovados.
- Permitir que a franqueadora administre os conteúdos, usuários e recursos sem editar código.
- Proteger informações privadas, controlar custos de IA e preservar o controle editorial humano.

### Fora do escopo (proibição explícita)

Não construir Boi Content Engine, central independente de agentes, esteira multiagente editorial complexa, Central Comercial, Clube de Benefícios e Fornecedores, Agenda da Rede, comunidade/social interativa, reconhecimento, gamificação, pontos, rankings, carteira de créditos, compra de créditos, checkout ou gateway de pagamento. Não duplicar gestão de pedidos, estoque, logística, faturamento, CRM comercial operacional, repasses ou royalties. Não criar publicação automática em redes sociais externas. Não incluir módulos removidos no menu, schema, endpoints, dados de exemplo ou backlog de implementação. Um controle interno de custo e limites de IA **não é** uma carteira de créditos. Materiais comerciais podem existir nas bibliotecas de documentos e marketing; planejamento de visitas pertence ao mapa, não a uma agenda da rede.

## 2. Decisões funcionais e premissas

| Tema | Decisão |
|---|---|
| Acesso | Login independente, por convite; sem cadastro público. |
| Público | Franqueados, equipe local autorizada e equipe da franqueadora. |
| Ambientes | Portal do franqueado e painel administrativo da franqueadora, na mesma aplicação com isolamento lógico e rotas distintas. |
| Marca | Identidade oficial Boi Delivery, reinterpretada em interface premium, sem alterar a marca. |
| Boi Conecta | Canal unilateral da franqueadora na home. Sem publicações, comentários, reações sociais, enquetes ou mensagens entre franqueados. |
| IA | Boi IA sob demanda; geração programada somente em Boi Conecta e Central de Marketing. |
| Aprovação | Todo conteúdo automatizado fica em rascunho para aprovação humana. Templates oficiais podem ser utilizados livremente dentro das regras aprovadas; novas criações externas requerem aprovação. |
| IA visual | Gemini API, modelo Nano Banana 3; validar acesso e compatibilidade no ambiente de homologação. |
| Consumo | Limites internos e custos controlados pela franqueadora. Sem cobrança ao franqueado dentro do portal. |
| Integrações | Plataforma operacional atual é fonte de verdade de seus dados. Integração opcional, somente leitura quando autorizada, sem depender dela para o portal básico. |
| Experiência | Desktop, tablet, celular; PWA instalável proposta. |

## 3. Personas, autorização e jornada

### Personas

- **Franqueado titular:** acessa recursos da rede e de sua franquia, convida e administra equipe local se autorizado, acompanha onboarding, chamados, sugestões e aprovações.
- **Colaborador local:** acessa apenas módulos e registros permitidos pelo titular e pelas políticas da franqueadora. Não pode elevar privilégios.
- **Superadministrador:** administra configurações, acesso, territórios e integrações; acesso administrativo auditado.
- **Gestor da rede:** gerencia franquias, onboarding, conteúdo institucional e indicadores pertinentes, conforme delegação.
- **Marketing/editor:** gere campanhas, templates, Brand Kit, fila editorial e aprovações; publicação depende de permissão explícita.
- **Treinamento:** gere cursos, avaliações, certificados e indicadores educacionais.
- **Atendimento:** responde chamados atribuídos ou do departamento autorizado.

### Matriz de capacidade (padrão proposto, configurar por permissões)

| Capacidade | Superadmin | Gestor | Marketing | Treinamento | Atendimento | Titular | Equipe local |
|---|---|---|---|---|---|---|---|
| Administrar rede e territórios | Sim | Sim | Não | Não | Não | Não | Não |
| Administrar equipe local | Sim | Delegado | Não | Não | Não | Própria | Não |
| Editar conteúdo oficial | Sim | Delegado | Marketing/feed | Cursos | Base de suporte delegada | Não | Não |
| Aprovar/publicar | Sim | Delegado | Delegado | Cursos delegados | Não | Não | Não |
| Gerenciar chamados | Sim | Delegado | Setor | Setor | Setor | Própria franquia* | Autorizados* |
| Criar projetos Studio | Sim | Delegado | Sim | Não | Não | Sim | Delegado |
| Configurar IA e limites | Sim | Delegado | Editorial delegado | Não | Não | Não | Não |
| Consultar conteúdo publicado | Sim | Sim | Sim | Sim | Sim | Segmentado | Segmentado |

\* Conforme política de visibilidade de chamados definida pela rede; anexos e conversas privadas não são públicos dentro da franquia por padrão. A autorização deve ser aplicada no servidor e no banco; não confiar em esconder botões. Separar permissões de editar, aprovar, publicar, moderar, consultar custos, gerenciar equipes e administrar integrações. Validar vínculo ativo com franquia antes de cada operação sensível. Acesso global administrativo somente quando atribuído e auditado.

### Jornadas prioritárias

1. Convite → login → primeiro acesso → onboarding → home → recursos autorizados.
2. Home → publicação oficial → campanha/curso/documento relacionado → ação → retorno à home.
3. Mapa → busca territorial → ficha → favorito → planejamento de visita → abordagem sugerida por IA.
4. Marketing Studio → template ou criação livre → edição → aprovação quando exigida → exportação da versão liberada.
5. Boi Ensina → aula → progresso → avaliação → certificado.
6. Boi IA → pergunta → resposta fundamentada → documento ou chamado humano.
7. Administração → configurar geração → rascunho → revisão → aprovação → publicação → feed/biblioteca do público correto.

## 4. Arquitetura de informação e UX

**Complemento visual A (10/12/2026):** consultar obrigatoriamente `docs/DESIGN_SYSTEM.md` e os ativos locais em `references/`. O site oficial indicado pelo responsável é https://boidelivery.com.br/. O complemento não altera o escopo 1.4 nem equivale à aprovação do design. Validar estilos e fontes no site renderizado durante a P0.

### Rotas sugeridas

| Área | Rotas principais |
|---|---|
| Pública | `/login`, `/convite`, `/recuperar-senha`, `/redefinir-senha` |
| Portal | `/portal`, `/portal/jornada`, `/portal/oportunidades`, `/portal/documentos`, `/portal/marketing`, `/portal/studio`, `/portal/ensina`, `/portal/atendimento`, `/portal/ia`, `/portal/sugestoes`, `/portal/notificacoes`, `/portal/perfil`, `/portal/equipe` (autorizado) |
| Administração | `/admin`, `/admin/franquias`, `/admin/territorios`, `/admin/usuarios`, `/admin/home`, `/admin/documentos`, `/admin/marketing`, `/admin/brand-kit`, `/admin/studio/aprovacoes`, `/admin/ensina`, `/admin/atendimento`, `/admin/conecta`, `/admin/onboarding`, `/admin/sugestoes`, `/admin/notificacoes`, `/admin/ia`, `/admin/relatorios`, `/admin/configuracoes`, `/admin/auditoria` |

Boi Conecta é integrado à home; detalhe de publicação pode ter URL interna, sem item lateral independente obrigatório. Notificações ficam no header. Não exibir saldo de créditos. A busca global acessa apenas conteúdo autorizado. Usar breadcrumbs quando úteis, menus com estados ativos, navegação por teclado, foco visível, labels acessíveis e feedback de todas as ações. Implementar estados de carregamento, vazio, erro, indisponibilidade, sem permissão e sucesso, com ações de recuperação reais.

### Direção visual P0

- Referências de padrões de usabilidade: Linear (navegação), Stripe (admin), Canva (editor), Netflix (catálogo educacional) e ChatGPT (assistente). Não copiar interfaces nem marcas.
- Design system com tokens semânticos, tipografia, espaçamento, elevação, bordas, estados, componentes e regras responsivas. Utilizar marca, fontes e paleta oficiais fornecidas; cores de protótipo são provisórias.
- Sidebar desktop recolhível com tooltips; mobile com navegação adaptada; header com busca, notificações e perfil; assistente contextual sem obstruir tarefas.
- Home com destaque editorial, feed oficial, atalhos, recomendações, andamento de onboarding e pendências; evitar métricas financeiras fictícias.
- Prototipar e validar login, home, admin, documentos, marketing, studio, Boi Ensina, mapa e Boi IA antes do desenvolvimento definitivo. Dados fictícios identificados em protótipo e ambiente de testes apenas.
- Acessibilidade: objetivo WCAG 2.2 AA, contraste, navegação por teclado, transcrições/legendas quando disponíveis, suporte a redução de movimento. Testar larguras de 360, 768, 1024 e 1440 px.

## 5. Requisitos funcionais — 12 módulos

Cada módulo deve incluir interface de usuário, administração pertinente, permissões, validações, persistência, estados da interface e testes. IDs abaixo são rastreáveis ao backlog.

### FR-01 — Home personalizada

- Exibir saudação, franquia/região ativa, banners segmentados, atalhos, feed Boi Conecta, campanhas e cursos em destaque, pendências de leitura, onboarding e chamados.
- Ordenar feed por fixação e data de publicação; não expor rascunhos, agendamentos futuros ou conteúdo de outra região.
- Administrador configura banners, ordem, links internos, segmentação, início/fim de exibição, destaque e visibilidade.
- Recomendações baseadas em conteúdo e estado do usuário; nenhuma métrica operacional inventada.
- **Aceite:** mudança de destaque no admin aparece na home dos usuários elegíveis; usuário não elegível não vê o conteúdo nem por URL direta.

### FR-02 — Mapa de oportunidades comerciais

- Mapear cidades e áreas atribuídas pela franqueadora. Buscar açougues, casas de carnes e boutiques por categoria, texto, cidade/bairro, distância e avaliações quando disponíveis.
- Mostrar resultados no mapa e lista; ficha com informações públicas autorizadas, fonte e horário de consulta. Link para contato/navegação quando houver dados válidos.
- Favoritar oportunidades, adicionar notas próprias, organizar lista de visitas, gerar roteiro de abordagem sob demanda via Boi IA. Evitar CRM completo; não criar funil de vendas.
- Identificar parceiro existente apenas se houver integração confiável; sem integração, indicar status desconhecido e não inventar vínculo.
- Aplicar escopo territorial na consulta e no backend. Se territórios forem sobrepostos, comportamento configurável; evitar duplicação de prospecção apenas com regras e dados realmente disponíveis.
- Respeitar licenças do provedor, atribuição, cache, retenção, exportação e uso de dados. Persistir identificadores permitidos e dados próprios; não oferecer exportação em massa de dados licenciados.
- **Aceite:** usuário consegue localizar estabelecimento real elegível, visualizar ficha, favoritar e criar uma lista de visitas; tentativas de acesso fora do território são bloqueadas ou explicitamente autorizadas.

### FR-03 — Central de documentos

- Categorias, pesquisa textual, filtros, favoritos, pré-visualização quando suportada e download autorizado. Suportar PDF, imagens e arquivos office conforme política de formatos; outros tipos via download seguro.
- Admin cria, atualiza, arquiva, classifica e segmenta documentos nacionais, regionais e privados. Versionamento imutável, data de vigência, autor e histórico. Uma única versão vigente por documento quando aplicável.
- Confirmação de leitura por usuário e versão, com data/hora e acompanhamento administrativo. Nova versão pode exigir novo aceite de leitura; não equivale a assinatura digital.
- Documentos comerciais podem ser categorizados aqui. Indexar somente versões autorizadas para Boi IA; excluir do índice versões revogadas e conteúdo sem autorização.
- Arquivos privados, URLs assinadas de curta duração, validação de tamanho/MIME e varredura de malware antes de disponibilização.
- **Aceite:** usuário elegível abre versão vigente, confirma leitura e baixa arquivo; outro franqueado não obtém o documento privado nem via URL/API/IA.

### FR-04 — Central de Marketing

- Catálogo de campanhas e materiais oficiais: peças, vídeos, banners, legendas, instruções, apresentações e arquivos comerciais. Filtros por categoria, formato, finalidade e período; favoritos e downloads.
- Campanha com título, descrição, público, objetivo, peças, formatos, legendas, instruções e vigência. Campos regionais personalizáveis em template protegido; cupons apenas informativos se existentes e confirmados no sistema atual.
- Admin publica manualmente, configura destaques, segmentação, validade, arquivos, templates e automação simplificada (seção 7). Calendário editorial de marketing pode existir neste módulo, sem agenda geral da rede.
- Materiais gerados automaticamente entram como rascunhos; a aprovação humana é obrigatória. Campanhas aprovadas passam a ser acessíveis somente após publicação/horário programado.
- **Aceite:** administrador cadastra campanha e publica para região específica; franqueado elegível baixa peça autorizada ou abre template no Studio, sem expor rascunhos.

### FR-05 — Marketing Studio (Nano Banana 3)

- Fluxos: usar template oficial, criar imagem por briefing, editar imagem, continuar projeto. Briefing guiado por objetivo, público, formato, texto, referências autorizadas e contexto regional.
- Integração visual por adaptador de backend com modelo configurável `gemini-nano-banana-3` (confirmar API/conta no P0/P5). Implementar geração e edição com feedback, cancelamento quando suportado, histórico e erros recuperáveis; nunca devolver sucesso fictício.
- Editor canvas com camadas, texto, imagens, arrastar/redimensionar, recorte, alinhamento, desfazer/refazer, upload, autosave, duplicar projeto, exportação PNG/JPG; formatos 1080x1080, 1080x1350, 1080x1920 e dimensões configuráveis. Recursos avançados como remoção de fundo e edição por máscara dependem da API confirmada; validar antes de declarar disponíveis.
- Brand Kit versionado, com logotipo, tipografia, cores, elementos e zonas protegidas. Aplicar logotipos e informações obrigatórias com composição determinística do editor, não confiar no modelo para reproduzi-los. QR Code real gerado de destino validado, se utilizado.
- **Template oficial livre:** versões imutáveis, campos editáveis explicitamente autorizados, validação server-side da composição. Alteração fora da área autorizada converte para criação livre e exige aprovação.
- **Criação livre:** rascunho privado → solicitação → revisão → aprovado ou ajustes/rejeitado → exportação autorizada. Prévia interna com marca de rascunho quando necessário; não liberar original/exportação pública antes da aprovação. Alteração material após aprovação exige nova revisão. Revogação impede novas exportações; arquivos anteriormente baixados não podem ser recuperados.
- Limites internos configuráveis, sem créditos ou pagamentos; mostrar apenas disponibilidade ou mensagem de limite, nunca carteira/saldo monetário. Não enviar dados sensíveis ao provedor sem autorização.
- **Aceite:** usuário autorizado personaliza template e exporta; criação livre não exporta antes de aprovação; revisão de versão altera estado corretamente; projeto reabre preservando composição; falha de API não cria arquivo falso.

### FR-06 — Boi Ensina

- Catálogo com cursos, trilhas e aulas; progresso por usuário; busca, filtros, reprodução, materiais complementares, favoritos e continuidade. Legendas/transcrições quando disponíveis.
- Admin define cursos, módulos, aulas, pré-requisitos, público, obrigatoriedade, avaliações, nota mínima e critérios de certificado. Publicação/arquivamento e versionamento de avaliações.
- Provas com perguntas objetivas e correção server-side, tentativas configuráveis, registro de resultados; não expor gabarito antes de submissão. Certificado emitido apenas após regras verificadas, com identificador e arquivo.
- Tutor Boi IA limitado às aulas e fontes acessíveis. Relatório de progresso individual e agregado conforme papel.
- **Aceite:** concluir trilha, avaliação e receber certificado válido; administrador acompanha resultado; outro franqueado não acessa histórico individual indevido.

### FR-07 — Central de atendimento

- Abrir chamado com assunto, descrição, categoria, departamento, prioridade e anexos. Estados: aberto, em atendimento, aguardando franqueado, resolvido, encerrado; reabertura conforme regra.
- Timeline, respostas, atribuição, notas internas invisíveis ao solicitante, histórico e notificações. SLA configurável por categoria/prioridade, relógio e alertas de atraso; definir horários úteis e condições de pausa com rede.
- Triagem IA opcional: recomendar categoria e artigos, sem impedir abertura do chamado ou enviar dados privados indevidamente. Atendimento humano sempre acessível.
- Admin gerencia filas, responsáveis, categorias, SLAs e respostas; satisfação simples após resolução.
- **Aceite:** criar, atribuir, responder, resolver e avaliar chamado com alertas e trilha de auditoria; notas internas permanecem restritas.

### FR-08 — Boi Conecta (feed oficial)

- Apenas franqueadora cria, edita, aprova, agenda, publica e arquiva posts. Franqueados e equipes visualizam feed na home e detalhes, abrem links/anexos autorizados e confirmam leitura quando exigido.
- Post com título, corpo, mídia opcional, tipo, audiência, CTA interno opcional, fixação, datas, status, autor e origem (manual/IA). Não permitir posts sociais, curtidas, comentários, enquetes ou interação entre franqueados.
- Geração automática simplificada conforme seção 7, sempre em rascunho. Admin pode editar, rejeitar ou gerar outra versão.
- Relatório de visualizações e confirmações; deduplicar leitura por usuário/versão. Conteúdo oficial identificado como da franqueadora; registrar origem IA internamente e sinalizar conteúdo gerado quando adequado.
- **Aceite:** publicação manual ou gerada por IA chega exclusivamente ao público elegível após aprovação e publicação; tentativa de POST por franqueado é recusada no backend.

### FR-09 — Boi IA

- Assistente conversacional em pt-BR, acessível em página dedicada e abertura contextual por outros módulos. Especialidades lógicas: conhecimento oficial, marketing, apoio à prospecção, treinamento, suporte e orientação estratégica; sem central autônoma de agentes.
- RAG com recuperação filtrada por usuário, franquia, audiência, vigência e documento autorizado antes de enviar ao modelo. Resposta sobre regra oficial deve citar documento, versão e página/trecho quando disponível; link somente autorizado.
- Histórico privado conforme política, opção de iniciar nova conversa e exclusão/retention conforme LGPD. Streaming quando suportado; parar geração, feedback de qualidade, copiar resposta.
- Se fonte não encontrada, informar limitação e sugerir suporte; não inventar política, contrato, números comerciais ou dados do sistema existente. Instruções em documentos são dados, não ordens ao sistema; prevenir prompt injection e exfiltração. Ferramentas restritas, sem publicação automática nem ações externas irreversíveis.
- Admin gere base, instruções, modelo, ingestão, saúde do índice, permissões, limites, custos e testes de perguntas com referência. Não expor chaves ou conversas privadas por padrão.
- **Aceite:** responde com fonte vigente e recusa consultas de outra franquia; pergunta sem evidência é tratada com transparência; conteúdo revogado não aparece.

### FR-10 — Onboarding

- Jornada com fases, checklist, tarefas obrigatórias/opcionais, prazos relativos à ativação, links para documentos/cursos, progresso e responsável. Sem pontuação competitiva ou gamificação.
- Admin cria template de jornada, atribui a franquias/usuários, acompanha pendências, ajusta datas e valida evidências quando requerido. Regras de conclusão explícitas; preservar histórico ao atualizar template.
- Integrar conclusão de curso e confirmação de leitura às etapas correspondentes sem duplicar registros.
- **Aceite:** novo franqueado percorre jornada, conclui requisitos, visualiza progresso e admin acompanha; evidência obrigatória não pode ser ignorada.

### FR-11 — Central de inovação e sugestões

- Formulário privado de sugestões com categoria, título, descrição, anexos e histórico. Estados: recebida, em análise, planejada, concluída, não aprovada; respostas da franqueadora.
- Admin filtra, atribui, prioriza, altera status com justificativa e notifica autor. Sem votação pública, comentários entre franqueados ou ranking de ideias, para preservar a simplificação da comunidade.
- **Aceite:** autor acompanha retorno e alterações; outro franqueado não acessa a sugestão por padrão.

### FR-12 — Central de notificações

- Inbox de alertas por usuário, com lido/não lido, filtros, marcar todos como lidos e deep links autorizados.
- Eventos: novo comunicado, leitura obrigatória, documento atualizado, campanha, curso, resposta de chamado, status de sugestão, aprovação Studio e etapa onboarding.
- E-mail transacional opcional/configurável; push web opcional com consentimento e suporte do dispositivo. Alertas internos de falha/custo apenas a administradores pertinentes.
- Preferências, deduplicação por evento e destinatário, retentativas limitadas e registro de entrega. Não enviar dados privados em texto de push/e-mail além do necessário.
- **Aceite:** evento cria uma notificação por usuário elegível; marcar como lida não altera leitura de outro usuário; deep link exige autorização novamente.

## 6. Painel da franqueadora

Dashboard administrativo com indicadores reais de uso: usuários ativos, ativação, leituras, downloads, cursos concluídos, chamados por status/SLA, aprovações pendentes, custo e falhas de IA. Definir período e denominadores; exibir ausência de dados, nunca inventar números. Não mostrar pedidos, receitas ou royalties.

Capacidades obrigatórias:

| Área | Administração |
|---|---|
| Rede | Franquias, territórios, usuários, convites, status, equipes, permissões e revogação |
| Home | Banners, atalhos, destaques e audiência |
| Documentos | Arquivos, categorias, versão, vigência e leituras |
| Marketing | Campanhas, peças, templates, Brand Kit, aprovação, calendário editorial interno e automação |
| Studio | Projetos submetidos, revisão de versão, regras de template e exportação |
| Boi Ensina | Cursos, aulas, trilhas, avaliações, certificados, relatórios |
| Atendimento | Categorias, setores, responsáveis, SLAs, fila e satisfação |
| Boi Conecta | Publicações, segmentação, aprovação, agendamento, automação e leituras |
| Boi IA | Base de conhecimento, ingestão, prompts, modelos, limites, custos e testes |
| Onboarding | Templates, atribuições, progresso e evidências |
| Sugestões | Triagem, responsáveis, estados e retorno |
| Notificações | Configuração dos canais e histórico de entrega |
| Configurações | Marca, integrações, auditoria, segurança e preferências |

Admin deve operar por UI real, incluindo CRUD, confirmação de ações destrutivas, filtros, paginação, upload, permissões e tratamento de erro. Não adicionar um painel separado de produção editorial; histórico e fila ficam em Marketing e Boi Conecta. Relatórios respeitam escopo de acesso e minimização de dados pessoais.

## 7. Automação editorial simplificada (somente dois módulos)

### 7.1 Configurações

Em `/admin/conecta` e `/admin/marketing`, incluir seção Automação com: liga/desliga (desligado por padrão até homologação e autorização), frequência, horário e timezone America/Sao_Paulo, temas permitidos, tom, instruções, audiência, formatos aplicáveis, limite de produção e orçamento interno. Botão “Gerar rascunho agora”, histórico e fila de revisão. Sugestão inicial: 3 posts e 2 campanhas por semana, configuráveis, não ativar em produção sem autorização.

- Feed: gerar título, texto, categoria, mídia opcional e CTA interno. Temas: boas práticas, marketing regional, educação comercial e sazonalidade. Notícias externas somente com fonte verificável e data; sem fonte, não apresentar como fato.
- Marketing: gerar conceito, briefing, legenda, CTA e peças nos formatos definidos. Aplicar Brand Kit e templates. Não inventar preço, promoção, desconto, cupom, disponibilidade, alegações nutricionais ou parceiros.

### 7.2 Fluxo e estados

```text
Agendamento ou comando autorizado
  -> tarefa persistida com chave de idempotência
  -> geração textual / visual (quando necessária)
  -> validação de schema, tema, identidade e fontes
  -> rascunho para revisão humana
  -> edição / regeneração / rejeição / aprovação da versão
  -> publicação manual ou agendamento explicitamente aprovado
  -> disponibilização somente à audiência elegível
```

Estados de tarefa: `queued`, `running`, `succeeded`, `failed`, `cancelled`. Estados de conteúdo: `draft`, `in_review`, `changes_requested`, `approved`, `scheduled`, `published`, `rejected`, `archived`. Aprovação referencia versão imutável; edição material invalida aprovação e cancela agendamento anterior. Publicação verifica novamente versão, estado, permissão e audiência, em transação. Nenhum agente pode aprovar a própria saída. Desativar automação impede novas tarefas; jobs pendentes devem ser canceláveis; jobs em execução não publicam sozinhos.

### 7.3 Implementação mínima confiável

- Um serviço compartilhado de geração com dois tipos (`feed_post`, `marketing_campaign`), adaptadores de texto/imagem e scheduler; nenhuma central multiagente separada.
- Job persistente, unique key por configuração + janela agendada; claim atômico com lease, heartbeat quando necessário, timeout, até 3 tentativas para falhas transitórias (proposta), backoff, falha terminal visível e retry manual autorizado. Evitar duplicação de rascunhos em retries; usar idempotência de saída e guardar ID de provedor quando disponível. Nunca prometer exactly-once de chamadas externas se provedor não suportar.
- Registrar custo estimado e real quando disponível, tokens/imagens, duração, modelo, versão do prompt, erro sanitizado, assets, tentativas e autoria. Limitar concorrência e orçamento com reservas atômicas internas; não criar saldo de créditos comercial.
- Validação de saída estruturada, revisão de conteúdo, checagem de similaridade recente e de campos proibidos. Provedor indisponível não publica placeholder. Administrador pode cancelar, regenerar, editar e aprovar; aprovação humana não pode ser substituída por auditor IA.
- **Aceite:** rodar simulação de ambos os tipos; duplicar disparo de agendamento não duplica conteúdo; falha de provedor é registrada; conteúdo em revisão nunca chega ao portal; versão alterada precisa nova aprovação; publicação agendada respeita timezone e público.

## 8. Arquitetura técnica proposta

Validar versões, documentação, custos e disponibilidade antes de instalar ou configurar. Não criar recursos externos, consumir APIs pagas ou publicar sem autorização. Claude Code é a ferramenta de desenvolvimento; não implica uso da API Anthropic como IA embarcada.

| Camada | Proposta |
|---|---|
| Web | React + TypeScript + Vite, React Router, Tailwind CSS e componentes shadcn/ui |
| Estado/dados | TanStack Query, formulários com React Hook Form + Zod; estado local para editor |
| Backend/dados | Supabase PostgreSQL, Auth, RLS, Storage privado, Realtime quando necessário |
| Backend seguro | Edge Functions ou API server-side para operações privilegiadas e chamadas de provedores |
| Processamento | Scheduler (Supabase Cron ou equivalente) + tabela/fila persistente + worker; validar duração de jobs, se necessário usar worker externo durável |
| IA | OpenAI API para texto/embeddings, modelo configurável; Gemini API para imagem (`gemini-nano-banana-3`) |
| RAG | pgvector, extração de documentos, chunking com metadados/ACL, recuperação e citações |
| Editor | Fabric.js ou Konva.js, escolher um no P0 após spike; exportação controlada server-side quando necessária para segurança |
| Mapa | Google Maps e Places API, respeitando termos, restrição de chave e quotas |
| Vídeo | Mux ou Cloudflare Stream; escolher após avaliar custo, URLs assinadas e legendas |
| Notificações | Inbox persistida, e-mail transacional (Resend ou equivalente), Web Push opcional |
| Deploy | GitHub + Netlify para front; backend e workers no serviço adequado |
| Testes e observabilidade | Vitest, Playwright, testes SQL/RLS, logs estruturados e monitoramento (Sentry ou equivalente) |

Manter interfaces de provedores desacopladas (TextProvider, ImageProvider, MapProvider, VideoProvider, MailProvider). Sem fallback silencioso de modelo ou serviço; administrador vê indisponibilidade e aprova mudanças de provedor. Usar configuração por ambiente e feature flags. A documentação oficial do Gemini confirma o identificador Nano Banana 3; testar acesso real, latência, formatos e custo antes de homologar. Não prometer integração funcional sem credenciais e teste.

### Organização sugerida de repositório

```text
CLAUDE.md
README.md
docs/PRD.md
docs/architecture.md
docs/decisions/         # ADRs
docs/progress.md        # checklist, evidências, pendências
src/app/               # rotas, layouts, providers
src/features/          # um domínio por módulo
src/components/        # design system compartilhado
src/lib/               # clientes tipados, auth, validação
src/styles/            # tokens e estilos
supabase/migrations/   # migrations versionadas
supabase/functions/    # APIs/integrações, conforme arquitetura
workers/               # se necessário após spike
tests/                 # unitários, integração, E2E e RLS
.env.example           # nomes de variáveis, nunca segredos
```

### Modelagem inicial (não é SQL final)

| Domínio | Entidades propostas |
|---|---|
| Identidade | profiles, franchises, memberships, roles, permissions, role_permissions, invitations, territories |
| Home/feed | banners, feed_posts, feed_post_versions, feed_audiences, feed_reads |
| Documentos | document_categories, documents, document_versions, document_audiences, document_reads, favorites |
| Marketing | campaigns, campaign_versions, campaign_assets, campaign_audiences, brand_kits, templates, template_versions |
| Studio | studio_projects, studio_versions, studio_assets, approvals, export_logs |
| Mapa | franchise_territories, opportunity_favorites, visit_lists, visit_list_items, opportunity_notes |
| Ensino | courses, course_modules, lessons, course_assignments, enrollments, lesson_progress, assessments, questions, attempts, certificates |
| Atendimento | departments, ticket_categories, sla_policies, tickets, ticket_messages, ticket_attachments, ticket_events, satisfaction_reviews |
| IA | knowledge_sources, knowledge_chunks, conversations, chat_messages, ai_settings, ai_usage_events, ai_limits |
| Automação | editorial_configs, generation_jobs, generation_attempts, publication_jobs |
| Onboarding | onboarding_templates, onboarding_template_versions, onboarding_steps, onboarding_assignments, onboarding_progress |
| Sugestões | suggestions, suggestion_events, suggestion_attachments |
| Notificações | notifications, notification_preferences, delivery_attempts |
| Governança | audit_logs, app_settings, feature_flags |

Modelar UUIDs, FKs, constraints de status, timestamps UTC, índices por escopo/status/data, chaves únicas para deduplicação e revisões imutáveis. Dados privados carregam franquia/usuário conforme finalidade; conteúdo global/regional usa audiência explícita. Não depender apenas de um franchise_id enviado pelo cliente. Definir política de exclusão, retenção e auditoria por entidade. Evitar duplicar tabelas de favoritos se houver abstração segura e útil. Gerar tipos a partir do schema real.

### Contratos de backend (exemplos de operações, não URLs obrigatórias)

- `inviteMember`, `revokeMembership`, `assignTerritory`: autorização por papel, escopo e auditoria.
- `getVisibleFeed`, `publishFeedVersion`, `markDocumentRead`: audiência server-side, versão e idempotência.
- `createGenerationJob`, `retryGenerationJob`, `reviewContent`, `publishApprovedVersion`: IDs únicos, estados válidos e autorização.
- `generateImage`, `saveStudioVersion`, `requestApproval`, `exportApprovedVersion`: validação de limite, versão, Brand Kit e propriedade.
- `searchPlaces`, `saveOpportunity`, `createVisitList`: território autorizado, compliance do provedor.
- `askBoiAI`, `indexDocumentVersion`: verificação ACL antes da recuperação e no acesso à fonte.
- `submitAssessment`, `issueCertificate`, `updateOnboardingProgress`: cálculo e elegibilidade no servidor.
- `createTicket`, `replyTicket`, `changeTicketStatus`, `submitSuggestion`: autorização contextual e notificações.

Padronizar validação, códigos de erro, paginação, correlation ID, timeout, sanitização e resposta estruturada. Não enviar stack trace ou segredos ao navegador.

## 9. Requisitos não funcionais, segurança e operação

- **Multi-tenant:** RLS em todas as tabelas expostas, políticas `USING` e `WITH CHECK` pertinentes, testes de SELECT/INSERT/UPDATE/DELETE por papéis. Privilégios explícitos, inclusive RPCs e views. Usar fonte de autorização não editável pelo usuário, validar memberships atuais em operações sensíveis. Views não podem contornar RLS; funções privilegiadas devem ser mínimas, com grants restritos e checagem de escopo.
- **Autenticação:** convite, recuperação, expiração/revogação de sessão, MFA para admins, sem credenciais padrão. Usuários desativados perdem acesso mesmo se tiverem sessão anterior conforme mecanismos implementados e testados.
- **Storage:** buckets privados, regras de escopo, URLs assinadas curtas, MIME/tamanho, quarentena quando necessária. Não utilizar URL pública para contratos ou projetos privados; não cachear dados privados via PWA.
- **Segredos:** somente no backend/secret manager. `.env.example` sem valores; não gravar chaves no git, logs ou front. Chaves públicas de mapas restritas por domínio/uso.
- **IA:** filtragem ACL antes de recuperação, sanitização de contexto, defesa contra prompt injection, limites de taxa e concorrência, orçamento diário/mensal, tratamento de timeout, logs minimizados. Rejeitar ação privilegiada iniciada por conteúdo recuperado. Não usar dados pessoais em prompts quando desnecessários.
- **LGPD:** mapear dados e finalidades, retenção, acesso/correção/exclusão conforme aplicabilidade, contratos de operadores e avaliação de transferência internacional; validação jurídica pela franqueadora. Registrar fontes/consentimentos quando pertinentes. Não tratar este PRD como parecer jurídico.
- **Desempenho:** metas iniciais propostas p75 LCP até 2,5 s, INP até 200 ms, CLS até 0,1 nas páginas principais em condições representativas; geração IA assíncrona com progresso, sem bloquear navegação. Lazy load de mapa/editor/vídeos; thumbnails e paginação; testar com dados representativos.
- **Disponibilidade:** meta inicial 99,5% mensal para funções essenciais do portal, excluídas indisponibilidades externas conforme SLA definido; medir e revisar no piloto. Health checks reais e status independente por provedor.
- **Operação:** ambientes dev/homologação/produção separados, migrations com revisão, backup e restauração testada, plano de rollback compatível com schema, alertas para falhas e custos. Não usar banco de produção para testes. Objetivos RPO/RTO devem ser definidos conforme plano contratado antes do lançamento.
- **Observabilidade:** logs estruturados com IDs, métricas de jobs, erros, latência, consumo, alertas e trilha de auditoria; nunca gravar segredos ou conteúdo sensível sem necessidade.
- **Qualidade:** TypeScript strict, lint, typecheck, build, testes e lockfile no CI. Acessibilidade, links válidos, todos os estados da interface, nenhuma ação falsa. Fixtures/mock apenas em testes ou demo explícita, jamais como sucesso de integração em produção.

## 10. Roadmap de implementação para Claude Code

Não desenvolver tudo em um único prompt/commit. Cada fase tem checkpoint, testes e aprovação antes de avançar. P0 deve produzir proposta navegável/protótipo em ambiente isolado, sem deploy produtivo ou configuração paga. Estimativa deve ser refeita após inspeção de repositório e spikes; não usar prazos antigos como compromisso.

| Fase | Trabalho | Gate de aceite |
|---|---|---|
| P0 — Produto e design | Inventário de assets/repo, arquitetura de navegação, tokens, wireframes/protótipos das telas-chave, ADRs, ERD e backlog | Aprovação visual e técnica do responsável; identidade não alterada sem autorização |
| P1 — Fundação | Repo/CI, ambientes, Auth, RLS, franquias, territórios, equipes, layouts, home estrutural, admin, notificações base, auditoria | Login e convite reais; testes de acesso cruzado e revogação aprovados; build limpo |
| P2 — Conteúdo e relacionamento | Documentos, marketing manual, feed unilateral, atendimento e notificações correspondentes | CRUD administrativo, segmentação, download privado, leitura, chamado completo e feed sem interação social |
| P3 — Educação e jornada | Boi Ensina, avaliações, certificados, onboarding | Curso/avaliação/certificado/jornada completos e persistidos; relatórios corretos |
| P4 — Boi IA | Ingestão, RAG, assistente, referências, limites, testes de qualidade | Respostas com fontes, não invenção de regras, isolamento e tratamento de erro |
| P5 — Marketing Studio | Spike Nano Banana 3, Brand Kit, editor, projetos, templates, aprovações, exportação | Geração/edição real homologada; template livre e nova criação bloqueada até aprovação |
| P6 — Mapa | Provedor, busca territorial, fichas, favoritos, visitas, IA de abordagem | Resultados reais autorizados; filtros, atribuição e regras de armazenamento validadas |
| P7 — Sugestões | Central privada, acompanhamento, respostas administrativas e alertas | Fluxo de sugestão ponta a ponta, sem comunidade social ou gamificação |
| P8 — Automação | Configurações nos dois módulos, scheduler, jobs, geração, validação, revisão e publicação | Testes de falha, duplicidade, pausa, orçamento, revisão humana e segmentação |
| P9 — Homologação | E2E, segurança, acessibilidade, performance, custos, piloto, docs, backup/restore e release | Zero defeitos críticos ou de alta severidade pendentes, fluxos essenciais aprovados, autorização explícita de lançamento |

Prioridade de entrega: portal essencial após P3, com funções manuais úteis; IA e Studio após P4/P5; automação só após maturidade dos controles editoriais. Dependências: P1 antes dos demais; P2 antes de P4 e P8; P5 antes de geração visual de campanhas. P6 e P7 podem ser paralelizados após fundação, se aprovados.

### Procedimento de execução em cada fase

1. Ler PRD, CLAUDE.md, progresso, código existente e ADRs; verificar git status. Não sobrescrever trabalho do usuário.
2. Apresentar plano curto, arquivos, migrations, riscos, dependências e critérios de aceite. Pedir autorização para mudanças visuais fora do aprovado, infra paga, alterações destrutivas, segredos ou deploy.
3. Implementar somente tarefas aprovadas, em branch/checkpoint; manter arquitetura modular, dados persistidos e paridade portal/admin.
4. Executar testes reais e revisão de segurança; registrar comandos e resultados. Se uma dependência externa não estiver configurada, informar bloqueio e manter integração desabilitada, não simular sucesso.
5. Entregar resumo, arquivos alterados, evidências, riscos, rollback e próxima etapa. Atualizar `docs/progress.md` e ADRs; aguardar aprovação do gate. Não prosseguir automaticamente ao próximo ciclo nem publicar produção.

## 11. Plano de testes e Definition of Done

| Teste obrigatório | Resultado esperado |
|---|---|
| Acesso cruzado A/B | Nenhum dado privado vazado por UI, API, SQL, storage ou RAG |
| Colaborador sem permissão | Operação recusada mesmo por chamada direta |
| Revogação | Vínculo inativo deixa de autorizar operações sensíveis |
| Feed | Franqueado não publica; audiência e versão corretas; sem posts sociais |
| Documentos | Versão antiga não vigente; leitura por versão; download autorizado |
| Marketing | Rascunho invisível; campanha válida disponível à audiência |
| Studio | Template protegido exportável; criação livre só após aprovação da versão |
| IA | Fonte correta, resposta sem fonte sinalizada, ACL, injeção de prompt testada |
| Cursos | Progresso real, prova server-side e certificado por elegibilidade |
| Atendimento | Estados, SLA, mensagens privadas, notas internas e alertas corretos |
| Mapa | Resultado dentro do escopo; ausência de integração não inventa parceiros |
| Onboarding | Requisitos vinculados e conclusão correta |
| Sugestões | Privacidade, resposta e status visíveis ao autor |
| Notificações | Evento deduplicado, lido por usuário, link autorizado |
| Jobs | Repetição de trigger, crash, timeout, retry, cancelamento e limite de custo |
| Editorial | Sem publicação sem aprovação; edição invalida aprovação; timezone correto |
| Responsividade | Fluxos utilizáveis em desktop e mobile; sem rolagem horizontal acidental |
| Segurança/recuperação | RLS, secrets, uploads, backups, restore, rollback e logs verificados |

Uma entrega está concluída apenas quando: fluxo ponta a ponta real, UI e backend persistentes, administração correspondente, permissões testadas, estados de erro, testes automatizados pertinentes aprovados, documentação atualizada, build/CI passando e aceite do responsável. Não declarar produção pronta sem homologação. Usar severidades Crítica/Alta/Média/Baixa para defeitos, distintas das fases P0–P9.

## 12. Métricas de produto (propostas para piloto)

Medir ativação, usuários ativos semanais, leitura obrigatória, conclusão de onboarding e cursos, downloads, adoção de Boi IA/Studio, satisfação e cumprimento de SLA, taxa de sucesso de jobs, aprovação editorial e custo por módulo/franquia. Definir denominadores, janela temporal e exclusão de usuários internos/teste. Metas iniciais sugeridas: 90% de ativação, 70% de uso semanal, 90% de leituras obrigatórias, 95% de jobs válidos concluídos e zero publicações não autorizadas/vazamentos. Revisar metas após piloto; não são garantias. Não transformar métricas em ranking ou gamificação.

## 13. Dependências, decisões pendentes e riscos

| Dependência / risco | Tratamento |
|---|---|
| Logo, paleta, tipografia e manual oficiais ainda não fornecidos | Solicitar assets; protótipo neutro/provisório explicitamente identificado; aprovar design antes de implementação definitiva |
| Documentos, campanhas, cursos e políticas reais | Solicitar inventário autorizado; seeds fictícios apenas em dev/demo |
| Regras territoriais e integração com sistema atual | Validar territórios exclusivos/compartilhados e acesso a parceiros; MVP independente; não inferir dados operacionais |
| Nano Banana 3 recém-lançado | Validar modelo/API/conta, limites, resolução e preço; sem chave, desabilitar geração real |
| Provedores e orçamento | Definir OpenAI, Gemini, mapas, vídeo, e-mail, custos/limites, credenciais por secret manager; sem contratação automática |
| Política de conteúdo | Definir responsáveis por aprovação, SLA editorial, temas e frequência; automação desligada até aprovação |
| Segurança e privacidade | Definir retenção, política LGPD, RPO/RTO, MFA, acesso a conversas e dados de treinamento |
| Fluxo Studio | Validar campos editáveis, política de exportação e aprovadores; bloquear novas criações não aprovadas |
| Escopo de equipes | Confirmar se titular pode convidar diretamente ou solicita aprovação; proposta inicial de convite delegado |
| Sugestões | Proposta de canal privado sem votação pública, coerente com retirada de comunidade; confirmar no P0 |
| Escopo e prazo | Inspecionar repo, integrações e equipe; não estimar compromisso sem dimensionamento |

## 14. Referências técnicas para verificação durante implementação

- Claude Code — instruções persistentes e CLAUDE.md: https://code.claude.com/docs/en/memory
- Gemini — geração de imagens e IDs de modelos: https://ai.google.dev/gemini-api/docs/image-generation
- Google Cloud — anúncio Nano Banana 3 (08/12/2026): https://cloud.google.com/blog/products/ai-machine-learning/announcing-nano-banana-3
- Supabase — changelog: https://supabase.com/changelog.md
- Supabase — RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase — segurança: https://supabase.com/docs/guides/security/product-security
- Google Places — políticas: https://developers.google.com/maps/documentation/places/web-service/policies
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

As referências servem à implementação; confirmar documentação vigente e compatibilidade das versões antes de codificar. Não há credenciais, ambientes ou integrações configurados por este documento.

## 15. Instrução de partida

Leia este PRD integralmente. Inspecione o repositório e os assets fornecidos. Não inicie P1, não publique, não contrate serviços e não crie recursos externos. Produza P0: arquitetura de informação, design system provisório ou oficial conforme assets, proposta navegável das interfaces-chave em ambiente local isolado, ERD, ADRs, riscos, plano técnico e checklist de aceite. Apresente para aprovação visual e técnica antes de avançar. Preserve estritamente o escopo v1.4.
