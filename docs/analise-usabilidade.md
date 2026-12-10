# Mira — análise de usabilidade e plano de simplificação

## 1. Diagnóstico (medido no código atual)

| Ponto | Hoje | Problema para o usuário final |
|---|---|---|
| Ficha | ~40 campos em 3 passos: Cadastro 22, Qualificação 8 critérios + dores + roteiro, Acompanhamento 20 | Parece um formulário de CRM corporativo; o vendedor desiste antes de salvar o primeiro lead |
| Entrada | CNPJ é obrigatório já no rascunho | Em campo, no telefone ou no evento, o vendedor nem sempre tem o CNPJ |
| Fluxo | Passos 2 e 3 ficam bloqueados ("Selecione um lead") até salvar o passo 1 | O usuário não entende por que está travado |
| Menu | Hoje, Novo Lead, Lista de Leads, Qualificação, Acompanhamento, Equipe, Administração | O mesmo lead existe em 4 lugares; "Qualificação" e "Acompanhamento" não são destinos, são etapas |
| Linguagem | Lead, ficha, cliente usados de forma misturada | Quebra o modelo mental |
| Home "Hoje" | ~10 blocos de mesmo peso (SLA, prioridades, agenda, atrasados, paradas, pendências, riscos, dados faltando, sem próximo contato…) | Não responde "o que faço agora?" |
| Ações frequentes | Registrar contato e agendar ficam dentro da ficha, no passo 3 | A tarefa mais comum custa vários toques |
| Papéis | Vendedor e gestor veem quase a mesma estrutura | O vendedor recebe ruído de gestão (Qualidade, SLA, Dashboard) |

## 2. O que deixamos passar
1. **Medir adoção.** Não há métrica de tempo até o 1º lead, rascunhos abandonados ou leads por vendedor por semana.
2. **Teste com usuários reais.** Nenhum vendedor usou o fluxo novo sob observação.
3. **Onboarding e estados vazios.** O primeiro acesso não guia nada.
4. **Duplicidade em tempo real.** Existe "Mesclar duplicada", mas o aviso deveria vir ao digitar CNPJ ou telefone.
5. **Atalhos de contato.** Ligar e abrir WhatsApp com mensagem pronta a partir do lead.
6. **Captura rápida no celular.** Um campo (nome + telefone) para criar o lead em 10 segundos.
7. **Consentimento (LGPD).** Não há registro de origem e consentimento do contato.
8. **Autosave do rascunho.** Perder o preenchimento ao fechar o app.

## 3. Proposta

### Fase 1 — simplificar o fluxo (maior impacto)
- **Ficha única, em seções.** Fim dos 3 passos bloqueados. A ficha abre com **Essencial** (empresa, contato, telefone ou e-mail, canal: 5 campos) e as seções *Qualificação* e *Acompanhamento* ficam na mesma tela, recolhidas, liberadas desde o primeiro salvar.
- **CNPJ opcional no rascunho.** Pode completar depois; o CNPJ continua preenchendo os demais dados quando informado.
- **Menu enxuto.** Hoje · Leads · **+ Novo lead** (botão primário) · Painel. Equipe e Administração vão para "Configurações". Qualificação e Acompanhamento deixam de ser itens de menu.
- **Qualificação em formato de conversa.** Os 8 critérios viram perguntas com 3 botões (Sim / Em parte / Não), pontuação ao vivo e a próxima pergunta sugerida.
- **Ações de 1 toque** no card e na lista: Ligar, WhatsApp, Registrar contato, Agendar (+1, +3, +7 dias).
- **Home "Hoje" enxuta.** 3 blocos (Fazer agora · Atrasados · Agenda). O resto fica em "Ver mais". O gestor vê SLA e riscos em um bloco próprio.
- **Autosave** do rascunho com restauração e indicador de completude ("ficha 60% completa").

### Fase 2 — modernizar
- Linguagem única: **Lead** em todo o app.
- Onboarding guiado (3 passos) e estados vazios com ação sugerida.
- Busca global (atalho `/` já existe; ampliar para ações) e barra inferior no celular (Hoje · Leads · + · Agenda).
- Aviso de duplicidade ao digitar CNPJ ou telefone.
- Visão do vendedor sem módulos de gestão.

### Fase 3 — evoluir
- IA: resumo do lead, próximo passo sugerido e transcrição de áudio de visita para a ficha.
- Integração com CRM (Goalfy) e WhatsApp.
- Painel de adoção para o gestor (leads/semana, tempo até o 1º lead, rascunhos abandonados).

## 4. Riscos e cuidados
- Muda só a interface: colunas, regras de pontuação, Qualidade, API e permissões ficam como estão.
- Os testes e2e e de tela dependem do fluxo em 3 passos e serão reescritos junto.
- Recomenda-se validar a Fase 1 com 3 a 5 vendedores antes de seguir.

## 5. Ordem sugerida
1. Ficha única + CNPJ opcional + menu enxuto
2. Qualificação em formato de conversa + ações de 1 toque
3. Home "Hoje" enxuta + autosave
4. Fase 2 e 3 conforme o retorno dos vendedores
