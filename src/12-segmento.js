  // Segmento padronizado + roteiro por segmento (Playbook Comercial).
  var SEGMENTOS = ['Confecção','Tecelagem plana','Tecelagem circular','Beneficiamento','Fiação','Verticalizada','Outro'];
  var REGRAS_SEG = [
    [/verticaliz/, 'Verticalizada'], [/circular|malha/, 'Tecelagem circular'],
    [/beneficiament|tinturar|tingiment|estamparia|acabament|lavanderia/, 'Beneficiamento'],
    [/tecelagem|tecido|\btear|\bplana/, 'Tecelagem plana'], [/fiac|\bfios?\b/, 'Fiação'],
    [/confec|vestuar|\bmoda\b|roupa|private label|camis/, 'Confecção']
  ];
  function normSegmento(txt){
    var t = semAcento(txt || '').trim(); if (!t) return '';
    for (var i = 0; i < SEGMENTOS.length; i++) if (semAcento(SEGMENTOS[i]) === t) return SEGMENTOS[i];
    for (var j = 0; j < REGRAS_SEG.length; j++) if (REGRAS_SEG[j][0].test(t)) return REGRAS_SEG[j][1];
    return '';
  }
  var POSICIONAMENTO = 'A indústria têxtil possui particularidades que exigem muito mais do que um sistema de gestão genérico. A Systêxtil entende essa realidade e desenvolve tecnologia especializada para conectar os processos da indústria.';
  var ROTEIRO_SEG = {
    'Confecção': { tema:'Produtividade, PCP e rentabilidade por produto', dores:['Planejamento e controle da produção (PCP)','Baixa produtividade por operador, célula ou setor','Gargalos e custo real por produto','Desperdício de tecidos/aviamentos e controle de facções','Atrasos nas entregas e falta de informação confiável'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil e de moda, sobretudo confecção. Tenho percebido que o desafio está em conectar planejamento, produção, custos e resultado financeiro. Como funciona essa gestão hoje na {empresa}?',
      perguntas:['Como é feito o planejamento e acompanhamento da produção?','Conseguem identificar quais produtos/linhas dão mais rentabilidade?','Qual é o maior desafio hoje: produtividade, custos, planejamento ou prazos?'],
      gancho:'Você sabe exatamente quais produtos estão contribuindo mais para a margem da sua confecção e quais estão consumindo mais recursos do que deveriam?' },
    'Tecelagem plana': { tema:'Eficiência dos teares e custo por metro', dores:['Eficiência dos teares e programação da produção','Paradas e motivos de improdutividade','Consumo e desperdício de fios','Rendimento por artigo, máquina e ordem de produção','Custo real por metro e qualidade do tecido'],
      abertura:'Atuamos com tecnologia especializada para a indústria têxtil. Um dos grandes desafios do setor é transformar os dados da produção em informações que melhorem a eficiência dos teares e a rentabilidade industrial. Como vocês trabalham essa gestão hoje na {empresa}?',
      perguntas:['Como vocês acompanham a eficiência e produtividade dos teares?','Identificam quais máquinas ou artigos têm maior perda de produtividade?','Têm informações integradas entre programação, produção, qualidade e custos?'],
      gancho:'Vocês conseguem identificar, de forma rápida, quanto cada tear está deixando de produzir em função das paradas e das perdas de eficiência?' },
    'Tecelagem circular': { tema:'Rendimento, eficiência e custo por quilo', dores:['Eficiência e disponibilidade dos teares circulares','Paradas e motivos de interrupção','Consumo de fios e rendimento por artigo','Planejamento e troca de artigos','Custo por quilo e comparação entre máquinas/turnos'],
      abertura:'Trabalhamos com soluções de gestão especializadas na indústria têxtil. Um ponto importante nesse segmento é acompanhar o desempenho dos teares, controlar custos e identificar oportunidades de ganho de eficiência. Como vocês fazem esse acompanhamento hoje na {empresa}?',
      perguntas:['Como acompanham a produtividade e eficiência dos teares circulares?','Identificam quais máquinas/artigos têm maior índice de perdas?','Como controlam o consumo de fios e o custo por quilo produzido?'],
      gancho:'Hoje, vocês conseguem enxergar quais teares e artigos realmente entregam o melhor resultado, considerando produtividade, consumo de fios, perdas e custo de produção?' },
    'Beneficiamento': { tema:'Consumo de recursos, receitas e custo por quilo', dores:['Padronização de receitas e reprodutibilidade de cores','Controle de lotes e rastreabilidade','Consumo de água, energia e produtos químicos','Retrabalho, refugos e perdas','Custo por quilo beneficiado e qualidade/conformidade'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil, incluindo empresas de beneficiamento. Esse segmento exige controle detalhado de receitas, insumos, custos, qualidade e rastreabilidade dos lotes. Como vocês estruturam essa gestão hoje na {empresa}?',
      perguntas:['Como controlam receitas e rastreabilidade dos processos?','Apuram o custo por quilo beneficiado (químicos, água, energia)?','Como acompanham retrabalho, perdas e não conformidades?'],
      gancho:'Vocês conseguem identificar com precisão o custo real de cada processo de beneficiamento, considerando consumo de produtos químicos, água, energia e eventuais retrabalhos?' },
    'Fiação': { tema:'Rendimento da matéria-prima e custo por quilo', dores:['Rendimento da matéria-prima e perdas no processo','Eficiência dos equipamentos','Consumo energético por quilo produzido','Qualidade e uniformidade dos fios','Custo real por título/tipo de fio e gestão de lotes'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil, com foco em fiação. É uma operação onde rendimento da matéria-prima, eficiência dos equipamentos, consumo energético e custo por quilo têm impacto direto na competitividade. Como vocês trabalham essas informações hoje na {empresa}?',
      perguntas:['Como acompanham o rendimento da matéria-prima no processo?','Identificam quais máquinas/etapas têm maior perda ou menor eficiência?','Conseguem visualizar o custo real por tipo/título de fio?'],
      gancho:'Vocês conseguem identificar quanto as perdas de matéria-prima, as variações de eficiência e o consumo energético representam no custo final de cada quilo de fio produzido?' }
  };
  var ROTEIRO_GERAL = { tema:'Dor → Impacto → Prioridade', dores:[],
    abertura: POSICIONAMENTO + ' Como funciona a gestão dos processos industriais hoje na {empresa}?',
    perguntas:['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?','Como isso afeta produtividade, custos, prazos ou rentabilidade?','Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
    gancho:'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' };

  function copiaTexto(txt, btn){
    var ok = function(){ if (!btn) return; var o = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(function(){ btn.textContent = o; }, 1500); };
    try { navigator.clipboard.writeText(txt).then(ok, function(){}); } catch (e) {}
  }
  var OBJECOES = [
    ['Já tenho ERP / sistema que atende', 'Entendo. O que ele hoje resolve bem e o que ainda é feito em planilha ou fora dele? Se o gargalo for só uma área, podemos começar por ela.'],
    ['Está caro / sem orçamento agora', 'Faz sentido olhar o custo. Quanto hoje se perde em retrabalho, estoque parado ou prazo? Posso montar um comparativo com o seu cenário antes de falar de valor.'],
    ['Agora não é o momento', 'Combinado. O que precisaria acontecer para virar prioridade? Posso retomar em uma data que faça sentido e deixar um diagnóstico rápido pronto.'],
    ['Migração dá muito trabalho / risco', 'É a preocupação mais comum. Mostro como é feita a implantação por etapas, sem parar a operação, e como outros clientes do seu segmento passaram por isso.'],
    ['Preciso falar com o sócio / diretoria', 'Ótimo. Posso participar de uma conversa curta com ele? Levo um resumo de uma página com as dores que você mencionou.']
  ];
  var BATTLE = {
    'totvs':   'TOTVS',
    'senior':  'Senior',
    'erp próprio': 'ERP próprio', 'sistema próprio': 'ERP próprio',
    'planilha': 'Planilhas'
  };
  var BATTLE_PERG = {
    'TOTVS': ['O que o sistema atual cobre da produção têxtil (grade, tecelagem, beneficiamento)?', 'Quanto da operação ainda roda em planilhas ou customizações?', 'Como é o suporte e o prazo para ajustes específicos do segmento?'],
    'Senior': ['O que o sistema atual cobre da produção têxtil?', 'Há processos do chão de fábrica fora do sistema?', 'Como é o tempo de resposta para ajustes específicos do segmento?'],
    'ERP próprio': ['Quem mantém o sistema hoje e o que acontece se essa pessoa sair?', 'Quanto tempo leva uma mudança fiscal ou de processo?', 'O que gostariam de ter e hoje não conseguem?'],
    'Planilhas': ['Quantas pessoas mexem nas planilhas e quanto tempo gastam por semana?', 'Já houve erro de custo, estoque ou prazo por causa delas?', 'Como consolidam a visão da operação para a diretoria?']
  };
  function battleKey(){
    var c = (($('f-concorrente') && $('f-concorrente').value) || '').toLowerCase();
    if (!c) return '';
    for (var k in BATTLE) if (c.indexOf(k) >= 0) return BATTLE[k];
    return '';
  }
  function extrasRoteiro(){
    var h = '<details class="ref"><summary>Objeções comuns e respostas</summary><div class="ref-body"><ul class="seg-list">' +
      OBJECOES.map(function(o){ return '<li><b>' + escapeHtml(o[0]) + '</b><br>' + escapeHtml(o[1]) + '</li>'; }).join('') + '</ul></div></details>';
    var b = battleKey();
    if (b) h += '<details class="ref" open><summary>Concorrente: ' + escapeHtml(b) + ' (perguntas para descobrir)</summary><div class="ref-body"><ul class="seg-list">' +
      BATTLE_PERG[b].map(function(q){ return '<li>' + escapeHtml(q) + '</li>'; }).join('') + '</ul><span class="tag">Pergunte; não afirme nada sobre o concorrente sem confirmar.</span></div></details>';
    return h;
  }
  function renderSegRoteiro(){
    var box = $('segRoteiro'); if (!box) return;
    var seg = $('f-segmento').value;
    box.innerHTML = '';
    if (!seg) { box.innerHTML = '<p class="side-note">Escolha o <b>Segmento</b> no Cadastro para ver o roteiro de abordagem específico.</p>'; return; }
    var r = ROTEIRO_SEG[seg] || ROTEIRO_GERAL;
    var emp = ($('f-empresa').value || '').trim() || '[Empresa]';
    var sub = function(t){ return t.replace(/\{empresa\}/g, emp); };
    var h = '<p><span class="seg-chip">' + escapeHtml(seg) + '</span> <span class="side-note" style="margin:0;">Abre a conversa por: <b>' + escapeHtml(r.tema) + '</b></span></p>';
    h += '<p><strong>Abertura</strong><br><span id="segAbertura">' + escapeHtml(sub(r.abertura)) + '</span></p>';
    h += '<p><strong>Perguntas estratégicas</strong></p><ol class="seg-list">' + r.perguntas.map(function(q){ return '<li>' + escapeHtml(q) + '</li>'; }).join('') + '</ol>';
    h += '<p><strong>Gancho comercial</strong><br><span id="segGancho">' + escapeHtml(sub(r.gancho)) + '</span></p>';
    if (r.dores.length) h += '<details class="ref"><summary>Dores comuns do segmento (hipóteses para investigar)</summary><div class="ref-body"><ul class="seg-list">' + r.dores.map(function(d){ return '<li>' + escapeHtml(d) + '</li>'; }).join('') + '</ul><span class="tag">Não presuma: deixe o lead confirmar as prioridades.</span></div></details>';
    h += '<div class="seg-btns"><button type="button" class="copy-btn" id="segCopyAb">Copiar abertura</button><button type="button" class="copy-btn" id="segCopyGa">Copiar gancho</button></div>';
    h += extrasRoteiro();
    box.innerHTML = h;
    $('segCopyAb').addEventListener('click', function(){ copiaTexto($('segAbertura').textContent, this); });
    $('segCopyGa').addEventListener('click', function(){ copiaTexto($('segGancho').textContent, this); });
  }
  $('f-segmento').addEventListener('change', renderSegRoteiro);
  $('f-empresa').addEventListener('input', renderSegRoteiro);
  $('f-concorrente').addEventListener('input', renderSegRoteiro);
