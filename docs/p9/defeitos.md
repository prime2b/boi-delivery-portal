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

## Observações (não são defeitos do software)

- **Brand Kit sem versão publicada na homologação.** Exportações do Studio e campanhas da automação dependem de um Brand Kit publicado. Precisa de decisão de conteúdo (Bloco C).
