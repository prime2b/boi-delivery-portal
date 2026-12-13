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
