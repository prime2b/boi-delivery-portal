# Produção (autorizada em 12/12/2026: itens 1 a 3 do Bloco C)

| Item | Valor |
|---|---|
| Supabase | projeto `boi-delivery-portal-prod`, ref `khhjhhorzcmjbdzfbjsi`, sa-east-1 (São Paulo), organização Prime2B (Pro), compute Micro (≈ US$ 10/mês) |
| Front | Netlify, equipe "Prime2B Dev.", projeto `boi-delivery-portal`: https://boi-delivery-portal.netlify.app |
| Código publicado | commit `90dc739` (branch `claude/p9`: menu do painel e do portal, Boi IA com tom natural, cadastro de franquias completo; publicado em 13/12/2026), enviado por cópia limpa (`git archive`, sem arquivos locais ignorados) |
| Senha do banco | gerada aleatoriamente, não registrada no repositório; redefinir no painel se for necessária |

## Feito e verificado

- **Banco:** 29 migrations aplicadas (`scripts/cloud-migrate.mjs`); paridade de segurança local × produção **14/14**. Só dados de referência das migrations, sem seed nem dados de teste: 0 usuários, 0 franquias.
- **Módulos pagos desligados:** Boi IA, Studio, Mapa e a automação editorial (Conecta e Marketing) com `enabled = false`. Agendamentos ativos (publicar agendados, retenção do Boi IA e `editorial-tick`, que não faz nada enquanto a automação estiver desligada).
- **Auth:** cadastro público desligado; senha ≥ 10 com maiúscula, minúscula e número; MFA TOTP; modelos de convite e recuperação em pt-BR; `site_url` e redirects **só** para o domínio de produção (sem localhost).
- **Edge Functions:** as 9 funções publicadas; todas respondem 401 sem login. Secrets: `APP_SITE_URL`, `APP_ALLOWED_ORIGINS` e `EDITORIAL_WORKER_SECRET` (gerado na sessão, sem passar pelo chat); Vault com `editorial_worker_url` e `editorial_worker_secret`.
- **Front:** `/login`, `/portal` e `/convite` respondem 200; manifesto `application/manifest+json`; CSP, HSTS, X-Frame-Options DENY, nosniff, noindex. O bundle aponta só para o projeto de produção, sem chave secreta (a única ocorrência de `sb_secret_` é o código da biblioteca que reconhece o prefixo).
- **Negativas:** anônimo lendo `franchises` → permissão negada; cadastro público → 422.

## Pendências que dependem do responsável (feitas no painel, nunca pelo chat)

1. ~~**SMTP do Auth**~~ configurado pelo responsável no painel em 12/12/2026; conferido pela API (host, porta 465, usuário, remetente e nome iguais aos da homologação, senha definida, sem ser lida). Limite de envio: 30/hora. Falta um envio real (o convite do primeiro superadmin).
2. **Chaves dos provedores:**
   - `VITE_GOOGLE_MAPS_BROWSER_KEY`: copiada do Netlify da homologação para o de produção em 12/12/2026, com novo deploy. Verificado: a Maps JavaScript API carrega com a origem de produção. Se a chave tiver restrição por site no Google Cloud, ela já aceita os dois domínios; se não tiver, convém restringir aos dois.
   - `OPENAI_API_KEY`, `GEMINI_API_KEY` e `GOOGLE_MAPS_API_KEY`: não dá para copiar da homologação (a API devolve só o hash SHA-256). O responsável cadastrou as três em produção em 12/12/2026. Comparação de hashes, sem ler os valores: Gemini e Google Maps **idênticas** às da homologação (já validadas lá); OpenAI **diferente** (chave nova). Falta testar a conexão da OpenAI com "Testar conexões" em `/admin/configuracoes`, que exige o primeiro superadmin.
3. ~~**Primeiro superadmin**~~: convite enviado em 12/12/2026 para o e-mail indicado pelo responsável (`scripts/bootstrap-superadmin.mjs`), aceito pelo Auth via SMTP da Hostinger (primeiro envio real em produção). **Aceito em 13/12/2026**: vínculo de superadmin ativo e primeiro acesso feito (o envio real de e-mail pelo SMTP da Hostinger em produção está, portanto, comprovado). Depois disso, usar "Testar conexões" em `/admin/configuracoes` para validar a chave nova da OpenAI.
4. **Deploy contínuo (opcional):** ligar o repositório ao projeto `boi-delivery-portal` na Netlify, numa branch própria de produção. Hoje o deploy é manual, por cópia limpa.
5. **Domínio próprio (opcional):** se usar um subdomínio de boidelivery.com.br, atualizar `site_url`, redirects, `APP_SITE_URL`/`APP_ALLOWED_ORIGINS` e a restrição da chave do Maps.

## Backup em produção

- Backup diário físico incluído no plano. **PITR não contratado** (decisão do responsável, 12/12/2026; custaria US$ 100/mês ou mais, mais compute Small): perda máxima de até 24 horas.
- Restaurar backup é feito **pelo painel** (Database → Backups): a API de restauração não está disponível nesta organização.
- **Arquivos do Storage:** `scripts/storage-backup.mjs` copia todos os buckets de forma incremental, com manifesto. Testado localmente: 2 objetos em pastas aninhadas, segunda execução pulou os já copiados, conteúdo idêntico. Falta definir **onde** a cópia fica e **quem** a agenda (ex.: tarefa diária num servidor ou CI, com a chave secreta no cofre dele).
- **Teste de restauração na nuvem:** descartado pelo responsável em 13/12/2026 (ver `docs/p9/backup.md`).

## Rollback

- Front: Netlify → Deploys → publicar o deploy anterior (sem build).
- Funções: `supabase functions deploy <nome>` a partir do commit anterior.
- Banco: as migrations são aditivas. Em desastre, restaurar o backup diário (afeta o projeto inteiro).
- Módulos: desligar em `/admin/configuracoes` ou por SQL (ver `docs/runbook.md`).

## Decisões do Bloco C (13/12/2026)

| # | Decisão | Situação |
|---|---|---|
| 4 | Preço do Studio: **US$ 0,062 por imagem** | Gravado em produção (`studio_settings.price_per_image_usd`), com teto de US$ 30/mês. Studio **continua desligado** |
| 5 | Brand Kit: o responsável está criando e sobe depois | Pendente do responsável. Enquanto não houver versão publicada, o Studio (exportações) e as campanhas da automação ficam desligados |
| 6 | LGPD: decidida pela equipe técnica; encarregado: Administração Franquia Boi Delivery, adm@boidelivery.com.br | `docs/p9/lgpd.md` e página pública `/privacidade` (link no login). Revisão jurídica recomendada |
| 7 | Piloto: franquia **Boi Delivery \| Catanduva** (Catanduva/SP, já vendida); titular: **Rodrigo Bertucci** | Franquia cadastrada em produção em 13/12/2026 (sem titular, sem convite). **Não enviar convite por ora** (decisão do responsável); o e-mail do titular será necessário só nessa hora |
| 8 | Lançamento em **franqueado.boidelivery.com.br** | **Última etapa** (decisão do responsável): publicar no domínio oficial só depois de tudo mais pronto. Passos abaixo; o DNS está no Cloudflare e o registro ainda não existe |

### Colocar o portal em franqueado.boidelivery.com.br

O endereço será **https** (o http redireciona; o certificado é emitido pela Netlify).

1. **Netlify** → projeto `boi-delivery-portal` → Domain management → Add a domain: `franqueado.boidelivery.com.br` (https://app.netlify.com/projects/boi-delivery-portal/domain-management).
2. **Cloudflare** (os servidores de nomes de `boidelivery.com.br` são `demi` e `gannon.ns.cloudflare.com`): criar o registro **CNAME**, nome `franqueado`, destino `boi-delivery-portal.netlify.app`, com o proxy **desligado** (nuvem cinza, "somente DNS"), para a Netlify emitir o certificado.
3. Na Netlify, aguardar "HTTPS ativo" (alguns minutos) e ligar "Force HTTPS".
4. **Equipe técnica (depois do passo 3):** `site_url` e lista de redirecionamentos do Auth, `APP_SITE_URL` e `APP_ALLOWED_ORIGINS` (mantendo também o endereço `netlify.app` na transição) e novo deploy. O convite do superadmin já enviado continua válido no endereço antigo.
5. **Responsável:** no Google Cloud, adicionar `https://franqueado.boidelivery.com.br/*` às restrições de site da chave do mapa no navegador.
6. Conferir: login, convite, recuperação de senha e e-mail com o link no novo endereço.

### Ordem combinada (13/12/2026)

1. ~~Superadmin aceita o convite~~ (feito). Falta rodar "Testar conexões" em `/admin/configuracoes` (valida a chave nova da OpenAI, sem custo).
2. Brand Kit publicado pelo responsável.
3. ~~Revisão jurídica do aviso de privacidade~~ (confirmada pelo jurídico); contratos da OpenAI e do Google ainda pendentes.
4. Território de Catanduva definido e decisão de quais módulos ligar no piloto (hoje todos desligados: Boi IA, Studio, Mapa, automação editorial).
5. **Última etapa:** publicar no domínio oficial (passos acima), conferir login, convite e recuperação de senha no endereço novo e só então convidar o titular (Rodrigo Bertucci, precisa do e-mail).

## Dados de demonstração em Catanduva (13/12/2026)

A pedido do responsável, a franquia **Boi Delivery | Catanduva** recebeu dados **fictícios** para mostrar o sistema funcionando. Tudo vem marcado **[DEMO]** e foi criado pelos fluxos reais do sistema (funções de publicação, chamados, avaliação etc.), executados como usuários demo, de modo que notificações, auditoria e relatórios se comportam como no uso real. Nenhum serviço pago foi acionado (Boi IA, Studio, Mapa e automação continuam desligados e sem dados).

| Módulo | O que foi criado |
|---|---|
| Home | 1 banner publicado |
| Boi Conecta | 3 publicações (uma de leitura obrigatória) |
| Documentos | 3 PDFs publicados (um com leitura obrigatória; Camila e Marcos já leram) |
| Marketing | 2 campanhas com peça para download (uma B2C, uma B2B) |
| Boi Ensina | 1 curso com 3 aulas e avaliação de 4 questões; Marcos concluiu e tem certificado, Camila está em andamento |
| Onboarding | Jornada de 5 etapas atribuída ao responsável (2 etapas se concluem sozinhas, pela leitura do manual e pelo curso) |
| Atendimento | 3 chamados: aberto, aguardando franqueado e resolvido com avaliação 5 |
| Sugestões | 2 (uma recebida, uma em análise com resposta) |
| Notificações | Geradas pelos próprios fluxos |
| Território | Catanduva com centro e raio de 8 km provisórios (nota "[DEMO] área provisória") |

**Pessoas:** `Equipe Franqueadora (DEMO)` (ator das publicações; sem permissões e bloqueada depois), `Camila Souza (DEMO)` e `Marcos Lima (DEMO)` (equipe da franquia). Os e-mails são `@demo.invalid`, não recebem mensagens, e a senha é aleatória e descartada: **ninguém consegue entrar com eles**. O responsável recebeu um **vínculo temporário de titular** da franquia (marcado para remoção) para ver o portal como a franquia vê: no painel, "Ir ao portal".

**Remover tudo antes de convidar o titular real:**

```bash
NODE_USE_ENV_PROXY=1 node scripts/demo-catanduva.mjs --ref khhjhhorzcmjbdzfbjsi --franchise "Boi Delivery | Catanduva" --titular-email <e-mail do responsável> --remove            # simula e conta
NODE_USE_ENV_PROXY=1 node scripts/demo-catanduva.mjs --ref khhjhhorzcmjbdzfbjsi --franchise "Boi Delivery | Catanduva" --titular-email <e-mail do responsável> --remove --confirm  # remove
```

A remoção apaga o conteúdo [DEMO], os arquivos, os chamados e sugestões da franquia, as notificações do responsável e dos usuários demo, o vínculo temporário e os usuários demo. **Faça antes do lançamento**, para o titular real não ver dados fictícios nem as estatísticas de Relatórios misturarem demo e uso real. As entradas de auditoria da criação permanecem (mostram a equipe demo como autora).

## Módulos ligados em produção (13/12/2026, autorizado pelo responsável)

| Módulo | Estado | Configuração (igual à da homologação) |
|---|---|---|
| Mapa de Oportunidades | **Ligado** | US$ 0,035 por busca e US$ 0,02 por ficha; teto de US$ 2/dia e US$ 62/mês; 100 pedidos por pessoa por dia |
| Boi IA | **Ligado** | `gpt-5.4-mini`, US$ 0,75 por milhão de tokens de entrada e US$ 4,50 de saída, embeddings US$ 0,02; teto de US$ 30/mês; 40 mensagens por pessoa por dia |
| Marketing Studio | Desligado | Aguarda o Brand Kit (preço de US$ 0,062 por imagem já gravado) |
| Automação editorial (Conecta e Marketing) | Desligada | Exige autorização separada |

Conferido pela conta do titular: os dois módulos aparecem como ligados, com 0 usos no dia. As chamadas reais aos provedores (OpenAI e Google Places) só serão testadas no primeiro uso; "Testar conexões" em `/admin/configuracoes` valida as chaves da OpenAI e do Gemini sem custo.

**Boi IA, para responder com base nos documentos:** os 3 documentos de demonstração foram publicados por SQL e ainda não estão no índice. A indexação é feita pelo navegador de um administrador: `/admin/ia` → aba **Índice** → **Indexar pendentes**. Até lá o assistente responde que não encontrou fonte.

## Base de conhecimento do Boi IA: manuais oficiais (13/12/2026)

A pedido do responsável, os textos públicos de https://boidelivery.com.br/manuais e https://boidelivery.com.br/documentacao foram lidos (as páginas são montadas no navegador, então foram abertas com um navegador de verdade) e cadastrados como **3 artigos publicados** em `/admin/ia`, com audiência "toda a rede" e a fonte indicada no início de cada um:

| Artigo | Origem | Tamanho |
|---|---|---|
| Manual do Usuário Boi Delivery | /manuais, aba Usuário (20 seções) | 6.411 caracteres |
| Manual do Estabelecimento Boi Delivery | /manuais, aba Estabelecimento (19 seções) | 7.863 caracteres |
| Documentação Oficial do Boi Delivery (versão 1.0, jan/2026) | /documentacao (13 seções) | 11.052 caracteres |

**Falta indexar** (a indexação é feita pelo navegador de um administrador logado): `/admin/ia` → aba **Índice** → **Indexar pendentes**. Isso cobre os 3 artigos e os 3 documentos de demonstração (custo desprezível). Se os textos do site mudarem, é preciso reimportar.

### https://franquia.boidelivery.com.br/ (não importado)

É a **página de captação de novos franqueados** (formulário "Consultar minha região"), não o conteúdo operacional das franquias. O `robots.txt` do site diz "HOMOLOGAÇÃO", ou seja, ainda não foi lançado. Traz material comercial: investimento (R$ 49.900), royalties, fundo de marketing, faturamento projetado e prazo de retorno de 12 a 18 meses "segundo a COF". **Não foi cadastrado no Boi IA**: são números de venda, sujeitos à Circular de Oferta de Franquia e ao contrato, que o assistente poderia repetir a franqueados como fatos. O que existe e vale usar (COF, contrato, manuais operacionais, treinamento) não está nesse endereço.

## Todos os serviços ligados em produção (13/12/2026, autorizado pelo responsável)

| Serviço | Estado | Teto de gasto |
|---|---|---|
| Mapa de Oportunidades | Ligado | US$ 2/dia e US$ 62/mês |
| Boi IA | Ligado | US$ 30/mês |
| Marketing Studio | **Ligado** (US$ 0,062 por imagem; 20 imagens por pessoa por dia) | US$ 30/mês |
| Automação do Boi Conecta | **Ligada** (seg, qua e sex às 09:00 de Brasília; até 3 rascunhos por semana) | US$ 5/mês |
| Automação do Marketing | **Ligada** (ter e qui às 09:00; até 2 rascunhos por semana; público B2C) | US$ 5/mês |

Máximo pelos tetos: **US$ 132/mês** (62 + 30 + 30 + 5 + 5). Conferido por `platform_status()` como a conta do responsável.

**Como a automação se comporta:** só gera **rascunhos**, que ficam em revisão e exigem aprovação humana antes de qualquer publicação (sem autopublicação). A audiência padrão dos rascunhos é "toda a rede" e o revisor pode ajustá-la. A primeira execução é na **segunda-feira 14/12 às 09:00** (Boi Conecta) e na **terça 15/12 às 09:00** (Marketing); falhas aparecem na aba de automação de cada módulo, e há o botão "Gerar agora" para testar antes. As campanhas saem só com texto enquanto não houver templates oficiais publicados (que dependem do Brand Kit).

**Marketing Studio sem Brand Kit:** o serviço está ligado, mas só funciona de verdade quando houver uma versão **publicada** do Brand Kit (hoje há 1 versão em rascunho, 0 publicadas).

**Ponto de atenção (decisão do responsável, 13/12/2026: antivírus descartado):** a varredura de malware dos arquivos enviados continua `not_configured`, ou seja, os arquivos enviados não são verificados por antivírus. Risco aceito. As mitigações que existem continuam valendo: buckets privados, tipos de arquivo e tamanhos limitados por bucket, download só por URL assinada e por quem tem acesso ao conteúdo.

### Boi IA: indexação e primeiro uso (13/12/2026)

- Os 3 artigos dos manuais foram indexados pelo responsável: **27 trechos** (Documentação 12, Estabelecimento 8, Usuário 7), custo de US$ 0,0002. Continuam sem índice 6 fontes de demonstração (3 documentos e 3 aulas [DEMO]); são opcionais e saem na remoção dos dados demo.
- O Boi IA já respondeu em produção: 2 chamadas ao modelo `gpt-5.4-mini`, ambas com sucesso (a chave da OpenAI funciona), custo de US$ 0,0026. A resposta que usou fonte citou o "Manual do Estabelecimento Boi Delivery".

## Testes reais dos provedores em produção (13/12/2026, autorizados pelo responsável)

Executados com contas demo (`@demo.invalid`, sem login possível) para não usar a conta do responsável. Gasto total acumulado em produção até aqui, incluindo o uso do responsável: **Boi IA US$ 0,021 (16 perguntas), Mapa US$ 0,18 (6 chamadas), automação US$ 0,0035**.

| Serviço | Resultado |
|---|---|
| **Boi IA (OpenAI)** | Funciona. Responde com base nos manuais; **recusa inventar** o que não está nas fontes (royalty, repasse, preço de franquia); não vaza instruções; cumprimento e agradecimento têm resposta direta, sem custo |
| **Mapa (Google Places)** | Funciona. Busca por "açougue" no território de Catanduva devolveu 20 lugares reais; a ficha abriu com telefone, horário e avaliação. Custo conforme o configurado (US$ 0,035 a busca, US$ 0,02 a ficha) |
| **Automação do Boi Conecta** | Funciona. 1 rascunho gerado em ~10 s (US$ 0,0015), em **revisão**, com audiência e origem "IA"; nada publicado |
| **Automação do Marketing** | Funciona. 1 campanha gerada em ~10 s (US$ 0,002), em rascunho com revisão pendente, só com texto (sem templates) |
| **Marketing Studio (Gemini)** | **Não testável ainda**: exige Brand Kit publicado. A chave é a mesma da homologação, onde a geração real já foi validada (P5) |

Os 2 rascunhos de teste continuam nas filas de revisão (Boi Conecta e Marketing); podem ser rejeitados ou aproveitados. Texto gerado: correto, porém genérico e formal; a voz da automação é configurada à parte (campo "Tom" de cada automação).

### Boi IA: tom e fontes (decisão do responsável, 13/12/2026)

- **Tom:** natural, de colega, informal, com bom humor leve fora de assuntos sérios. Aplicado no prompt principal do assistente (`ai-chat`) e nas "Orientações adicionais" de `/admin/ia` (editáveis).
- **Fontes:** o PRD (linha 177) pedia citar documento, versão e página. **O responsável decidiu que não é necessário.** A tela do franqueado agora **não mostra** fontes nem marcadores `[n]`. O assistente continua marcando as fontes internamente e o registro da conversa as guarda: isso mantém a regra de responder só com fontes oficiais, a auditoria e a avaliação de qualidade em `/admin/ia`.
- Mensagem de "sem fonte" reescrita de forma natural; cumprimentos ("oi", "bom dia", "valeu") respondem direto, sem chamar o modelo.
- Verificação: API do Boi IA 15/15 (novo teste de cumprimento), E2E P4 13/13 (fontes escondidas na tela e registradas na conversa).

### Tom das automações editoriais (13/12/2026)

O texto gerado saía formal porque, sem "Tom" configurado, o worker usa o padrão "profissional, próximo e objetivo". Gravados em produção (campos **Tom** e **Orientações** de cada automação, editáveis na aba de automação de cada módulo):

- **Boi Conecta (para franqueados):** colega de rede, natural, frases curtas, título direto, bom humor leve só quando o assunto permite (nada de piada com dinheiro, contrato, reclamação ou segurança), sem jargão de escritório, sem inventar números, no máximo um emoji.
- **Marketing (para o consumidor final):** descontraído e apetitoso, de açougue de bairro; legenda de 2 a 4 frases com gancho e chamada curta; sem promessa de preço, desconto ou prazo; no máximo um emoji.

Teste (US$ 0,006): o rascunho do Conecta passou de "…identificar gargalos recorrentes e registrar aprendizados para apoiar os próximos ciclos" para "Fim de ano sem correria na operação… Pequenos cuidados agora poupam dor de cabeça depois"; a legenda da campanha passou a falar como gente ("Bora deixar a ceia, o almoço ou o churrasco prontos…"). A descrição interna da campanha ainda pode trazer deslizes de português: a revisão humana existe para isso.

Há 4 rascunhos de teste nas filas de revisão: 2 do primeiro teste (formais, podem ser rejeitados) e 2 deste (com o tom novo).

## Dados de demonstração removidos (13/12/2026, a pedido do responsável)

`scripts/demo-catanduva.mjs --remove --confirm` executado em produção. Conferido em seguida, no banco e no Storage:

- **Removidos:** 3 documentos, 2 campanhas, 3 publicações, 1 banner, 1 curso (com aulas, avaliação e o certificado), 1 jornada de onboarding, 3 chamados, 2 sugestões, o território provisório, 52 notificações, os 3 usuários demo (e as conversas de teste deles) e o vínculo temporário de titular do responsável. Arquivos dos buckets `documents`, `campaigns` e `banners`: 0 restantes. Nenhuma audiência órfã.
- **Mantido:** a franquia **Boi Delivery | Catanduva** (sem titular, sem território); o vínculo de superadmin do responsável (único usuário); os 3 artigos dos manuais e os 27 trechos indexados do Boi IA; o histórico de custo (20 registros do Boi IA, 6 do Mapa e as 4 tarefas da automação, que usam "SET NULL" e não dependem dos usuários demo); a trilha de auditoria; os **4 rascunhos de teste das automações** (2 no Boi Conecta e 2 no Marketing, nas filas de revisão), que não eram dados de demonstração e podem ser rejeitados no painel.
- **Efeito:** o responsável deixou de ter acesso ao portal da franquia (não tem mais vínculo com ela). O território de Catanduva precisa ser definido de novo (centro e raio reais) em `/admin/territorios` e vinculado à franquia antes de usar o Mapa.

## Cadastro de franquias completo publicado em produção (13/12/2026, autorizado pelo responsável)

- **Banco:** migrations `20261219100000_franquias_completas` (7 colunas cadastrais validadas, índice único de CNPJ, UF entre as 27, função `create_franchise`) e `20261219110000_editorial_janela_meia_noite` (correção da janela da automação editorial para horários após 21h). Paridade de segurança local × produção **14/14**. Dado existente intacto: 1 franquia (Boi Delivery | Catanduva).
- **Site:** commit `90dc739`; rotas `/admin/franquias`, `/admin/franquias/nova` e `/admin/franquias/:id` publicadas.
- **Verificado em produção:** `create_franchise` sem login responde 401; anônimo não lê `franchises`; o pacote aponta só para o banco de produção e não contém chave secreta.
- **Falta (do responsável):** completar a ficha da franquia de Catanduva (razão social, CNPJ, contato, endereço, contrato) em `/admin/franquias`, definir o território real e, no momento certo, convidar o titular.

## Itens descartados pelo responsável (13/12/2026)

| Item | Decisão | Risco que fica aceito |
|---|---|---|
| Rotinas automáticas de retenção da LGPD | Descartado | Dados além do prazo definido ficam guardados até pedido de exclusão (manual). Só o Boi IA expira sozinho (180 dias) |
| Antivírus nos arquivos enviados | Descartado | Arquivos enviados não passam por varredura de malware |
| Teste de restauração do backup na nuvem | Descartado | A restauração pelo painel do Supabase nunca foi ensaiada em nuvem (só localmente, com diferença zero). Em desastre, o tempo e o resultado da restauração são desconhecidos; perda de até 24 h (sem PITR) |
| Cópia agendada dos arquivos do Storage | Descartado | PDFs, imagens e anexos não têm cópia fora do Supabase; um incidente no Storage perderia esses arquivos. O script `scripts/storage-backup.mjs` continua no repositório para uso manual |

## Domínio de produção: portal.boidelivery.com.br (15/12/2026)
- Endereço oficial do portal: **https://portal.boidelivery.com.br** (CNAME `portal` → `boi-delivery-portal.netlify.app`, Cloudflare). O `franqueado.boidelivery.com.br` não foi usado: o Netlify bloqueava o domínio por estar o `boidelivery.com.br` (site principal, publicado pelo Bolt.new) em outro projeto; o `portal` foi liberado depois.
- Supabase de produção (aplicado com autorização do responsável): Auth `site_url` = `https://portal.boidelivery.com.br`; `uri_allow_list` = `https://portal.boidelivery.com.br/**` e `https://boi-delivery-portal.netlify.app/**` (transição); secrets `APP_SITE_URL` = domínio novo e `APP_ALLOWED_ORIGINS` = os dois endereços. CORS das funções conferido para os dois origens.
- Chave do mapa no navegador: restrição de sites com os dois endereços (feito pelo responsável).
- Pendente do responsável: "Always Use HTTPS" no Cloudflare; conferir login, convite e recuperação de senha no endereço novo e o mapa.
- Para desfazer: voltar `site_url`/`uri_allow_list` ao `netlify.app` e os dois secrets para o `netlify.app`.

## Chave do Google Maps: risco aceito (15/12/2026)
- Em produção existe **uma única chave** do Google Maps, usada no navegador (`VITE_GOOGLE_MAPS_BROWSER_KEY`, visível no código do site) e no servidor (`GOOGLE_MAPS_API_KEY`, função `places`). O ADR-0010 previa duas chaves; em produção ficou uma só.
- Restrição por **site** na chave única quebra a busca de lugares (o servidor não envia site de origem): erro "Provedor de lugares respondeu 403: Permission denied on the service". Sem a restrição, a busca e o mapa funcionam.
- Uma tentativa de restringir a chave só às APIs "Maps JavaScript API" e "Places API (New)" também parou o mapa (causa não confirmada; o código só chama `places.googleapis.com/v1` e a Maps JavaScript API). A chave voltou a ficar **sem restrições**.
- **Decisão do responsável:** manter assim por ora. **Risco:** a chave está pública no código do site e sem restrição, então qualquer pessoa pode usá-la e o custo cai no projeto. Mitigação sem mexer na chave: limite diário de consultas (cota) da Places API (New) e da Maps JavaScript API e alerta de orçamento no Google Cloud.
- Correção definitiva (não aplicada): duas chaves, a do navegador restrita a sites e à Maps JavaScript API; a do servidor sem restrição de aplicativo e restrita à Places API (New); depois apagar a antiga.
