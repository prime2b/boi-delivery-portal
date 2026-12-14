# ADR-0016 — Contrato da franquia anexado ao cadastro

Data: 13/12/2026 · Status: aceita (pedido do responsável) · Escopo: assistente `/admin/franquias/nova`, ficha `/admin/franquias/:id`, migration `20261222100000_franchise_contracts.sql`.

## Decisão
- O assistente ganhou o campo "Arquivo do contrato" (PDF, Word .docx, PNG/JPG, até 50 MB). Franquia, territórios, convite, jornada **e contrato** saem de uma vez. O arquivo só sobe depois que a franquia é criada: se o envio falhar, a franquia continua criada, a tela de sucesso mostra o erro e oferece "Tentar de novo" (também dá para enviar na ficha).
- A ficha tem a seção "Contrato" com histórico de versões, download por URL assinada de 60 s e "Enviar nova versão". Versões antigas nunca são apagadas pelo cliente.
- Dados: tabela `franchise_contracts` (versão sequencial, caminho dentro de `{franchise_id}/`, tipo e tamanho validados, auditoria). Gravação só pela RPC `add_franchise_contract` (security definer, exige `network.manage` e objeto existente no bucket). Bucket privado `franchise-contracts`.
- **Acesso só de quem gerencia a rede (`network.manage`).** Titular e equipe da franquia não leem o contrato por aqui; se o jurídico quiser dar acesso ao titular, é uma decisão nova.
- O arquivo escolhido não entra no rascunho do assistente (não cabe no `sessionStorage`): ao recarregar a página é preciso anexar de novo.

## Testes
pgTAP `13_franchise_contracts.test.sql` (permissões, caminho, tipo, versões, titular sem acesso, auditoria) e E2E `p9-franquias.cjs` (tipo inválido recusado, upload no cadastro, download conferido byte a byte, bucket não público, nova versão na ficha).

## Leitura automática do contrato (adendo)
Ao anexar o contrato, o navegador lê o texto (PDF com texto selecionável ou Word .docx; `pdfjs-dist` e `@zip.js/zip.js`) e preenche **só os campos ainda vazios**: razão social, CNPJ (ignora o da franqueadora e valida os dígitos), e-mail, telefone, CEP, endereço, cidade/UF, data do contrato, nome do titular e o nome sugerido "Boi Delivery | Cidade". Regras simples e conferíveis, **sem IA e sem serviço externo**: o arquivo não sai da máquina para ser lido. Imagem digitalizada não tem OCR: o cadastro é preenchido à mão.
A franquia **não é criada sem a revisão humana**: a leitura pode errar, então o responsável confere nas etapas e confirma em "Criar franquia". Teste: `tests/unit/contrato-franquia.test.ts` e E2E com PDF fictício `tests/fixtures/contrato-franquia-teste.pdf`. Calibrar as regras com o contrato real (modelo oficial) é um passo pendente.

## Franquia em pessoa física: CPF do franqueado (adendo, 14/12/2026)
A franquia pode ser cadastrada no **CPF do franqueado**, sem CNPJ. O CPF é dado pessoal: fica na tabela `franchise_private` (migration `20261222110000_franchise_cpf.sql`), com RLS só para `network.manage`. Os membros da franquia leem a linha de `franchises`, mas **não** o CPF. Validação dos dígitos no banco (`authz.is_valid_cpf`) e na tela, e unicidade. A leitura do contrato pega o CPF só do bloco "Qualificação do franqueado" (nunca o RG nem o CPF de quem assinou no log do Clicksign) e usa o nome do franqueado como razão social quando não há CNPJ. A tabela não tem gatilho de auditoria, para o CPF não ser copiado para `audit_logs`. Testes: pgTAP `14_franchise_cpf.test.sql`, unitário e E2E.

## Imagem da franquia e selo de cadastrada (adendo, 14/12/2026)
O cadastro aceita uma **imagem da franquia** (logotipo ou foto; PNG, JPG ou WebP, até 5 MB), enviada ao bucket privado `franchise-logos` (migration `20261222120000_franchise_logo.sql`; caminho em `franchises.logo_path`, dentro de `{franchise_id}/`). Só quem gerencia a rede envia ou troca; quem enxerga a franquia (RLS) vê a imagem por URL assinada de 1 h. Sem imagem, continua o monograma com as iniciais. A tela de sucesso, a ficha e a lista mostram a imagem; a tela de sucesso e a ficha ganham o **selo de franquia cadastrada na rede** (ícone de verificado, com rótulo acessível). O selo indica apenas que o cadastro existe; não é uma verificação documental. Teste: pgTAP `15_franchise_logo.test.sql` e E2E `p9-franquias.cjs`.

## Ata de reunião em Documentos (adendo, 14/12/2026)
As reuniões com os franqueados são gravadas e a **ata** (PDF ou Word) é disponibilizada no portal como documento da categoria **"Ata de reunião"** (migration `20261223100000_ata_reuniao.sql`: categoria nova e `documents.meeting_date`). Ao criar um documento nessa categoria, o painel pede a data da reunião e com quem foi (uma franquia ou toda a rede) e já grava a audiência; o título é sugerido ("Ata de reunião – data – franquia") se ficar em branco. Depois, o fluxo é o de Documentos: enviar o arquivo, publicar (a audiência é notificada) e, se quiser, exigir confirmação de leitura. O franqueado vê só as atas da própria franquia (ou da rede) no filtro "Ata de reunião", com a data. **O sistema não transcreve nem resume a gravação**: a ata chega pronta, produzida por quem conduziu a reunião. Testes: pgTAP `16_ata_reuniao.test.sql` e E2E `p2.cjs`.
