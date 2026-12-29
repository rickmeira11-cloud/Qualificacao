  // ---------- PAINEL ----------
  function renderBars(container, items){
    container.innerHTML = '';
    var max = items.reduce(function(m, i){ return Math.max(m, i.value); }, 0);
    if (!items.length || !max) { container.textContent = 'Sem dados no período.'; return; }
    items.forEach(function(i){
      var row = document.createElement('div'); row.className = 'bar-row';
      var lab = document.createElement('span'); lab.className = 'bar-label'; lab.textContent = i.label; lab.title = i.label;
      var track = document.createElement('div'); track.className = 'bar-track';
      var fill = document.createElement('div'); fill.className = 'bar-fill' + (i.cls ? ' ' + i.cls : '');
      fill.style.width = (i.value / max * 100) + '%';
      track.appendChild(fill);
      var val = document.createElement('span'); val.className = 'bar-val'; val.textContent = i.value;
      if (i.pred) { row.classList.add('clk'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Ver os leads'; var abre = (function(t, pr){ return function(){ dashDrill(t, pr); }; })(i.titulo || i.label, i.pred); row.addEventListener('click', abre); row.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } }); }
      row.appendChild(lab); row.appendChild(track); row.appendChild(val);
      container.appendChild(row);
    });
  }

  function kpi(valor, rotulo, deltaPct, menorEhMelhor, dica, pred){
    var d = document.createElement('div'); d.className = 'kpi'; if (dica) d.title = dica;
    if (pred) { d.classList.add('clk'); d.tabIndex = 0; d.setAttribute('role', 'button'); d.title = (dica ? dica + ' · ' : '') + 'clique para ver os leads'; d.addEventListener('click', function(){ dashDrill(rotulo, pred); }); d.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dashDrill(rotulo, pred); } }); }
    var b = document.createElement('b'); b.textContent = valor;
    if (deltaPct != null && isFinite(deltaPct)) {
      var efetivo = menorEhMelhor ? -deltaPct : deltaPct;
      var arrow = document.createElement('span');
      arrow.textContent = ' ' + (deltaPct > 0 ? '▲' : deltaPct < 0 ? '▼' : '—') + ' ' + Math.abs(Math.round(deltaPct)) + '%';
      arrow.style.fontSize = '0.72rem';
      arrow.style.color = efetivo > 0 ? 'var(--good)' : efetivo < 0 ? 'var(--bad)' : 'var(--text-dim)';
      b.appendChild(arrow);
    }
    var s = document.createElement('span'); s.textContent = rotulo;
    d.appendChild(b); d.appendChild(s);
    return d;
  }
  function pctDelta(atual, anterior){
    if (anterior == null || !isFinite(anterior) || anterior === 0) return null;
    if (atual == null || !isFinite(atual)) return null;
    return (atual - anterior) / Math.abs(anterior) * 100;
  }

  var dashSeq = 0;
  function agregarResumo(rows){
    var A = 0, ganhas = 0, fechadas = 0, ciclos = [];
    rows.forEach(function(r){
      if (r.classificacao === 'A') A++;
      if (r.status === 'Ganha' || r.status === 'Perdida') {
        fechadas++;
        if (r.status === 'Ganha') ganhas++;
        if (r.created_at && r.updated_at) {
          var d = (new Date(r.updated_at) - new Date(r.created_at)) / 86400000;
          if (d >= 0) ciclos.push(d);
        }
      }
    });
    var gv = rows.filter(function(r){ return r.status === 'Ganha'; }).reduce(function(t, r){ return t + (Number(r.valor_oportunidade) || 0); }, 0);
    return {
      ganhoValor: gv,
      n: rows.length,
      pctA: rows.length ? A / rows.length * 100 : null,
      winRate: fechadas ? ganhas / fechadas * 100 : null,
      cicloMedio: ciclos.length ? ciclos.reduce(function(a, b){ return a + b; }, 0) / ciclos.length : null
    };
  }

  var dashRows = [];
  $('dashPrintBtn').addEventListener('click', function(){ window.print(); });
  async function loadDash(){
    var seq = ++dashSeq;
    var dias = $('dash-periodo').value;
    $('dashStatus').textContent = 'Carregando...';
    var colsBase = 'vendedor,classificacao,status,total,canal,created_at,updated_at,faturamento_faixa,num_usuarios,id,empresa,contato,motivo_perda,proxima_contato,segmento,etapa,valor_oportunidade';
    var buildQ = function(cols){
      var qq = sb.from('leads').select(cols).is('deleted_at', null).limit(5000);
      if (dias) qq = qq.gte('created_at', new Date(Date.now() - parseInt(dias, 10) * 86400000).toISOString());
      return qq;
    };
    var riscoQ = sb.from('leads').select('id', { count:'exact', head:true }).is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').is('proxima_contato', null);
    var anteriorPromise = null;
    if (dias) {
      var diasNum = parseInt(dias, 10);
      var inicioAnterior = new Date(Date.now() - diasNum * 2 * 86400000).toISOString();
      var fimAnterior = new Date(Date.now() - diasNum * 86400000).toISOString();
      anteriorPromise = sb.from('leads').select('classificacao,status,created_at,updated_at,valor_oportunidade').is('deleted_at', null)
        .gte('created_at', inicioAnterior).lt('created_at', fimAnterior).limit(5000);
    }
    var res = await buildQ(colsBase + ',concorrente,tags,fluxo');
    if (res.error) res = await buildQ(colsBase + ',concorrente,tags');
    if (res.error) res = await buildQ(colsBase + ',concorrente');
    if (res.error) res = await buildQ(colsBase); // coluna "concorrente" ainda não criada (migration_comercial2.sql)
    var riscoRes = await riscoQ;
    var anteriorRes = anteriorPromise ? await anteriorPromise : null;
    if (seq !== dashSeq) return;
    if (res.error) { console.error(res.error); $('dashStatus').textContent = 'Não foi possível carregar o painel agora.'; return; }
    var rows = res.data || []; dashRows = rows;
    $('dashStatus').textContent = rows.length >= 5000 ? 'Mostrando as 5000 leads mais recentes do período.' : '';
    var concorr = {}, cls = { A:0, B:0, C:0, I:0 }, clsFechadas = {}, st = {}, vend = {}, vendFechadas = {}, canal = {}, canalFechadas = {}, porte = {}, seg = {}, segFechadas = {}, motivo = {}, soma = 0, ciclos = [];
    rows.forEach(function(r){
      if (cls[r.classificacao] != null) cls[r.classificacao]++;
      var k = r.status || 'Rascunho'; st[k] = (st[k] || 0) + 1;
      var v = r.vendedor || '—'; vend[v] = (vend[v] || 0) + 1;
      var c = r.canal || 'Não informado'; canal[c] = (canal[c] || 0) + 1;
      var p = classifyPorte(r.faturamento_faixa, r.num_usuarios) || 'Não informado'; porte[p] = (porte[p] || 0) + 1;
      var sg = r.segmento || 'Não informado'; seg[sg] = (seg[sg] || 0) + 1;
      soma += r.total || 0;
      if (r.status === 'Ganha' || r.status === 'Perdida') {
        var ck = r.classificacao || 'I';
        if (!clsFechadas[ck]) clsFechadas[ck] = { ganhas:0, total:0 };
        clsFechadas[ck].total++;
        if (r.status === 'Ganha') clsFechadas[ck].ganhas++;
        if (!vendFechadas[v]) vendFechadas[v] = { ganhas:0, total:0 };
        vendFechadas[v].total++;
        if (r.status === 'Ganha') vendFechadas[v].ganhas++;
        if (!segFechadas[sg]) segFechadas[sg] = { ganhas:0, total:0 };
        segFechadas[sg].total++;
        if (r.status === 'Ganha') segFechadas[sg].ganhas++;
        if (!canalFechadas[c]) canalFechadas[c] = { ganhas:0, total:0 };
        canalFechadas[c].total++;
        if (r.status === 'Ganha') canalFechadas[c].ganhas++;
      }
      if ((r.status === 'Perdida' || r.status === 'Descartada') && r.concorrente) {
        var cn = r.concorrente.trim(); concorr[cn] = (concorr[cn] || 0) + 1;
      }
      if ((r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda) {
        motivo[r.motivo_perda] = (motivo[r.motivo_perda] || 0) + 1;
      }
      if ((r.status === 'Ganha' || r.status === 'Perdida') && r.created_at && r.updated_at) {
        var dias2 = (new Date(r.updated_at) - new Date(r.created_at)) / 86400000;
        if (dias2 >= 0) ciclos.push(dias2);
      }
    });
    var fechadas = (st['Ganha'] || 0) + (st['Perdida'] || 0);
    var cicloMedio = ciclos.length ? Math.round(ciclos.reduce(function(a, b){ return a + b; }, 0) / ciclos.length) : null;
    var anterior = anteriorRes && !anteriorRes.error ? agregarResumo(anteriorRes.data || []) : null;
    var pctA = rows.length ? cls.A / rows.length * 100 : null;
    var winRate = fechadas ? (st['Ganha'] || 0) / fechadas * 100 : null;
    var kp = $('dashKpis'); kp.innerHTML = '';
    kp.appendChild(kpi(rows.length, 'leads no período', anterior ? pctDelta(rows.length, anterior.n) : null, false, null, function(){ return true; }));
    kp.appendChild(kpi(pctA != null ? Math.round(pctA) + '%' : '—', 'qualificadas (A)', anterior ? pctDelta(pctA, anterior.pctA) : null, false, null, function(r){ return r.classificacao === 'A'; }));
    kp.appendChild(kpi(winRate != null ? Math.round(winRate) + '%' : '—', 'taxa de ganho', anterior ? pctDelta(winRate, anterior.winRate) : null, false, 'Ganhas / (ganhas + perdidas)', dgFech));
    kp.appendChild(kpi(cicloMedio != null ? cicloMedio + ' dias' : '—', 'ciclo médio até fechar', anterior ? pctDelta(cicloMedio, anterior.cicloMedio) : null, true));
    kp.appendChild(kpi(rows.filter(function(r){ return dgAberta(r) && !r.proxima_contato; }).length, 'sem próximo contato', null, true, 'Leads abertos do período', function(r){ return dgAberta(r) && !r.proxima_contato; }));
    if (dias) {
      $('dashStatus').textContent = (rows.length >= 5000 ? 'Mostrando as 5000 leads mais recentes do período. ' : '') + 'Variação vs. os ' + dias + ' dias anteriores.';
    }
    renderBars($('dashClass'), [
      { label:'A — Qualificado', value:cls.A, cls:'A', pred:function(r){ return r.classificacao === 'A'; } }, { label:'B — Maturação', value:cls.B, cls:'B', pred:function(r){ return r.classificacao === 'B'; } },
      { label:'C — Desqualificado', value:cls.C, cls:'C', pred:function(r){ return r.classificacao === 'C'; } }, { label:'Incompleta', value:cls.I, cls:'I', pred:function(r){ return r.classificacao === 'I'; } }
    ]);
    var ordem = ['Rascunho','Em andamento','Aguardando retorno cliente','Em nutrição','Ganha','Perdida','Descartada'];
    renderBars($('dashStatusBars'), ordem.filter(function(k){ return st[k]; }).map(function(k){
      var pct = rows.length ? Math.round(st[k] / rows.length * 100) : 0;
      return { label:k + ' — ' + pct + '%', titulo:'Status: ' + k, value:st[k], pred:function(r){ return (r.status || 'Rascunho') === k; } };
    }));
    var tg = {};
    rows.forEach(function(r){ String(r.tags || '').split(',').forEach(function(t){ t = t.trim(); if (t) tg[t] = (tg[t] || 0) + 1; }); });
    var tgOrd = Object.keys(tg).sort(function(a, b){ return tg[b] - tg[a]; }).slice(0, 12);
    if (tgOrd.length) renderBars($('dashTags'), tgOrd.map(function(k){ return { label:k, titulo:'Tag: ' + k, value:tg[k], pred:function(r){ return String(r.tags || '').split(',').map(function(t){ return t.trim(); }).indexOf(k) >= 0; } }; })); else $('dashTags').textContent = 'Nenhuma tag nos leads do período.';
    renderBars($('dashCanal'), Object.keys(canal).sort(function(a, b){ return canal[b] - canal[a]; })
      .map(function(k){ return { label:k, titulo:'Canal: ' + k, value:canal[k], pred:function(r){ return (r.canal || 'Não informado') === k; } }; }));
    var canalWin = Object.keys(canalFechadas).filter(function(c){ return canalFechadas[c].total > 0; })
      .map(function(c){ return { c:c, pct:Math.round(canalFechadas[c].ganhas / canalFechadas[c].total * 100), n:canalFechadas[c].total }; })
      .sort(function(a, b){ return b.pct - a.pct; });
    renderBars($('dashCanalWin'), canalWin.map(function(x){ return { label:x.c + ' (' + x.n + ' fechadas)', titulo:'Fechadas · canal ' + x.c, value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.canal || 'Não informado') === x.c; } }; }));
    var FL = {};
    rows.forEach(function(r){ var k = fluxoDe(r) || 'Não definido'; var o = FL[k] || (FL[k] = { n:0, f:0, g:0, v:0 }); o.n++; if (dgFech(r)) { o.f++; if (r.status === 'Ganha') { o.g++; o.v += dgVal(r) || 0; } } });
    var flKeys = Object.keys(FL).sort(function(a, b){ return FL[b].n - FL[a].n; });
    renderBars($('dashFluxo'), flKeys.map(function(k){ return { label:k, titulo:'Tipo de lead: ' + k, value:FL[k].n, pred:function(r){ return (fluxoDe(r) || 'Não definido') === k; } }; }));
    var flWin = flKeys.filter(function(k){ return FL[k].f > 0; });
    renderBars($('dashFluxoWin'), flWin.map(function(k){ return { label:k + ' (' + FL[k].f + ' fechadas · ' + brl(FL[k].v) + ')', titulo:'Fechadas · ' + k, value:Math.round(FL[k].g / FL[k].f * 100), cls:'A', pred:function(r){ return dgFech(r) && (fluxoDe(r) || 'Não definido') === k; } }; }));
    if (!flWin.length) $('dashFluxoWin').textContent = 'Sem leads fechados no período.';
    renderBars($('dashSeg'), Object.keys(seg).sort(function(a, b){ return seg[b] - seg[a]; }).map(function(k){ return { label:k, titulo:'Segmento: ' + k, value:seg[k], pred:function(r){ return (r.segmento || 'Não informado') === k; } }; }));
    var segWin = Object.keys(segFechadas).map(function(k){ return { k:k, pct:Math.round(segFechadas[k].ganhas / segFechadas[k].total * 100), n:segFechadas[k].total }; })
      .sort(function(a, b){ return b.pct - a.pct; });
    renderBars($('dashSegWin'), segWin.map(function(x){ return { label:x.k + ' (' + x.n + ' fechadas)', titulo:'Fechadas · segmento ' + x.k, value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.segmento || 'Não informado') === x.k; } }; }));
    if (!segWin.length) $('dashSegWin').textContent = 'Sem leads fechados no período.';
    var CLS_NOMES = { A:'A — Qualificado', B:'B — Maturação', C:'C — Desqualificado', I:'Incompleta' };
    var clsWin = ['A','B','C','I'].filter(function(k){ return clsFechadas[k]; }).map(function(k){
      return { label:CLS_NOMES[k] + ' (' + clsFechadas[k].total + ' fechadas)', value:Math.round(clsFechadas[k].ganhas / clsFechadas[k].total * 100), cls:k, titulo:'Fechadas · classe ' + k, pred:function(r){ return dgFech(r) && (r.classificacao || 'I') === k; } };
    });
    renderBars($('dashClassWin'), clsWin);
    if (!clsWin.length) $('dashClassWin').textContent = 'Sem leads fechados no período.';
    if (!canalWin.length) $('dashCanalWin').textContent = 'Sem leads fechados no período.';
    var motivoOrdenado = Object.keys(motivo).sort(function(a, b){ return motivo[b] - motivo[a]; });
    renderBars($('dashMotivoPerda'), motivoOrdenado.map(function(m){ return { label:m, titulo:'Motivo de perda: ' + m, value:motivo[m], cls:'C', pred:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda === m; } }; }));
    if (!motivoOrdenado.length) $('dashMotivoPerda').textContent = 'Sem motivo registrado no período.';
    var concOrd = Object.keys(concorr).sort(function(a, b){ return concorr[b] - concorr[a]; });
    renderBars($('dashConcorrentes'), concOrd.map(function(k){ return { label:k, titulo:'Perdas para ' + k, value:concorr[k], cls:'C', pred:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && String(r.concorrente || '').trim() === k; } }; }));
    if (!concOrd.length) $('dashConcorrentes').textContent = 'Sem concorrente registrado no período.';
    var porteOrdem = ['Pequeno','Médio','Grande','Não informado'];
    renderBars($('dashPorte'), porteOrdem.filter(function(k){ return porte[k]; }).map(function(k){ return { label:k, titulo:'Porte: ' + k, value:porte[k], pred:function(r){ return (classifyPorte(r.faturamento_faixa, r.num_usuarios) || 'Não informado') === k; } }; }));
    try { renderDashGestor(rows, { anterior: anterior }); renderResumoSemana(); } catch (e) { console.error(e); }
    if (isGestor) {
      renderBars($('dashVend'), Object.keys(vend).sort(function(a, b){ return vend[b] - vend[a]; })
        .map(function(k){ return { label:vn(k), titulo:'Vendedor: ' + vn(k), value:vend[k], pred:function(r){ return (r.vendedor || '—') === k; } }; }));
      var vendWin = Object.keys(vendFechadas).filter(function(v){ return vendFechadas[v].total > 0; })
        .map(function(v){ return { v:v, pct:Math.round(vendFechadas[v].ganhas / vendFechadas[v].total * 100), n:vendFechadas[v].total }; })
        .sort(function(a, b){ return b.pct - a.pct; });
      renderBars($('dashVendWin'), vendWin.map(function(x){ return { label:vn(x.v) + ' (' + x.n + ' fechadas)', titulo:'Fechadas · ' + vn(x.v), value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.vendedor || '—') === x.v; } }; }));
      if (!vendWin.length) $('dashVendWin').textContent = 'Sem leads fechados no período.';
    }
  }

  // Limite de dias sem atualização varia por porte: empresa pequena decide rápido (silêncio pesa mais cedo),
  // grande leva mais tempo naturalmente entre contatos.
  var LEADS_FRIOS_DIAS_POR_PORTE = { 'Pequeno':3, 'Médio':7, 'Grande':14 };
  var LEADS_FRIOS_DIAS_PADRAO = 7;
  async function loadLeadsFrios(){
    var cont = $('dashLeadsFrios');
    $('leadsFriosDiasLabel').textContent = 'Leads em aberto sem atualização há mais tempo que o limite do porte (Pequeno: ' +
      LEADS_FRIOS_DIAS_POR_PORTE['Pequeno'] + 'd · Médio: ' + LEADS_FRIOS_DIAS_POR_PORTE['Médio'] + 'd · Grande: ' + LEADS_FRIOS_DIAS_POR_PORTE['Grande'] + 'd). Clique para abrir.';
    cont.innerHTML = 'Carregando...';
    var res = await sb.from('leads').select('*').is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').order('updated_at', { ascending:true }).limit(300);
    if (res.error) { console.error(res.error); cont.textContent = 'Não foi possível carregar os leads frios agora.'; return; }
    var rows = (res.data || []).map(function(r){
      var ref = r.updated_at || r.created_at;
      var porte = classifyPorte(r.faturamento_faixa, r.num_usuarios);
      var limiteDias = LEADS_FRIOS_DIAS_POR_PORTE[porte] || LEADS_FRIOS_DIAS_PADRAO;
      var diasParado = ref ? Math.floor((Date.now() - new Date(ref).getTime()) / 86400000) : -1;
      return { row:r, porte:porte, diasParado:diasParado, limiteDias:limiteDias };
    }).filter(function(x){ return x.diasParado >= x.limiteDias; });
    cont.innerHTML = '';
    if (!rows.length) { cont.innerHTML = '<p class="side-note">Nenhum lead frio no momento.</p>'; return; }
    rows.forEach(function(x){
      var row = x.row;
      var sugestao = (row.status === 'Em andamento' && x.diasParado >= 15) ? ' · sugestão: mover para Em nutrição' : '';
      var item = document.createElement('div'); item.className = 'hist-item'; item.style.cursor = 'pointer';
      item.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
        '<div class="hist-meta atrasado">' + x.diasParado + ' dias sem atualização (limite ' + x.limiteDias + 'd' + (x.porte ? ', porte ' + x.porte : '') + ') · ' + escapeHtml(row.status || 'Rascunho') +
        (row.vendedor ? ' · ' + escapeHtml(vn(row.vendedor)) : '') + escapeHtml(sugestao) + '</div></div>';
      item.addEventListener('click', function(){ openLead(row); });
      cont.appendChild(item);
    });
  }
  $('dash-periodo').addEventListener('change', loadDash);

  var ETAPAS = ['Primeiro contato','Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura'];
  function isoDay(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function diasEtapa(r){ return Math.max(0, Math.floor((Date.now() - new Date(r.etapa_desde || r.updated_at || r.created_at)) / 86400000)); }
  var lastComAbertas = [];
  var PROB_PADRAO = { 'Primeiro contato':10, 'Diagnóstico':15, 'Demonstração':25, 'Negociação':50, 'Proposta enviada':70, 'Aguardando assinatura':90 };
  var probEtapa = Object.assign({}, PROB_PADRAO);
  async function loadProb(){
    var r = await sb.from('config_comercial').select('value').eq('key', 'prob_etapa').maybeSingle();
    if (!r.error && r.data && r.data.value) probEtapa = Object.assign({}, PROB_PADRAO, r.data.value);
  }
  function valorDe(r){ return Number(r.valor_oportunidade) || 0; }
  async function taxaHistorica(){
    var a = await sb.from('leads').select('id,status,etapa').is('deleted_at', null).limit(5000);
    var h = await sb.from('lead_etapa_hist').select('lead_id,etapa').limit(5000);
    var out = {};
    if (a.error) return out;
    var max = {};
    if (!h.error) (h.data || []).forEach(function(x){ var i = ETAPAS.indexOf(x.etapa); if (i >= 0 && !(max[x.lead_id] >= i)) max[x.lead_id] = i; });
    var tot = {}, gan = {};
    (a.data || []).forEach(function(l){
      var fechada = l.status === 'Ganha' || l.status === 'Perdida' || l.status === 'Descartada';
      if (!fechada) return;
      var i = ETAPAS.indexOf(l.etapa); if (l.status === 'Ganha') i = ETAPAS.length;
      if (max[l.id] != null && max[l.id] + 1 > i) i = max[l.id] + 1;
      for (var k = 0; k <= i && k < ETAPAS.length; k++) { var e = ETAPAS[k]; tot[e] = (tot[e] || 0) + 1; if (l.status === 'Ganha') gan[e] = (gan[e] || 0) + 1; }
    });
    ETAPAS.forEach(function(e){ if (tot[e]) out[e] = { n: tot[e], pct: Math.round((gan[e] || 0) / tot[e] * 100) }; });
    return out;
  }
  function renderPrevisao(abertas){
    var wrap = $('comPrevisao'); wrap.innerHTML = '';
    var tbl = document.createElement('table'); tbl.className = 'tbl';
    tbl.innerHTML = '<thead><tr><th>Etapa</th><th>Probabilidade</th><th>Histórico real</th><th>Valor em aberto</th><th>Ponderado</th></tr></thead>';
    var tb = document.createElement('tbody'), totV = 0, totP = 0;
    ETAPAS.forEach(function(et){
      var v = abertas.filter(function(r){ return r.etapa === et; }).reduce(function(a, r){ return a + valorDe(r); }, 0);
      var p = Number(probEtapa[et]) || 0; totV += v; totP += v * p / 100;
      var tr = document.createElement('tr');
      tr.innerHTML = '<td data-l="Etapa">' + escapeHtml(et) + '</td><td data-l="Probabilidade">' +
        (isGestor ? '<span class="pct-wrap"><input type="number" min="0" max="100" step="1" data-etapa="' + escapeHtml(et) + '" value="' + p + '" style="width:80px; margin:0; padding:5px 6px;" aria-label="Probabilidade de ' + escapeHtml(et) + ' em %"> %</span>' : p + '%') +
        '</td><td data-l="Histórico real" data-hist="' + escapeHtml(et) + '">…</td><td data-l="Valor em aberto">' + escapeHtml(brl(v)) + '</td><td data-l="Ponderado">' + escapeHtml(brl(v * p / 100)) + '</td>';
      tornaClicavel(tr.firstChild, 'Em aberto · ' + et, function(r){ return r.etapa === et; }, abertas);
      tb.appendChild(tr);
    });
    var f = document.createElement('tr'); f.className = 'grp';
    f.innerHTML = '<td colspan="3">Total</td><td>' + escapeHtml(brl(totV)) + '</td><td>' + escapeHtml(brl(totP)) + '</td>'; tb.appendChild(f);
    tbl.appendChild(tb); wrap.appendChild(tbl);
    taxaHistorica().then(function(t){
      ETAPAS.forEach(function(et){
        var td = tbl.querySelector('td[data-hist="' + et + '"]'); if (!td) return;
        var x = t[et];
        td.textContent = x && x.n >= 5 ? x.pct + '% (' + x.n + ' fechadas)' : 'sem base';
        td.title = 'Das leads que passaram por esta etapa e já fecharam, % que foi Ganha. Mínimo de 5 fechadas.';
        if (x && x.n >= 5) td.dataset.pct = x.pct;
      });
    });
    if (isGestor) {
      var bh = document.createElement('button'); bh.type = 'button'; bh.className = 'copy-btn'; bh.style.marginRight = '8px'; bh.textContent = 'Usar histórico real';
      bh.addEventListener('click', function(){
        wrap.querySelectorAll('td[data-pct]').forEach(function(td){
          var i = wrap.querySelector('input[data-etapa="' + td.dataset.hist + '"]'); if (i) i.value = td.dataset.pct;
        });
        $('comPrevisaoMsg').textContent = 'Valores preenchidos. Clique em "Salvar probabilidades" para aplicar.';
      });
      wrap.appendChild(bh);
    }
    if (isGestor) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.textContent = 'Salvar probabilidades';
      b.addEventListener('click', async function(){
        var obj = {};
        wrap.querySelectorAll('input[data-etapa]').forEach(function(i){ obj[i.dataset.etapa] = Math.min(100, Math.max(0, parseInt(i.value, 10) || 0)); });
        var r = await sb.from('config_comercial').upsert({ key:'prob_etapa', value:obj, updated_at:new Date().toISOString() });
        $('comPrevisaoMsg').textContent = r.error ? 'Não foi possível salvar (rode migration_metas_previsao.sql).' : 'Probabilidades salvas.';
        if (!r.error) { probEtapa = Object.assign({}, PROB_PADRAO, obj); loadCom(); }
      });
      wrap.appendChild(b);
    }
  }
  function diasUteisMes(){
    var d = new Date(), y = d.getFullYear(), m = d.getMonth(), hoje = d.getDate();
    var total = 0, passados = 0, restantes = 0, ult = new Date(y, m + 1, 0).getDate();
    for (var i = 1; i <= ult; i++) {
      var w = new Date(y, m, i).getDay(); if (w === 0 || w === 6) continue;
      total++; if (i < hoje) passados++; else restantes++;
    }
    return { total: total, passados: passados, restantes: restantes };
  }
  function ritmoMeta(g, m){
    if (!m) return '';
    var u = diasUteisMes(), falta = Math.max(0, m - g);
    if (falta === 0) return '<div class="side-note" style="margin:0 0 6px;">✅ Meta batida.</div>';
    var esperado = u.total ? m * u.passados / u.total : 0;
    var ok = g >= esperado, dif = Math.abs(g - esperado);
    var chip = '<span class="hist-pill ' + (ok ? 'A' : 'C') + '">' + (ok ? 'acima do ritmo' : 'abaixo do ritmo') + '</span>';
    var txt = u.restantes ? 'Faltam ' + escapeHtml(brl(falta)) + ' em ' + u.restantes + ' dia(s) útil(eis) (' + escapeHtml(brl(falta / u.restantes)) + '/dia).' : 'Faltaram ' + escapeHtml(brl(falta)) + ' no mês.';
    return '<div class="side-note" style="margin:0 0 6px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' + chip + '<span>' + txt + ' ' + (ok ? '+' : '−') + escapeHtml(brl(dif)) + ' vs. ritmo esperado.</span></div>';
  }
  function projecaoMeta(g, m){
    var u = diasUteisMes(); if (!u.passados || !g) return '';
    var proj = g / u.passados * u.total;
    return '<div class="side-note" style="margin:0 0 6px;">Projeção no ritmo atual: ' + escapeHtml(brl(proj)) + (m ? ' (' + Math.round(proj / m * 100) + '% da meta)' : '') + '.</div>';
  }
  async function renderMeta(allRaw){
    var box = $('comMeta'); box.innerHTML = '';
    var d = new Date(); var mesIni = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
    var ini = new Date(mesIni + 'T00:00:00');
    var res = await sb.from('metas').select('vendedor,valor').eq('mes', mesIni);
    var metas = {}; if (!res.error) (res.data || []).forEach(function(m){ metas[m.vendedor] = Number(m.valor) || 0; });
    var ganho = {}, nomes = {};
    allRaw.forEach(function(r){
      if (r.vendedor) nomes[r.vendedor] = 1;
      if (r.status === 'Ganha' && new Date(r.updated_at || r.created_at) >= ini) ganho[r.vendedor || '—'] = (ganho[r.vendedor || '—'] || 0) + valorDe(r);
    });
    Object.keys(metas).forEach(function(k){ nomes[k] = 1; });
    var lista = isGestor ? Object.keys(nomes).sort() : [firstNameFromEmail(currentLoginEmail)];
    if (!lista.length) { box.innerHTML = '<p class="side-note">Sem vendedores no período.</p>'; return; }
    if (isGestor && lista.length > 1) {
      var tg = lista.reduce(function(t, n){ return t + (ganho[n] || 0); }, 0), tm = lista.reduce(function(t, n){ return t + (metas[n] || 0); }, 0), tp = tm ? Math.min(100, Math.round(tg / tm * 100)) : 0;
      var tot = document.createElement('div'); tot.style.cssText = 'margin:6px 0 14px; padding-bottom:10px; border-bottom:1px solid var(--border,#e2e2ee);';
      tot.innerHTML = '<div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.92rem;"><b>Equipe</b><span>' + escapeHtml(brl(tg)) + (tm ? ' de ' + escapeHtml(brl(tm)) + ' (' + tp + '%)' : ' · sem meta definida') + '</span></div><div class="bar-track" style="margin:6px 0;"><div class="bar-fill A" style="width:' + tp + '%"></div></div>' + ritmoMeta(tg, tm) + projecaoMeta(tg, tm);
      tornaClicavel(tot.firstChild, 'Ganhas no mês · equipe', function(r){ return r.status === 'Ganha' && new Date(r.updated_at || r.created_at) >= ini; }, allRaw);
      box.appendChild(tot);
    }
    lista.forEach(function(nome){
      var g = ganho[nome] || 0, m = metas[nome] || 0, pct = m ? Math.min(100, Math.round(g / m * 100)) : 0;
      var row = document.createElement('div'); row.style.cssText = 'margin:10px 0;';
      row.innerHTML = '<div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.88rem;"><b>' + escapeHtml(vn(nome)) + '</b><span>' +
        escapeHtml(brl(g)) + (m ? ' de ' + escapeHtml(brl(m)) + ' (' + pct + '%)' : ' · sem meta definida') + '</span></div>' +
        '<div class="bar-track" style="margin:6px 0;"><div class="bar-fill A" style="width:' + pct + '%"></div></div>' + ritmoMeta(g, m) + projecaoMeta(g, m);
      tornaClicavel(row.firstChild, 'Ganhas no mês · ' + vn(nome), function(r){ return r.status === 'Ganha' && (r.vendedor || '—') === nome && new Date(r.updated_at || r.created_at) >= ini; }, allRaw);
      if (isGestor) {
        var inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1000'; inp.value = m || ''; inp.placeholder = 'Meta (R$)';
        inp.style.cssText = 'width:150px; margin:0; padding:5px 6px;'; inp.setAttribute('aria-label', 'Meta do mês de ' + nome);
        var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.style.cssText = 'margin:0 0 0 6px;'; b.textContent = 'Salvar meta';
        b.addEventListener('click', async function(){
          var v = Math.max(0, Number(inp.value) || 0);
          var r = await sb.from('metas').upsert({ vendedor:nome, mes:mesIni, valor:v, updated_at:new Date().toISOString() });
          $('comMetaMsg').textContent = r.error ? 'Não foi possível salvar (rode migration_metas_previsao.sql).' : 'Meta de ' + nome + ' salva.';
          if (!r.error) { renderMeta(allRaw); logAtividade('metas', 'alterou a meta de ' + vn(nome), ['Meta do mês: ' + (m ? brl(m) : 'sem meta') + ' → ' + brl(v)]); }
        });
        row.appendChild(inp); row.appendChild(b);
      }
      box.appendChild(row);
    });
  }
  function brl(n){ return Number(n || 0).toLocaleString('pt-BR', { style:'currency', currency:'BRL', maximumFractionDigits:0 }); }
