  // ---------- Pacotes de conteúdo por tipo de negócio (vertical) ----------
  // Cada empresa usa um pacote: segmentos, roteiros, ERPs/concorrentes e textos. O têxtil é o pacote original.
  var PERG_GENERICAS_ERP = ['O que o sistema atual cobre da operação e o que ainda roda fora dele?', 'Quanto da operação ainda depende de planilhas ou customizações?', 'Como é o suporte e o prazo para ajustes específicos do negócio?'];
  var PACOTES = {};
  PACOTES.textil = {
    nome: 'Indústria têxtil', segmentos: SEGMENTOS, regras: REGRAS_SEG, roteiros: ROTEIRO_SEG, geral: ROTEIRO_GERAL, posic: POSICIONAMENTO,
    erp: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'],
    concorrente: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'],
    battle: BATTLE_PERG, usaColecao: true, produtos: ['Systêxtil ERP', 'Syssa Axion', 'Ambos'],
    stack: ['Sistemas complementares (CAD, WMS, etc.)', 'Ex: Audaces, WMS próprio...'],
    apresentacao: 'Somos um ERP especializado na gestão de empresas da cadeia têxtil e da moda, com 35 anos de mercado.',
    autoridade: 'Autoridade: marcas como Lunelli, LIVE!, Karsten e Capricórnio usam a solução.',
    setor: 'Qual setor você atua? Qual o segmento dentro da cadeia têxtil/moda?',
    atuacao: 'Atuação na cadeia têxtil — confecção, atacado, varejo ou mais de uma?'
  };
  PACOTES.distribuicao = {
    nome: 'Distribuição e comércio', segmentos: ['Atacado', 'Varejo', 'E-commerce', 'Indústria / fabricante', 'Distribuidor regional', 'Importador', 'Outro'],
    regras: [[/atacad/, 'Atacado'], [/e-?commerce|comercio eletronico|loja virtual|internet/, 'E-commerce'], [/varejo|varejist/, 'Varejo'],
             [/importa/, 'Importador'], [/distribuid|representa/, 'Distribuidor regional'], [/fabrica|industri/, 'Indústria / fabricante']],
    roteiros: {
      'Atacado': { tema: 'Giro de estoque, margem e prazo de entrega', dores: ['Ruptura ou excesso de estoque', 'Margem por cliente e por produto pouco visível', 'Pedidos e separação com muito retrabalho', 'Inadimplência e limite de crédito'],
        abertura: 'Trabalhamos com tecnologia de gestão para empresas de distribuição. Em atacado, o desafio costuma estar em conectar estoque, preço, crédito e entrega. Como a {empresa} controla isso hoje?',
        perguntas: ['Como vocês acompanham estoque e reposição dos itens de maior giro?', 'Conseguem ver a margem real por cliente e por produto?', 'Qual o maior gargalo hoje: separação, faturamento, crédito ou entrega?'],
        gancho: 'Você sabe hoje quais clientes e produtos mais contribuem para a margem da {empresa}, e quais estão consumindo mais do que retornam?' },
      'Varejo': { tema: 'Estoque por loja, ruptura e ticket médio', dores: ['Estoque desbalanceado entre lojas', 'Falta de visão consolidada de vendas', 'Reposição manual e ruptura', 'Promoções sem controle de margem'],
        abertura: 'Atuamos com sistemas de gestão para operações de varejo e distribuição. Quem opera várias lojas ou canais costuma sofrer para ter uma visão única de estoque e vendas. Como é na {empresa}?',
        perguntas: ['Como é feita a reposição entre lojas e centro de distribuição?', 'Vocês têm uma visão única de vendas e estoque por canal?', 'Como medem a margem das promoções?'],
        gancho: 'Hoje, se eu perguntar qual a ruptura da semana na {empresa}, você consegue responder em minutos?' },
      'E-commerce': { tema: 'Integração de canais e estoque em tempo real', dores: ['Venda de item sem estoque', 'Pedidos de marketplaces fora do ERP', 'Conciliação financeira manual', 'Logística e devoluções sem controle'],
        abertura: 'Ajudamos operações de e-commerce a integrar canais, estoque e financeiro. O ponto crítico costuma ser vender no site o que não está disponível. Como a {empresa} resolve isso hoje?',
        perguntas: ['Quantos canais de venda vocês operam e como o estoque é sincronizado?', 'Como conciliam recebimentos de marketplaces e gateways?', 'Qual o impacto de devoluções e cancelamentos na margem?'],
        gancho: 'Com quantos pedidos por dia a operação da {empresa} começa a depender de planilha para fechar o estoque?' },
      'Indústria / fabricante': { tema: 'Custo, produção e abastecimento', dores: ['Custo do produto pouco confiável', 'Planejamento de compras e produção desconectado', 'Prazo de entrega sem previsibilidade'],
        abertura: 'Trabalhamos com gestão para indústria e distribuição. O desafio comum é ligar custo, produção, compras e entrega numa única visão. Como isso funciona na {empresa}?',
        perguntas: ['Como é calculado o custo real dos produtos?', 'Como vocês planejam compras e produção?', 'O que mais atrasa uma entrega hoje?'],
        gancho: 'Vocês confiam no custo que o sistema mostra hoje para precificar e negociar?' },
      'Distribuidor regional': { tema: 'Roteirização, estoque e relacionamento', dores: ['Rotas e entregas sem otimização', 'Estoque pulverizado', 'Vendedores externos sem acesso a dados'],
        abertura: 'Apoiamos distribuidores com tecnologia que une força de vendas, estoque e entrega. Como a equipe externa da {empresa} acessa preço e disponibilidade hoje?',
        perguntas: ['Como os vendedores externos lançam pedidos?', 'Como é planejada a rota de entrega?', 'Qual o custo logístico em relação ao faturamento?'],
        gancho: 'Quanto tempo leva entre o pedido do cliente e a entrega na {empresa}, e quanto disso poderia ser eliminado?' },
      'Importador': { tema: 'Custo de importação e giro', dores: ['Custo de importação (nacionalização) difícil de ratear', 'Planejamento de compra longo e incerto', 'Câmbio e prazo impactando margem'],
        abertura: 'Atuamos com gestão para importadores e distribuidores. O custo nacionalizado e o planejamento de compra costumam ser os pontos mais sensíveis. Como a {empresa} calcula isso?',
        perguntas: ['Como é rateado o custo de importação por item?', 'Como decidem quanto e quando comprar?', 'Quanto o câmbio impacta a margem no fechamento do mês?'],
        gancho: 'Você sabe o custo real por item, já com todas as despesas de importação, ao precificar?' }
    },
    geral: { tema: 'Dor → Impacto → Prioridade', dores: [],
      abertura: 'Trabalhamos com tecnologia de gestão para empresas de distribuição e comércio. Como funciona a gestão de estoque, vendas e financeiro hoje na {empresa}?',
      perguntas: ['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?', 'Como isso afeta estoque, margem, prazo ou caixa?', 'Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
      gancho: 'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' },
    posic: 'Empresas de distribuição e comércio precisam de controle fino de estoque, margem e entrega. Ajudamos a conectar essas áreas em uma única gestão.',
    erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'Bling', 'Tiny', 'Omie', 'ERP próprio', 'Planilhas', 'Nenhum'],
    concorrente: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Bling', 'Tiny', 'Omie', 'ERP próprio', 'Planilhas'],
    battle: { 'TOTVS': PERG_GENERICAS_ERP, 'Senior': PERG_GENERICAS_ERP }, usaColecao: false, produtos: ['Solução completa', 'Módulo específico'],
    stack: ['Sistemas complementares (CRM, WMS, BI, etc.)', 'Ex: Power BI, WMS próprio...'],
    apresentacao: 'Somos uma empresa de tecnologia de gestão para distribuição e comércio.', autoridade: '',
    setor: 'Qual setor você atua? Qual o segmento dentro da distribuição e comércio?',
    atuacao: 'Atuação — atacado, varejo, e-commerce ou mais de uma?'
  };
  PACOTES.generico = {
    nome: 'Genérico', segmentos: ['Indústria', 'Comércio', 'Serviços', 'Tecnologia', 'Outro'],
    regras: [[/industri|fabric/, 'Indústria'], [/comerc|varej|atacad/, 'Comércio'], [/software|tecnolog|informatic/, 'Tecnologia'], [/servic|consultor/, 'Serviços']],
    roteiros: {}, posic: 'Ajudamos empresas a conectar processos, custos e indicadores numa gestão única.',
    geral: { tema: 'Dor → Impacto → Prioridade', dores: [], abertura: 'Ajudamos empresas a conectar processos, custos e indicadores numa gestão única. Como funciona a gestão dos processos hoje na {empresa}?',
      perguntas: ['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?', 'Como isso afeta custos, prazos ou rentabilidade?', 'Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
      gancho: 'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' },
    erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'], concorrente: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'],
    battle: { 'TOTVS': PERG_GENERICAS_ERP, 'Senior': PERG_GENERICAS_ERP }, usaColecao: false, produtos: ['Solução completa', 'Módulo específico'],
    stack: ['Sistemas complementares (CRM, BI, etc.)', 'Ex: Power BI, CRM atual...'],
    apresentacao: 'Somos uma empresa de tecnologia de gestão.', autoridade: '',
    setor: 'Qual setor você atua e qual o segmento dentro dele?', atuacao: 'Como a empresa atua hoje — indústria, comércio, serviços ou mais de uma?'
  };
  var PACOTE_ATUAL = PACOTES.textil;
  function marcaDaEmpresa(){ return (typeof EMP !== 'undefined' && EMP && EMP.nome) || 'Systêxtil'; }
  // Catálogo de verticais (tabela "verticais"): segmentos e descrição mantidos pelo administrador da plataforma.
  var VERT_DB = {};
  async function carregaVerticais(){
    try {
      var r = await sb.from('verticais').select('codigo,nome,descricao,segmentos,ativo,ordem').order('ordem');
      if (!r.error) { VERT_DB = {}; (r.data || []).forEach(function(v){ VERT_DB[v.codigo] = v; }); }
    } catch (e) {}
  }
  function autoRegras(segs){
    var out = [];
    segs.forEach(function(sg){
      if (/^outro/i.test(sg)) return;
      var ws = semAcento(sg).split(/[^a-z0-9]+/).filter(function(w){ return w.length >= 5; });
      if (ws.length) out.push([new RegExp(ws.map(function(w){ return w.slice(0, 6); }).join('|')), sg]);
    });
    return out;
  }
  var SEG_EMP = null; // segmentos próprios da empresa (null = padrão do tipo de negócio)
  function packDe(vertical){
    var db = VERT_DB[vertical], base = PACOTES[vertical];
    if (!base) { // vertical nova: pacote neutro com os segmentos do catálogo
      var g = PACOTES.generico, desc = db && db.descricao ? db.descricao + ' ' : '';
      base = Object.assign({}, g, { nome: db ? db.nome : vertical, posic: desc || g.posic, regras: [],
        geral: Object.assign({}, g.geral, { abertura: desc + 'Como funciona a gestão dos processos hoje na {empresa}?' }) });
    }
    var custom = SEG_EMP && SEG_EMP.length;
    var segs = custom ? SEG_EMP : (vertical !== 'textil' && db && db.segmentos && db.segmentos.length) ? db.segmentos : base.segmentos;
    return Object.assign({}, base, { segmentos: segs, regras: !custom && base.regras && base.regras.length ? base.regras : autoRegras(segs) });
  }
  function aplicaPacote(vertical){
    var pk = packDe(vertical || 'textil'); PACOTE_ATUAL = pk;
    SEGMENTOS = pk.segmentos; REGRAS_SEG = pk.regras; ROTEIRO_SEG = pk.roteiros; ROTEIRO_GERAL = pk.geral; POSICIONAMENTO = pk.posic;
    BATTLE_PERG = Object.assign({}, (vertical || 'textil') === 'textil' ? {} : { 'ERP próprio': PACOTES.textil.battle['ERP próprio'], 'Planilhas': PACOTES.textil.battle['Planilhas'] }, pk.battle);
    LISTAS.erp.base = pk.erp.slice(); LISTAS.concorrente.base = pk.concorrente.slice();
    // segmento
    var sel = $('f-segmento'), v = sel.value;
    sel.innerHTML = '<option value="">—</option>' + pk.segmentos.map(function(x){ return '<option>' + escapeHtml(x) + '</option>'; }).join('');
    sel.value = v; if (v && sel.value !== v) sel.value = '';
    // textos e campos específicos
    var marca = marcaDaEmpresa();
    document.querySelectorAll('.emp-nome').forEach(function(e){ e.textContent = marca; });
    var set = function(id, t){ var e = $(id); if (e) { e.textContent = t; e.classList.toggle('hidden', !t); } };
    set('pkApresentacao', pk.apresentacao); set('pkAutoridade', pk.autoridade); set('pkSetor', pk.setor); set('pkAtuacao', pk.atuacao);
    $('f-sazonalidade').parentNode.classList.toggle('hidden', !pk.usaColecao);
    var prod = $('f-produto'), pv = prod.value;
    prod.innerHTML = '<option value="">—</option>' + pk.produtos.map(function(x){ return '<option>' + escapeHtml(x) + '</option>'; }).join('');
    prod.value = pv; if (pv && prod.value !== pv) prod.value = '';
    var lb = document.querySelector('label[for="f-stack"]'); if (lb) lb.textContent = pk.stack[0];
    $('f-stack').placeholder = pk.stack[1];
    renderSegRoteiro();
  }
