  var comRankRows = [];
  function tornaClicavel(el, titulo, pred, fonte){
    el.classList.add('clk'); el.tabIndex = 0; el.setAttribute('role', 'button'); el.title = 'Ver os leads';
    var abre = function(){ dashDrill(titulo, pred, fonte); };
    el.addEventListener('click', abre);
    el.addEventListener('keydown', function(ev){ if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abre(); } });
  }
  async function renderFunil(rows){
    var el = $('comFunil'); if (!el) return;
    var r = await sb.from('lead_etapa_hist').select('lead_id,etapa').limit(5000);
    el.innerHTML = '';
    var maxIdx = {};
    if (!r.error) (r.data || []).forEach(function(x){ var i = ETAPAS.indexOf(x.etapa); if (i >= 0 && !(maxIdx[x.lead_id] >= i)) maxIdx[x.lead_id] = i; });
    var etapas = ETAPAS.concat(['Ganha']), cont = etapas.map(function(){ return 0; }), grp = etapas.map(function(){ return []; });
    rows.forEach(function(l){
      var i = l.status === 'Ganha' ? etapas.length - 1 : ETAPAS.indexOf(l.etapa);
      if (maxIdx[l.id] != null && maxIdx[l.id] + 1 > i) i = maxIdx[l.id] + 1;
      if (i < 0) return;
      for (var k = 0; k <= i && k < etapas.length; k++) { cont[k]++; grp[k].push(l); }
    });
    if (!cont[0]) { el.innerHTML = '<p class="side-note">Sem dados no período.</p>'; return; }
    etapas.forEach(function(e, k){
      var row = document.createElement('div'); row.className = 'bar-row funil';
      row.innerHTML = '<span class="bar-label"></span><div class="bar-track"><div class="bar-fill"></div></div><span class="bar-val"></span>';
      row.children[0].textContent = e;
      row.children[1].firstChild.style.width = Math.max(2, cont[k] / cont[0] * 100) + '%';
      row.children[2].innerHTML = '<b>' + cont[k] + '</b>' + (k ? '<small>' + (cont[k - 1] ? Math.round(cont[k] / cont[k - 1] * 100) : 0) + '%</small>' : '');
      if (cont[k]) { row.classList.add('clk'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Ver os leads'; var abre = function(){ dashDrill('Chegaram a ' + e, function(){ return true; }, grp[k]); }; row.addEventListener('click', abre); row.addEventListener('keydown', function(ev){ if (ev.key === 'Enter') abre(); }); }
      el.appendChild(row);
    });
  }
  async function renderTempoEtapa(fonte){
    var ids = fonte.map(function(r){ return r.id; });
    var el = $('comTempoEtapa'); if (!el) return;
    var r = await sb.from('lead_etapa_hist').select('lead_id,etapa,dias').limit(5000);
    el.innerHTML = '';
    if (r.error) { el.innerHTML = '<p class="side-note">Disponível após rodar migration_etapa_hist.sql.</p>'; return; }
    var set = {}; ids.forEach(function(i){ set[i] = 1; });
    var soma = {}, n = {}, quem = {};
    (r.data || []).forEach(function(x){ if (!set[x.lead_id]) return; (quem[x.etapa] = quem[x.etapa] || {})[x.lead_id] = 1; soma[x.etapa] = (soma[x.etapa] || 0) + Number(x.dias); n[x.etapa] = (n[x.etapa] || 0) + 1; });
    var itens = ETAPAS.filter(function(e){ return n[e]; }).map(function(e){ return { label: e, value: Math.round(soma[e] / n[e] * 10) / 10, suffix: ' d', n: n[e] }; });
    if (!itens.length) { el.innerHTML = '<p class="side-note">Ainda sem dados: aparecem conforme os leads avançam de etapa.</p>'; return; }
    var max = Math.max.apply(null, itens.map(function(i){ return i.value; })) || 1;
    itens.forEach(function(i){
      var row = document.createElement('div'); row.className = 'bar-row';
      row.innerHTML = '<span class="bar-label"></span><div class="bar-track"><div class="bar-fill"></div></div><span class="bar-val"></span>';
      row.children[0].textContent = i.label;
      row.children[1].firstChild.style.width = Math.max(2, i.value / max * 100) + '%';
      row.children[2].textContent = i.value + ' d';
      tornaClicavel(row, 'Passaram por ' + i.label, function(l){ return quem[i.label] && quem[i.label][l.id]; }, fonte); row.title = i.n + ' passagem(ns) · clique para ver os leads';
      el.appendChild(row);
    });
  }
  function renderRanking(rows){
    var card = $('comRankCard'); card.classList.toggle('hidden', !isGestor); if (!isGestor) return;
    var por = {};
    rows.forEach(function(r){
      var v = r.vendedor || '—'; var o = por[v] = por[v] || { n:0, abertas:0, valorAberto:0, ganhas:0, perdidas:0, valorGanho:0, ciclos:[] };
      o.n++;
      if (r.status === 'Ganha') { o.ganhas++; o.valorGanho += valorDe(r); o.ciclos.push((new Date(r.updated_at || r.created_at) - new Date(r.created_at)) / 86400000); }
      else if (r.status === 'Perdida') o.perdidas++;
      else if (r.status !== 'Descartada') { o.abertas++; o.valorAberto += valorDe(r); }
    });
    var lista = Object.keys(por).map(function(k){
      var o = por[k]; o.nome = k; var f = o.ganhas + o.perdidas;
      o.taxa = f ? Math.round(o.ganhas / f * 100) : null;
      o.ciclo = o.ciclos.length ? Math.round(o.ciclos.reduce(function(a, b){ return a + b; }, 0) / o.ciclos.length) : null;
      return o;
    }).sort(function(a, b){ return b.valorGanho - a.valorGanho || b.n - a.n; });
    var wrap = $('comRanking');
    if (!lista.length) { wrap.innerHTML = '<p class="side-note">Sem leads no período.</p>'; return; }
    var t = '<table class="tbl"><thead><tr><th>#</th><th>Vendedor</th><th>Leads</th><th>Em aberto</th><th>Valor em aberto</th><th>Ganhas</th><th>Valor ganho</th><th>Taxa de ganho</th><th>Ciclo médio</th></tr></thead><tbody>';
    lista.forEach(function(o, i){
      t += '<tr><td data-l="#">' + (i + 1) + '</td><td data-l="Vendedor"><b>' + escapeHtml(vn(o.nome)) + '</b></td><td data-l="Leads">' + o.n + '</td><td data-l="Em aberto">' + o.abertas +
        '</td><td data-l="Valor em aberto">' + escapeHtml(brl(o.valorAberto)) + '</td><td data-l="Ganhas">' + o.ganhas + '</td><td data-l="Valor ganho">' + escapeHtml(brl(o.valorGanho)) +
        '</td><td data-l="Taxa de ganho">' + (o.taxa == null ? '—' : o.taxa + '%') + '</td><td data-l="Ciclo médio">' + (o.ciclo == null ? '—' : o.ciclo + ' d') + '</td></tr>';
    });
    wrap.innerHTML = t + '</tbody></table>';
    comRankRows = rows;
    wrap.querySelectorAll('tbody tr').forEach(function(tr, i){ var o = lista[i]; tr.classList.add('clk'); tr.title = 'Ver os leads de ' + vn(o.nome); tr.addEventListener('click', function(){ dashDrill('Leads de ' + vn(o.nome), function(l){ return (l.vendedor || '—') === o.nome; }, comRankRows); }); });
  }
  async function loadCom(){
    var st = $('comStatus'); st.textContent = 'Carregando...';
    var probP = loadProb();
    var res = await sb.from('leads').select('*').is('deleted_at', null).order('created_at', { ascending:false }).limit(5000);
    await probP;
    if (res.error) { console.error(res.error); st.textContent = 'Não foi possível carregar o dashboard agora.'; return; }
    st.textContent = '';
    var all = res.data || [], allRaw = all;
    if (isGestor) {
      var vs = $('com-vendedor'), cur = vs.value;
      var nomes = Array.from(new Set(all.map(function(r){ return r.vendedor; }).filter(Boolean))).sort();
      vs.innerHTML = '<option value="">Todos</option>';
      nomes.forEach(function(n){ var o = document.createElement('option'); o.value = n; o.textContent = vn(n); vs.appendChild(o); });
      vs.value = nomes.indexOf(cur) >= 0 ? cur : '';
    }
    $('comVendWrap').classList.toggle('hidden', !isGestor);
    var fv = isGestor ? $('com-vendedor').value : '', fe = $('com-etapa').value;
    all = all.filter(function(r){ return (!fv || r.vendedor === fv) && (!fe || r.etapa === fe); });
    var dias = parseInt($('com-periodo').value, 10);
    var hojeD = new Date(); hojeD.setHours(0,0,0,0);
    var hoje = isoDay(hojeD);
    var corte = isNaN(dias) ? null : new Date(hojeD.getTime() - dias * 86400000);
    var noPeriodo = all.filter(function(r){ return !corte || new Date(r.created_at) >= corte; });
    renderRanking(noPeriodo);
    renderFunil(noPeriodo);
    var FECHADOS = ['Ganha','Perdida','Descartada'];
    var abertas = all.filter(function(r){ return FECHADOS.indexOf(r.status) < 0; });
    lastComAbertas = abertas;
    renderPrevisao(abertas);
    renderMeta(allRaw);
    renderTempoEtapa(all);
    var diasSem = function(r){ return Math.max(0, Math.floor((hojeD - new Date(r.updated_at || r.created_at)) / 86400000)); };
    var atrasada = function(r){ return r.proxima_contato && r.proxima_contato < hoje; };
    var riscos = abertas.filter(function(r){ return r.risco_motivo || atrasada(r); });
    var follow = abertas.filter(function(r){ return atrasada(r) || r.proxima_contato === hoje || r.status === 'Aguardando retorno cliente'; })
      .sort(function(a, b){ return diasSem(b) - diasSem(a); });

    var qual = noPeriodo.filter(function(r){ return r.classificacao === 'A'; }).length;
    var ganhas = noPeriodo.filter(function(r){ return r.status === 'Ganha'; }).length;
    var perdidas = noPeriodo.filter(function(r){ return r.status === 'Perdida'; }).length;
    var pct = function(n, d){ return d ? Math.round(n / d * 100) + '%' : '—'; };
    var kpis = [
      [noPeriodo.length, 'Leads no período', function(){ return true; }, noPeriodo],
      [pct(qual, noPeriodo.length), '% qualificadas (A)', function(r){ return r.classificacao === 'A'; }, noPeriodo],
      [pct(ganhas, ganhas + perdidas), 'Taxa de ganho (Ganha/Perdida)', function(r){ return r.status === 'Ganha' || r.status === 'Perdida'; }, noPeriodo],
      [riscos.length, 'Follow-ups em risco', function(){ return true; }, riscos],
      [brl(abertas.reduce(function(a, r){ return a + (Number(r.valor_oportunidade) || 0); }, 0)), 'Valor em aberto (pipeline)', function(){ return true; }, abertas],
      [brl(abertas.reduce(function(a, r){ return a + valorDe(r) * (Number(probEtapa[r.etapa]) || 0) / 100; }, 0)), 'Previsão ponderada', function(r){ return valorDe(r) * (Number(probEtapa[r.etapa]) || 0) > 0; }, abertas]
    ];
    var kEl = $('comKpis'); kEl.innerHTML = '';
    kpis.forEach(function(k){
      var d = document.createElement('div'); d.className = 'kpi';
      d.innerHTML = '<b>' + escapeHtml(String(k[0])) + '</b><span>' + escapeHtml(k[1]) + '</span>';
      if (k[2]) tornaClicavel(d, k[1], k[2], k[3]);
      kEl.appendChild(d);
    });

    // pipeline
    var pw = $('comPipeline'); pw.innerHTML = '';
    var tbl = document.createElement('table'); tbl.className = 'tbl';
    tbl.innerHTML = '<thead><tr><th>Empresa</th><th>Vendedor</th><th>Próximo passo</th><th>Próx. contato</th><th>Valor</th><th>Na etapa</th></tr></thead>';
    var tb = document.createElement('tbody'), vazias = [];
    ETAPAS.concat(['']).forEach(function(et){
      var items = abertas.filter(function(r){ return (r.etapa || '') === et; });
      if (!items.length && et === '') return;
      if (!items.length) { vazias.push(et); return; }
      var g = document.createElement('tr'); g.className = 'grp';
      var soma = items.reduce(function(a, r){ return a + (Number(r.valor_oportunidade) || 0); }, 0);
      g.innerHTML = '<td colspan="6">' + escapeHtml(et || 'Sem etapa definida') + ' (' + items.length + ')' + (soma ? ' · ' + escapeHtml(brl(soma)) : '') + '</td>';
      tb.appendChild(g);
      items.forEach(function(r){
        var tr = document.createElement('tr'); tr.className = 'row-click'; tr.tabIndex = 0;
        tr.innerHTML = '<td data-l="Empresa">' + escapeHtml(r.empresa || 'Sem nome') + '</td><td data-l="Vendedor">' + escapeHtml(vn(r.vendedor) || '—') + '</td><td data-l="Próximo passo">' +
          escapeHtml(r.proximo_passo || '—') + '</td><td data-l="Próx. contato">' + escapeHtml(r.proxima_contato ? fmtDay(r.proxima_contato) : '—') + '</td><td data-l="Valor">' + escapeHtml(r.valor_oportunidade ? brl(r.valor_oportunidade) : '—') + '</td><td data-l="Na etapa">' + (r.etapa ? escapeHtml((diasEtapa(r) >= 14 ? '⚠ ' : '') + diasEtapa(r) + ' d') : '—') + '</td>';
        tr.addEventListener('click', function(){ openLead(r); });
        tr.addEventListener('keydown', function(e){ if (e.key === 'Enter') openLead(r); });
        tb.appendChild(tr);
      });
    });
    if (vazias.length) { var gv = document.createElement('tr'); gv.className = 'grp vazio'; gv.innerHTML = '<td colspan="6">Sem leads em: ' + escapeHtml(vazias.join(', ')) + '</td>'; tb.appendChild(gv); }
    tbl.appendChild(tb); pw.appendChild(tbl);
    if (!abertas.length) pw.innerHTML = '<p class="side-note">Nenhum lead em aberto.</p>';

    comList($('comRiscos'), riscos, function(r){
      return { meta: r.risco_motivo || ('Contato atrasado desde ' + fmtDay(r.proxima_contato)), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhum risco registrado.');
    comList($('comFollow'), follow, function(r){
      return { alerta: diasSem(r) >= 7, meta: (diasSem(r) >= 7 ? '⚠ ' : '') + diasSem(r) + (diasSem(r) === 1 ? ' dia' : ' dias') + ' sem retorno' + (r.proxima_contato ? ' · próx. contato ' + fmtDay(r.proxima_contato) : '') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.status || 'Rascunho' };
    }, 'Nenhum follow-up pendente.', true);
    comList($('comPend'), abertas.filter(function(r){ return r.pendencia_interna; }), function(r){
      return { meta: r.pendencia_interna + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhuma pendência interna.');
    var fim = isoDay(new Date(hojeD.getTime() + 14 * 86400000));
    comList($('comAgenda'), abertas.filter(function(r){ return r.proxima_contato && r.proxima_contato >= hoje && r.proxima_contato <= fim; })
      .sort(function(a, b){ return a.proxima_contato < b.proxima_contato ? -1 : 1; }), function(r){
      return { meta: fmtDay(r.proxima_contato) + (r.proximo_passo ? ' · ' + r.proximo_passo : '') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nada agendado nos próximos 14 dias.');
  }
  $('com-periodo').addEventListener('change', loadCom);
  $('comExportBtn').addEventListener('click', function(){
    var cols = [['Empresa', function(r){ return r.empresa; }], ['Vendedor', function(r){ return r.vendedor; }], ['Etapa', function(r){ return r.etapa; }],
      ['Próximo passo', function(r){ return r.proximo_passo; }], ['Próximo contato', function(r){ return fmtDay(r.proxima_contato); }],
      ['Valor (R$)', function(r){ return r.valor_oportunidade != null ? Number(r.valor_oportunidade) : ''; }], ['Dias na etapa', function(r){ return r.etapa ? diasEtapa(r) : ''; }],
      ['Risco', function(r){ return r.risco_motivo; }], ['Pendência interna', function(r){ return r.pendencia_interna; }],
      ['Status', function(r){ return r.status; }], ['Classificação', function(r){ return r.classificacao_label; }]];
    var lines = [cols.map(function(c){ return csvCell(c[0]); }).join(';')];
    lastComAbertas.forEach(function(r){ lines.push(cols.map(function(c){ return csvCell(c[1](r)); }).join(';')); });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'pipeline-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });
  $('com-vendedor').addEventListener('change', loadCom);
  $('com-etapa').addEventListener('change', loadCom);

  var KANBAN_STATUSES = ['Rascunho','Em andamento','Aguardando retorno cliente','Em nutrição'];
  async function loadKanban(){
    var col = $('dashKanban');
    col.innerHTML = 'Carregando...';
    var res = await sb.from('leads').select('*').is('deleted_at', null).in('status', KANBAN_STATUSES)
      .order('created_at', { ascending:false }).limit(300);
    if (res.error) { console.error(res.error); col.textContent = 'Não foi possível carregar o funil agora.'; return; }
    var rows = res.data || [];
    col.innerHTML = '';
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    KANBAN_STATUSES.forEach(function(st){
      var colEl = document.createElement('div'); colEl.className = 'kanban-col';
      var h = document.createElement('h3'); h.textContent = st; colEl.appendChild(h);
      var items = rows.filter(function(r){ return (r.status || 'Rascunho') === st; });
      if (!items.length) {
        var vazio = document.createElement('div'); vazio.className = 'side-note'; vazio.style.margin = '0';
        vazio.textContent = 'Vazio'; colEl.appendChild(vazio);
      }
      items.forEach(function(row){
        var atrasado = false;
        if (row.proxima_contato) { atrasado = new Date(row.proxima_contato + 'T00:00:00') < hoje; }
        var card = document.createElement('div'); card.className = 'kanban-card' + (atrasado ? ' atrasado' : '');
        card.innerHTML =
          '<div class="kc-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
          '<div class="kc-meta' + (atrasado ? ' atrasado' : '') + '">' +
          escapeHtml(row.proxima_contato ? (atrasado ? 'Atrasado: ' : 'Contato: ') + fmtDay(row.proxima_contato) : (vn(row.vendedor) || '')) +
          '</div>';
        card.addEventListener('click', function(){ openLead(row); });
        colEl.appendChild(card);
      });
      col.appendChild(colEl);
    });
  }

  crits.forEach(function(c){
    document.querySelector('.crit[data-crit="'+c+'"]').addEventListener('change', computeAndRender);
  });
  $('flag-financeiro').addEventListener('change', computeAndRender);
  $('flag-aderencia').addEventListener('change', computeAndRender);

  $('newBtn').addEventListener('click', function(){ if (!confirmDiscard()) return; clearForm(); showView('cad'); setSaveStatus('Lead em branco pronto para um novo lead.'); });

  // Modo offline: leads novos ficam numa fila local e são enviadas quando o sinal volta.
  var FILA_KEY = 'filaOffline';
