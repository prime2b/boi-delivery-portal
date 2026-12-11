# P5 — Marketing Studio: plano e critérios de aceite

**Autorizada em 11/12/2026** ("inicie a fase P5"). Branch: `claude/p5`. A homologação só recebe a P5 depois da aprovação do gate. Resultado: `docs/p5/README.md`.

## Escopo (PRD FR-05, §6 Studio, §11 Studio)
1. **Brand Kit versionado** (`/admin/brand-kit`):
   - logotipos oficiais, cores, fontes permitidas, elementos e informações obrigatórias;
   - cada publicação cria uma versão imutável;
   - logotipos e informações obrigatórias entram por composição determinística do editor, nunca pelo modelo de IA.
2. **Templates oficiais** (`/admin/studio/templates`):
   - montados no próprio editor a partir de ativos oficiais, com versões imutáveis, formatos e audiência;
   - camadas travadas e campos editáveis explícitos: texto com limite de caracteres e linhas, imagem substituível ou não;
   - podem ser vinculados a uma campanha ("Abrir no Studio" na campanha).
3. **Editor** (`/portal/studio`):
   - camadas (imagem, texto, forma, logotipo, QR Code), arrastar e redimensionar, recorte por enquadramento, alinhamento, ordem, travas;
   - desfazer e refazer, upload de imagem, salvamento automático, duplicar projeto;
   - formatos 1080×1080, 1080×1350 e 1080×1920, mais dimensões configuráveis.
4. **Fluxos:**
   - usar template oficial;
   - criar imagem por briefing (objetivo, público, formato, texto, contexto regional);
   - editar imagem com IA;
   - continuar projeto.
5. **Template oficial livre:** o servidor compara a composição com a versão do template. Alteração só nos campos autorizados permite exportar na hora. Qualquer alteração fora deles converte o projeto em criação livre, que passa a exigir aprovação.
6. **Criação livre:**
   - fluxo: rascunho privado → envio para revisão → aprovado, ajustes pedidos ou rejeitado;
   - a aprovação referencia a versão imutável (hash da composição), e a exportação só sai dessa versão;
   - alteração material depois da aprovação volta o projeto para rascunho;
   - revogação impede novas exportações.
7. **Exportação no servidor:**
   - a Edge Function valida template ou aprovação e renderiza PNG/JPG a partir da composição salva, não da tela;
   - registra a exportação e entrega o arquivo por URL assinada curta;
   - a prévia de criação não aprovada leva a marca "RASCUNHO".
8. **IA visual (Nano Banana 3, `gemini-nano-banana-3`):**
   - geração e edição por adaptador no backend, com histórico e erros recuperáveis;
   - imagem gerada fica em Storage privado e entra como camada;
   - falha não cria arquivo nem camada;
   - remoção de fundo e edição por máscara só serão anunciadas depois de validadas com a conta real.
9. **Limites internos:** liga/desliga (desligado por padrão), modelo, preço por imagem, orçamento mensal com reserva atômica e gerações por usuário por dia. O portal mostra disponibilidade, sem saldo, créditos ou cobrança.
10. **Aprovações** (`/admin/studio/aprovacoes`): fila com prévia, decisão com nota, revogação, notificações ao autor e histórico de exportações.

## Decisões técnicas (ADR-0009)
- **Editor próprio em SVG**, em vez de Konva/Fabric. Um único módulo TypeScript converte a composição em SVG; o navegador mostra esse SVG e o servidor o rasteriza (resvg-wasm). A prévia e o arquivo exportado são idênticos.
- **Texto com quebra de linha explícita**, calculada pela largura dos glifos (tabelas geradas das fontes OFL Inter e Nunito) e com kerning desligado. Os dois lados quebram igual.
- **Provedor falso apenas em teste.** A geração real depende de chave Gemini e de autorização de custo, pois não há camada gratuita para modelos de imagem.

## Critérios de aceite (gate P5)
- [x] Usuário autorizado personaliza template oficial nos campos permitidos e exporta PNG/JPG gerado no servidor
- [x] Alteração fora dos campos permitidos converte em criação livre; o servidor recusa exportar sem aprovação (também por chamada direta)
- [x] Criação livre: envio, ajustes, aprovação e rejeição mudam o estado corretamente; exporta só a versão aprovada; edição depois da aprovação exige nova revisão; revogação bloqueia novas exportações
- [x] Projeto reabre preservando a composição; duplicar e desfazer/refazer funcionam
- [x] Falha do provedor de imagem é registrada e exibida, sem arquivo ou camada falsa; limites e orçamento respeitados
- [x] Acesso cruzado: projeto, ativo e exportação de outra franquia ou usuário inacessíveis por UI, API, SQL e Storage
- [x] Colaborador sem `studio.create` não cria projeto; franqueado não aprova nem edita template ou Brand Kit
- [ ] Geração e edição reais homologadas com Nano Banana 3 (depende da chave e da autorização de custo)
- [x] Responsivo (360 a 1440 px), axe sem violações, lint, typecheck, build e testes passando
- [ ] **Aprovação do responsável**


> Acrescentado em 11/12/2026 a pedido do responsável: **separação de imagem em camadas com IA** (ADR-0009, seção "Separação em camadas").
> Situação em 11/12/2026: ver `docs/p5/README.md`. Fora da entrega desta rodada (decisão no gate): camada de QR Code, dimensões personalizadas e briefing estruturado em campos (hoje é uma descrição livre).
