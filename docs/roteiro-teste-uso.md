# Roteiro do teste de uso do Mira (1 a 2 semanas)

**Objetivo:** saber se o vendedor usa o Mira durante a ligação, quanto tempo a ficha leva e onde ele trava.

## Quem e quando
- 3 a 5 vendedores reais, de preferência com perfis diferentes (um mais novo, um experiente, um que usa só o celular).
- 1 gestor.
- 1 a 2 semanas de uso no trabalho de verdade, com 1 conversa de 20 minutos no início e 1 de 30 no fim.
- Cada pessoa tem login próprio. Nenhum dado fictício: leads reais.

## Antes de começar (você)
1. Cadastre as pessoas em Equipe e confira que cada uma entra.
2. Explique em 5 minutos: "Preencha durante a ligação. Você vê 'Hoje' de manhã e registra o contato com 'Liguei'."
3. Combine como a pessoa reporta problemas (um grupo de WhatsApp só do teste).
4. Anote a linha de base: quantos leads cada pessoa trabalha por semana e como registra hoje (planilha, caderno, CRM).

## Tarefas para observar (1ª conversa, com a tela compartilhada)
Peça que a pessoa faça sem ajuda e anote o tempo e onde parou.

| # | Tarefa | Sucesso se | Tempo alvo |
|---|---|---|---|
| 1 | Entrar e achar o que fazer hoje (aba Hoje) | Abre "Contatos de hoje" sem perguntar | 30 s |
| 2 | Cadastrar um lead novo, com CNPJ | Ficha salva no histórico | 2 min |
| 3 | Preencher a qualificação durante uma ligação | Pontuação e classificação aparecem | 5 min |
| 4 | Registrar um contato ("Liguei") e agendar o próximo | Próximo contato salvo | 1 min |
| 5 | Achar um lead antigo pela busca | Abre a ficha certa | 30 s |
| 6 | Registrar o consentimento do lead | Campo salvo e visível ao reabrir | 1 min |
| 7 | (Gestor) Ver o painel e achar o lead parado há mais tempo | Chega em Comercial ou Qualidade | 2 min |
| 8 | Usar no celular, em pé, sem sinal bom | Salva ou avisa claramente | — |

## O que medir
**Uso (o app já guarda `created_at` e `updated_at`; consulte no SQL Editor ao fim da semana 1 e da 2)**
- Leads criados e atualizados por pessoa por dia.
- Quantos dias da semana cada pessoa abriu o app.
- Completude média da ficha (campo `total` e pendências em Qualidade).
- Quantos "Liguei" por dia, e quantos leads ficaram com o próximo contato vencido.

**Percepção (perguntas ao fim de cada semana, nota de 1 a 5 e uma frase)**
1. Foi mais rápido ou mais lento do que o seu jeito atual?
2. Você usou durante a ligação ou depois? Por quê?
3. O que você pulou de preencher? Por quê?
4. A aba Hoje te disse o que fazer? Você confiou na ordem?
5. Em que momento você pensou em desistir?
6. Você recomendaria a um colega? (0 a 10)

## Sinais de alerta (agir na hora)
- Alguém preenche tudo no fim do dia: a ficha está longa demais para a ligação.
- Alguém abre o app só 1 vez por semana: falta o motivo de voltar (lembrete, WhatsApp).
- Muitos campos em branco no mesmo ponto: campo desnecessário ou confuso.
- Erro ao salvar no celular: prioridade máxima.

## Registro de problemas (use esta tabela)
| Data | Pessoa | Tela | O que aconteceu | Gravidade (1-3) |
|---|---|---|---|---|

## Decisão no fim
Siga adiante se, juntos: ao menos 3 em 5 usam em 4 dias ou mais por semana, a ficha leva até 5 minutos na ligação e a nota de recomendação média passa de 7.
Se não, liste os 3 maiores obstáculos e corrija antes de abrir para mais pessoas.
