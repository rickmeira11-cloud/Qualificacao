  // ---------- RELATÓRIO DE QUALIDADE DOS DADOS ----------
  // sev: 1 crítico (bloqueia o processo), 2 importante (validar com o lead), 3 recomendado.
  var QLD_SEV = { 1: 'Crítico', 2: 'Importante', 3: 'Recomendado' };
  function qldVazio(v){ return v == null || String(v).trim() === ''; }
  var QLD_REGRAS = [
    { id:'cnpj', sev:1, nome:'CNPJ ausente ou inválido', abertas:true, lead:false, acao:'Use "Preencher pelo CNPJ" no cadastro para validar e completar os dados da empresa.', falha:function(r){ return String(r.cnpj || '').replace(/\D/g, '').length !== 14; } },
    { id:'contato', sev:1, nome:'Sem nome do contato', abertas:true, lead:true, acao:'Pergunte com quem você está falando e registre nome e cargo.', falha:function(r){ return qldVazio(r.contato); } },
    { id:'meio', sev:1, nome:'Sem e-mail e sem telefone', abertas:true, lead:true, acao:'Peça um e-mail ou telefone direto para manter o contato.', falha:function(r){ return qldVazio(r.contato_email) && qldVazio(r.contato_telefone); } },
    { id:'proximo', sev:1, nome:'Sem próximo contato agendado', abertas:true, lead:false, acao:'Agende a data do próximo contato no lead (use os atalhos de cadência).', falha:function(r){ return qldVazio(r.proxima_contato); } },
    { id:'atrasado', sev:1, nome:'Follow-up atrasado', abertas:true, lead:false, acao:'Faça o contato, registre a conversa e agende o próximo.', falha:function(r){ var h = new Date(); h.setHours(0,0,0,0); return !qldVazio(r.proxima_contato) && new Date(r.proxima_contato + 'T00:00:00') < h; } },
    { id:'motivo', sev:1, nome:'Perdida/descartada sem motivo', fechadas:true, lead:false, acao:'Registre o motivo da perda: alimenta o Painel e a decisão sobre produto e preço.', falha:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && qldVazio(r.motivo_perda); } },
    { id:'concorrente', sev:2, nome:'Perdeu para concorrente sem informar qual', fechadas:true, lead:false, acao:'Informe o concorrente no lead.', falha:function(r){ return r.motivo_perda === 'Fechou com concorrente' && qldVazio(r.concorrente); } },
    { id:'cargo', sev:2, nome:'Cargo do contato não informado', abertas:true, lead:true, acao:'Confirme o cargo e se a pessoa decide ou influencia a compra.', falha:function(r){ return qldVazio(r.cargo); } },
    { id:'segmento', sev:2, nome:'Segmento não informado', abertas:true, lead:false, acao:'Defina o segmento: define o roteiro e o perfil ideal.', falha:function(r){ return qldVazio(r.segmento); } },
    { id:'erp', sev:2, nome:'ERP atual não informado', abertas:true, lead:true, acao:'Pergunte qual sistema usa hoje e o que falta nele.', falha:function(r){ return qldVazio(r.erp); } },
    { id:'fat', sev:2, nome:'Faturamento (faixa) não informado', abertas:true, lead:true, acao:'Valide a faixa de faturamento anual: define porte e prioridade.', falha:function(r){ return qldVazio(r.faturamento_faixa); } },
    { id:'usuarios', sev:2, nome:'Nº de usuários previstos não informado', abertas:true, lead:true, acao:'Pergunte quantas pessoas usariam o sistema.', falha:function(r){ return r.num_usuarios == null || r.num_usuarios === ''; } },
    { id:'produto', sev:3, nome:'Produto de interesse não informado', abertas:true, lead:true, acao:'Confirme o que o lead quer resolver e o produto de interesse.', falha:function(r){ return qldVazio(r.produto); } },
    { id:'prazo', sev:3, nome:'Prazo de decisão não informado', abertas:true, lead:true, acao:'Pergunte até quando pretende decidir e o que o motiva.', falha:function(r){ return qldVazio(r.timeline); } },
    { id:'incompleta', sev:3, nome:'Qualificação incompleta (critérios sem nota)', abertas:true, lead:true, acao:'Complete os critérios de pontuação na aba Qualificação.', falha:function(r){ return r.classificacao === 'I'; } },
    { id:'dores', sev:2, nome:'Dores do lead não registradas', abertas:true, lead:true, acao:'Pergunte quais dores o lead tem, o impacto e a prioridade (campo Dores no lead).', falha:function(r){ return ['Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura'].indexOf(r.etapa) >= 0 && !(Array.isArray(r.dores) && r.dores.length); } },
    { id:'fatlegado', sev:3, nome:'Faixa de faturamento antiga (Acima de R$50 milhões)', abertas:true, lead:true, acao:'Revalide o faturamento do lead nas novas faixas (R$50-80, 80-150, 150-250 ou acima de R$250 milhões).', falha:function(r){ return r.faturamento_faixa === 'Acima de R$50 milhões'; } },
    { id:'gatilho', sev:3, nome:'Gatilho de compra não informado', abertas:true, lead:true, acao:'Descubra o motivo concreto para conversar agora: expansão, troca de ERP, sucessão, dificuldade operacional ou fim de contrato.', falha:function(r){ return qldVazio(r.gatilho); } },
    { id:'visitadata', sev:1, nome:'Visita/qualificação sem data agendada', abertas:true, lead:false, acao:'Defina a data do compromisso no lead (campo Próximo contato) ou limpe o tipo.', falha:function(r){ return !qldVazio(r.proxima_tipo) && qldVazio(r.proxima_contato); } },
    { id:'visitahora', sev:2, nome:'Visita/demonstração/reunião sem horário', abertas:true, lead:false, acao:'Informe o horário combinado com o lead no campo Horário do lead.', falha:function(r){ return ['Visita','Demonstração','Reunião online'].indexOf(r.proxima_tipo) >= 0 && !qldVazio(r.proxima_contato) && qldVazio(r.proxima_hora); } },
    { id:'passo', sev:2, nome:'Sem próximo passo definido', abertas:true, lead:false, acao:'Descreva o próximo passo combinado com o lead.', falha:function(r){ return qldVazio(r.proximo_passo); } },
    { id:'valor', sev:2, nome:'Oportunidade avançada sem valor estimado', abertas:true, lead:true, acao:'Estime o valor da oportunidade: alimenta pipeline e previsão.', falha:function(r){ return ['Demonstração','Negociação','Proposta enviada','Aguardando assinatura'].indexOf(r.etapa) >= 0 && !(Number(r.valor_oportunidade) > 0); } },
    { id:'ganhavalor', sev:2, nome:'Ganha sem valor registrado', ganhas:true, lead:false, acao:'Registre o valor fechado para o ticket médio e as metas.', falha:function(r){ return r.status === 'Ganha' && !(Number(r.valor_oportunidade) > 0); } },
    { id:'canal', sev:3, nome:'Canal de origem não informado', abertas:true, lead:false, acao:'Informe a origem: mede quais canais trazem receita.', falha:function(r){ return qldVazio(r.canal); } },
    { id:'local', sev:3, nome:'Cidade/UF não informadas', abertas:true, lead:false, acao:'Complete a localização (o CNPJ preenche automaticamente).', falha:function(r){ return qldVazio(r.cidade) || qldVazio(r.uf); } },
    { id:'rascunho', sev:3, nome:'Rascunho parado há mais de 7 dias', abertas:true, lead:false, acao:'Avance o lead ou descarte com motivo.', falha:function(r){ return r.status === 'Rascunho' && (Date.now() - new Date(r.created_at)) / 86400000 > 7; } }
  ];
  function qldAplica(g, r){
    if (CRIT_CFG && CRIT_CFG.qld_off && CRIT_CFG.qld_off.indexOf(g.id) >= 0) return false;
    var st = r.status || 'Rascunho', aberta = st !== 'Ganha' && st !== 'Perdida' && st !== 'Descartada';
    return (g.abertas && aberta) || (g.fechadas && (st === 'Perdida' || st === 'Descartada')) || (g.ganhas && st === 'Ganha');
  }
  function qldAvalia(r){
    var lista = [];
    QLD_REGRAS.forEach(function(g){ if (qldAplica(g, r) && g.falha(r)) lista.push(g); });
    return lista;
  }
  var qldLinhas = {}, qldCsv = [];
  async function loadQualidade(){
    var st = $('qldStatus'); st.textContent = 'Analisando leads…';
    var res = await sb.from('leads').select('*').is('deleted_at', null).order('updated_at', { ascending: false }).limit(2000);
    if (res.error) { st.textContent = 'Não foi possível carregar agora.'; return; }
    var rows = res.data || [], filtro = $('qld-filtro').value, vendF = $('qld-vendedor').value;
    var vends = {}; rows.forEach(function(r){ vends[r.vendedor || '—'] = 1; });
    var selV = $('qld-vendedor'); if (selV.options.length <= 1 || selV.dataset.n !== String(Object.keys(vends).length)) {
      selV.innerHTML = '<option value="">Todos os vendedores</option>' + Object.keys(vends).sort().map(function(v){ return '<option value="' + escapeHtml(v) + '">' + escapeHtml(vn(v)) + '</option>'; }).join('');
      selV.value = vendF; selV.dataset.n = String(Object.keys(vends).length);
    }
    if (vendF) rows = rows.filter(function(r){ return (r.vendedor || '—') === vendF; });
    var cont = {}, analisadas = 0, comCrit = 0, somaComp = 0, itens = [];
    qldLinhas = {};
    rows.forEach(function(r){
      var aplic = QLD_REGRAS.filter(function(g){ return qldAplica(g, r); });
      if (!aplic.length) return;
      analisadas++;
      var falhas = qldAvalia(r), peso = function(a){ return a.reduce(function(t, g){ return t + (4 - g.sev); }, 0); };
      var comp = Math.round((1 - peso(falhas) / peso(aplic)) * 100); somaComp += comp;
      if (falhas.some(function(g){ return g.sev === 1; })) comCrit++;
      falhas.forEach(function(g){ cont[g.id] = (cont[g.id] || 0) + 1; });
      if (falhas.length) { qldLinhas[r.id] = r; itens.push({ r:r, falhas:falhas, comp:comp, score:peso(falhas) }); }
    });
    if (filtro === 'crit') itens = itens.filter(function(i){ return i.falhas.some(function(g){ return g.sev === 1; }); });
    if (filtro === 'lead') itens = itens.filter(function(i){ return i.falhas.some(function(g){ return g.lead; }); });
    itens.sort(function(a, b){ return b.score - a.score; });
    qldCsv = itens;
    st.textContent = '';
    var kp = $('qldKpis'); kp.innerHTML = '';
    kp.appendChild(kpi(analisadas, 'leads analisados'));
    kp.appendChild(kpi(analisadas ? Math.round(somaComp / analisadas) + '%' : '—', 'completude média', null, false, 'Média ponderada: pendências críticas pesam mais'));
    kp.appendChild(kpi(comCrit, 'com pendência crítica', null, true));
    kp.appendChild(kpi(analisadas ? analisadas - itens.length : 0, 'sem nenhuma pendência', null, false, 'Considera o filtro atual'));
    var ordRegras = QLD_REGRAS.filter(function(g){ return cont[g.id]; }).sort(function(a, b){ return a.sev - b.sev || cont[b.id] - cont[a.id]; });
    renderBars($('qldTop'), ordRegras.map(function(g){ return { label:QLD_SEV[g.sev] + ' · ' + g.nome, value:cont[g.id], cls: g.sev === 1 ? 'C' : (g.sev === 2 ? 'B' : '') }; }));
    $('qldTop').classList.toggle('sem-barras', ordRegras.length > 1 && ordRegras.every(function(g){ return cont[g.id] === cont[ordRegras[0].id]; }));
    $('qldTop').querySelectorAll('.bar-label').forEach(function(l){
      var m = /^(Crítico|Importante|Recomendado) · (.*)$/.exec(l.textContent); if (!m) return;
      l.textContent = ''; var sv = document.createElement('small'); sv.className = 'sev'; sv.textContent = m[1]; l.appendChild(sv); l.appendChild(document.createTextNode(m[2]));
    });
    (function(){
      var top = $('qldTop'), rows = top.querySelectorAll('.bar-row'), old = $('qldTopMais'); if (old) old.remove();
      if (rows.length <= 5) return;
      var aberto = false, b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.id = 'qldTopMais';
      function ap(){ rows.forEach(function(r, i){ r.classList.toggle('hidden', !aberto && i >= 5); }); b.textContent = aberto ? 'Ver menos' : 'Ver todas (' + rows.length + ')'; b.setAttribute('aria-expanded', String(aberto)); }
      b.addEventListener('click', function(){ aberto = !aberto; ap(); });
      ap(); top.appendChild(b);
    })();
    var box = $('qldLista'); box.innerHTML = '';
    if (!itens.length) box.textContent = 'Nenhuma inconsistência encontrada.';
    itens.slice(0, 150).forEach(function(i){
      var d = document.createElement('div'); d.className = 'qld-it'; d.tabIndex = 0; d.dataset.id = i.r.id;
      var prim = i.falhas[0];
      d.innerHTML = '<div class="qld-h"><b>' + escapeHtml(i.r.empresa || 'Sem nome') + '</b><span>' + escapeHtml(vn(i.r.vendedor) || '') + ' · ' + escapeHtml(i.r.status || 'Rascunho') + ' · completude ' + i.comp + '%</span></div>' +
        '<div class="qld-ch">' + i.falhas.map(function(g){ return '<span class="qld-c s' + g.sev + '" title="' + escapeHtml(g.acao) + '">' + escapeHtml(g.nome) + '' + '</span>'; }).join('') + '</div>' +
        '<div class="qld-ac">O que fazer: ' + escapeHtml(prim.acao) + '</div>';
      var ch = d.querySelector('.qld-ch'), cs = ch.querySelectorAll('.qld-c');
      if (cs.length > 4) {
        for (var q = 4; q < cs.length; q++) cs[q].classList.add('hidden');
        var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'qld-mais'; mb.textContent = '+' + (cs.length - 4);
        mb.addEventListener('click', function(ev){ ev.stopPropagation(); var abre = ch.classList.toggle('aberto'); cs.forEach(function(c, k){ if (k >= 4) c.classList.toggle('hidden', !abre); }); mb.textContent = abre ? 'menos' : '+' + (cs.length - 4); });
        ch.appendChild(mb);
      }
      box.appendChild(d);
    });
    if (itens.length > 150) { var m = document.createElement('p'); m.className = 'side-note'; m.textContent = 'Mostrando as 150 com mais pendências de ' + itens.length + '.'; box.appendChild(m); }
    var cr = $('qldCriterios'); if (!cr.dataset.ok) {
      cr.dataset.ok = '1';
      cr.innerHTML = '<table class="tbl"><thead><tr><th>Gravidade</th><th>Critério</th><th>Quando se aplica</th><th>Validar com o lead?</th><th>O que fazer</th></tr></thead><tbody>' +
        QLD_REGRAS.map(function(g){ return '<tr><td>' + QLD_SEV[g.sev] + '</td><td>' + escapeHtml(g.nome) + '</td><td>' + (g.abertas ? 'Leads abertos' : g.ganhas ? 'Ganhas' : 'Perdidas/descartadas') + '</td><td>' + (g.lead ? 'Sim' : 'Não, é interno') + '</td><td>' + escapeHtml(g.acao) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
  }
  $('qldLista').addEventListener('click', function(e){
    var it = e.target.closest('.qld-it'); if (it && qldLinhas[it.dataset.id]) openLead(qldLinhas[it.dataset.id]);
  });
  $('qldCsvBtn').addEventListener('click', function(){
    var l = [['Empresa', 'Vendedor', 'Status', 'Completude (%)', 'Pendências', 'Validar com o lead', 'O que fazer']];
    qldCsv.forEach(function(i){ l.push([i.r.empresa, vn(i.r.vendedor), i.r.status, i.comp, i.falhas.map(function(g){ return QLD_SEV[g.sev] + ': ' + g.nome; }).join(' | '), i.falhas.filter(function(g){ return g.lead; }).map(function(g){ return g.nome; }).join(' | '), i.falhas[0].acao]); });
    baixaCsv('qualidade-dados', l);
  });
  $('qld-filtro').addEventListener('change', loadQualidade);
  $('qld-vendedor').addEventListener('change', loadQualidade);
  function showQldView(){ showView('qld'); $('qld-vendedor').parentNode.classList.toggle('hidden', !isGestor); loadQualidade(); }

  // Completude do lead em edição (mesmos critérios da aba Qualidade)
  function renderCompletude(r){
    var chip = $('qldChip'); if (!chip || !QLD_REGRAS) return;
    var row = { status: $('f-status').value || 'Rascunho', classificacao: r.cls, dores: getDores(), created_at: new Date().toISOString() };
    Object.keys(fieldToColumn).forEach(function(id){ var e = $(id); if (e) row[fieldToColumn[id]] = e.value; });
    var aplic = QLD_REGRAS.filter(function(g){ return qldAplica(g, row); });
    if (!aplic.length) { chip.textContent = ''; return; }
    var falhas = aplic.filter(function(g){ return g.falha(row); });
    var peso = function(a){ return a.reduce(function(t, g){ return t + (4 - g.sev); }, 0); };
    var pct = Math.round((1 - peso(falhas) / peso(aplic)) * 100);
    var crit = falhas.filter(function(g){ return g.sev === 1; });
    chip.textContent = 'Completude da ficha: ' + pct + '%' + (falhas.length ? ' · falta: ' + falhas.slice(0, 3).map(function(g){ return g.nome.toLowerCase(); }).join('; ') + (falhas.length > 3 ? ' (+' + (falhas.length - 3) + ')' : '') : ' · lead completo');
    chip.style.color = crit.length ? '#a85a00' : '';
  }
