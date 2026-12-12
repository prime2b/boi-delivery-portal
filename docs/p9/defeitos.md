# P9 — Registro de defeitos

Severidade (PRD §10): **Crítico** (vazamento de dados, acesso indevido, perda de dados, fluxo essencial parado), **Alto** (fluxo essencial com erro sem contorno razoável), **Médio** (informação errada ou fluxo secundário quebrado, com contorno), **Baixo** (cosmético ou de conforto).
O gate exige zero Crítico e zero Alto em aberto.

| # | Severidade | Onde | Defeito | Situação |
|---|---|---|---|---|
| D1 | Médio | Painel `/admin` | A tabela fixa de integrações dizia "Não configurado" para IA, Nano Banana e Mapas, que já estavam configurados | Corrigido: tabela removida; o estado real fica em `/admin/configuracoes` (dados do servidor) |
| D2 | Baixo | Configurações | Com o ambiente apontando para o provedor de teste, o resultado de "Testar conexões" ficava escondido | Corrigido: mostra "provedor de TESTE · respondeu em N ms" ou "sem resposta" |
| D3 | Baixo | Perfil, preferências | A caixa de seleção só mudava depois da resposta do servidor e aparecia marcada enquanto carregava | Corrigido: estado local imediato, desfeito se o servidor recusar; opções aparecem só depois de carregar |
| D4 | Baixo | Cabeçalho (avatar) | Iniciais pegavam símbolos do nome (ex.: "[P") | Corrigido: só letras e números; teste unitário |
| D5 | Baixo | Configurações → Agendamentos | Frequência diária aparecia como cron cru ("17 3 * * *") | Corrigido: "Diariamente às 00:17 (Brasília)"; teste unitário |
| D10 | Médio | Configurações → Módulos | "Preço definido" aparecia como sim com preço 0 (Studio na homologação), mascarando custo não registrado | Corrigido: exige valor > 0 (migration `20261218150000`); teste pgTAP |

## Observações (não são defeitos do software)

- **Brand Kit sem versão publicada na homologação.** Exportações do Studio e campanhas da automação dependem de um Brand Kit publicado. Precisa de decisão de conteúdo (Bloco C).

## Desempenho e acessibilidade (Lighthouse na homologação)

| # | Severidade | Onde | Defeito | Situação |
|---|---|---|---|---|
| D6 | Médio | Home (mobile) | CLS 0,16: o cartão "Carregando destaques" sumia quando a rede não tem banner e a página subia | Corrigido: sem espaço reservado durante o carregamento |
| D7 | Baixo | Estados vazio/erro (todas as telas) | Título do estado era `h3` logo após o `h1` (ordem de títulos) | Corrigido: `h2` com o mesmo visual |
| D8 | Baixo | Todas as telas | Sonda de `eval` do zod aparecia como violação da CSP no console | Corrigido: `z.config({ jitless: true })` |
| D9 | Baixo | Login (mobile) | LCP 3,5 s: imagem de 1400 px também no celular | Corrigido: versão de 800 px por `srcset` e prioridade alta; visual inalterado |
| D11 | Baixo | Login (mobile) | Bundle inicial de 938 KB carregava todas as telas do portal | Corrigido: 20 telas sob demanda (`lazy`); inicial 790 KB (239 KB comprimido); regressão E2E P1–P9 |
| D12 | Médio | Todas as telas (teclado) | Logo após o login, o primeiro Tab pulava "Pular para o conteúdo" e o menu inteiro (o foco ficava onde estava o botão Entrar) | Corrigido: ao montar o layout com o foco perdido, ele volta ao início da página; ao trocar de página com o foco perdido, vai para o conteúdo. Teste `tests/e2e/p9-a11y.cjs` |
