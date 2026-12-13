# ADR-0013 — Cadastro de franquias completo, em passos, com criação atômica

Data: 13/12/2026 · Status: aceita (pedido do responsável) · Escopo: tela `/admin/franquias`, nova rota `/admin/franquias/nova` e ficha `/admin/franquias/:id`.

## Problema
"Nova franquia" era uma janela com 6 campos (nome, cidade, UF digitada, região, status, ativação). Faltavam dados cadastrais (razão social, CNPJ, contato, contrato), o território, o convite do titular e a jornada de implantação, que obrigavam a passar por outras 3 telas; não havia validação de CNPJ, de UF nem de nome repetido; e depois de criada não existia uma ficha da franquia.

## Decisão
1. **Assistente em 4 etapas** (Identificação → Localização e território → Ativação e titular → Revisão), com a **ficha viva** ao lado (monograma, dados formatados e um medidor de completude) que se monta enquanto se preenche. Só nome, cidade e UF são obrigatórios; o resto é opcional e a ficha mostra o que falta.
2. **Dados cadastrais novos** em `franchises`: razão social, CNPJ, e-mail e telefone de contato, CEP, endereço e data do contrato. Validados **no banco** (CNPJ com dígitos verificadores e único; telefone, CEP e e-mail com formato; UF entre as 27) e repetidos na tela com máscaras. A tela normaliza (só dígitos) antes de enviar.
3. **Criação atômica** pela função `public.create_franchise(dados, territórios)` (executa com os direitos de quem chama, RLS valendo): grava a franquia e vincula/cria os territórios na mesma transação; se qualquer parte falhar, nada fica gravado. Recusa nome repetido, CNPJ repetido e território com dono exclusivo (a menos que se marque "compartilhar", caso em que o dono atual também passa a compartilhar, regra que o Mapa usa para avisar sobreposição).
4. **Convite do titular e jornada** são passos opcionais depois da criação, executados em sequência com resultado por passo; se o e-mail falhar, a franquia continua criada e há "Tentar de novo". O convite avisa que **um e-mail real será enviado**.
5. **Rascunho** guardado só na aba do navegador (`sessionStorage`), restaurado ao recarregar e apagado ao concluir.
6. **Ficha da franquia** (`/admin/franquias/:id`): dados, edição com as mesmas seções, territórios, equipe (com convite do titular), jornada e situação (suspender, reativar, encerrar, sempre com confirmação).
7. **Lista** com indicadores (total, sem titular, sem território, regiões), busca, filtros e titular por linha.
8. **Identidade:** só tokens do Design System (marca, cores e as fontes Nunito e Inter já aprovadas); o "premium" vem de composição, profundidade, ritmo e movimento (que respeita "reduzir movimento").

## Alternativas descartadas
- *Janela única mais longa:* continua sem espaço para território, titular e revisão.
- *Criar franquia, depois território e convite em chamadas separadas do navegador:* deixa registros pela metade quando uma falha; por isso a função atômica.
- *Buscar endereço pelo CEP em serviço externo:* adiciona um provedor e dados pessoais saindo do portal sem necessidade.

## Privacidade (LGPD)
Os novos campos são dados da empresa; CNPJ de empresário individual pode ser dado pessoal. Ficam visíveis à equipe da franqueadora e aos membros **da própria franquia** (a regra de linha já existente); nenhuma outra franquia os enxerga (teste de isolamento no pgTAP). Ver `docs/p9/lgpd.md`.

## Verificação
pgTAP `10_franquias` (37 testes: CNPJ, formatos, atomicidade, permissões, isolamento, auditoria); unit `franquias.test.ts`; E2E `p9-franquias.cjs` (14 passos, axe 0 em 11 telas, 390 px sem rolagem horizontal).

## Rollback
Reverter a migration `20261219100000` (colunas e função são aditivas) e os arquivos de `src/features/admin/franquias/`, `Franquias.tsx` e as duas rotas em `App.tsx`.
