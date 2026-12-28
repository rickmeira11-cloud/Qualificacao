  // ---------- DASHBOARD DO GESTOR: alertas, dinheiro, funil, evolução e disciplina ----------
  function dgAberta(r){ return r.status !== 'Ganha' && r.status !== 'Perdida' && r.status !== 'Descartada'; }
  function dgFech(r){ return r.status === 'Ganha' || r.status === 'Perdida'; }
  // Detalhamento: lista os leads que compõem um número do dashboard.
  var drillAtual = { titulo: '', lista: [] };
  function dashDrill(titulo, pred, fonte){
    var lista = (fonte || dashRows).filter(pred); drillAtual = { titulo: titulo, lista: lista };
    $('drillTitle').textContent = titulo; $('drillCount').textContent = lista.length + ' lead(s)';
    var box = $('drillList'); box.innerHTML = '';
    if (!lista.length) box.textContent = 'Nenhum lead.';
    lista.slice(0, 200).forEach(function(r){
      var d = document.createElement('div'); d.className = 'qld-it'; d.tabIndex = 0;
      d.innerHTML = '<div class="qld-h"><b>' + escapeHtml(r.empresa || 'Sem nome') + '</b><span>' + escapeHtml(vn(r.vendedor) || '') + ' · ' + escapeHtml(r.status || 'Rascunho') + (r.etapa ? ' · ' + escapeHtml(r.etapa) : '') + (r.classificacao ? ' · ' + escapeHtml(r.classificacao) : '') + '</span></div>' +
        '<div class="qld-ac">' + (r.contato ? escapeHtml(r.contato) + ' · ' : '') + (r.proxima_contato ? 'próx. contato ' + escapeHtml(r.proxima_contato) : 'sem próximo contato') + (dgVal(r) ? ' · ' + brl(dgVal(r)) : '') + '</div>';
      var abre = async function(){
        var f = await sb.from('leads').select('*').eq('id', r.id).maybeSingle();
        if (f.data) { hideModal($('drillModal')); openLead(f.data); }
      };
      d.addEventListener('click', abre); d.addEventListener('keydown', function(e){ if (e.key === 'Enter') abre(); });
      box.appendChild(d);
    });
    if (lista.length > 200) { var m = document.createElement('p'); m.className = 'side-note'; m.textContent = 'Mostrando 200 de ' + lista.length + '.'; box.appendChild(m); }
    showModal($('drillModal'));
  }
  $('drillCsvBtn').addEventListener('click', function(){
    var l = [['Empresa', 'Contato', 'Vendedor', 'Status', 'Etapa', 'Classificação', 'Próximo contato', 'Valor (R$)']];
    drillAtual.lista.forEach(function(r){ l.push([r.empresa, r.contato, vn(r.vendedor), r.status, r.etapa, r.classificacao, r.proxima_contato, dgVal(r) || '']); });
    baixaCsv('leads', l);
  });
  $('closeDrillBtn').addEventListener('click', function(){ hideModal($('drillModal')); });
  function dgVal(r){ return Number(r.valor_oportunidade) || 0; }
  function dgSemana(d){ var x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  // Adoção: uso por vendedor no período (criados, movimentados, disciplina de agenda e última atividade).
  function dgAdocao(rows){
    var card = $('dashAdocaoCard'); if (!card) return;
    card.classList.toggle('hidden', !isGestor); if (!isGestor) return;
    var m = {};
    rows.forEach(function(r){
      var v = r.vendedor || '—', o = m[v] = m[v] || { cri:0, mov:0, ab:0, comProx:0, ult:0 };
      o.cri++;
      var cr = new Date(r.created_at).getTime(), up = new Date(r.updated_at || r.created_at).getTime();
      if (up - cr > 60000) o.mov++;
      if (dgAberta(r)) { o.ab++; if (r.proxima_contato) o.comProx++; }
      if (up > o.ult) o.ult = up;
    });
    var tb = $('dashAdocao').querySelector('tbody'); tb.innerHTML = '';
    var nomes = Object.keys(m).sort(function(a, b){ return m[b].ult - m[a].ult; });
    nomes.forEach(function(v){
      var o = m[v], dias = o.ult ? Math.floor((Date.now() - o.ult) / 86400000) : null, tr = document.createElement('tr');
      var ult = dias == null ? '—' : (dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : 'há ' + dias + ' dias');
      var pct = o.ab ? Math.round(o.comProx / o.ab * 100) + '%' : '—';
      [vn(v), o.cri, o.mov, pct, ult].forEach(function(c, i){
        var td = document.createElement('td'); td.textContent = c;
        if (i === 4 && dias != null && dias > 7) { td.style.color = 'var(--bad)'; td.style.fontWeight = '700'; }
        if (i === 3 && o.ab && o.comProx / o.ab < 0.7) td.style.color = 'var(--bad)';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    if (!nomes.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 5; c0.textContent = 'Sem leads no período.'; t0.appendChild(c0); tb.appendChild(t0); }
  }
  function dgRotulos(id){
    var t = $(id); if (!t) return;
    var th = [].map.call(t.querySelectorAll('thead th'), function(x){ return x.textContent; });
    t.querySelectorAll('tbody tr').forEach(function(tr){ [].forEach.call(tr.children, function(td, i){ if (th[i] && !td.colSpan || td.colSpan === 1) td.setAttribute('data-l', th[i] || ''); }); });
  }
  function renderDashGestor(rows, ctx){
    try { renderDashGestor0(rows, ctx); } finally { dgRotulos('dashAdocao'); dgRotulos('dashDisc'); }
  }
  function renderDashGestor0(rows, ctx){
    try { dgAdocao(rows); } catch (e) { console.error(e); }
    var hoje = new Date(); hoje.setHours(0,0,0,0);
    var abertas = rows.filter(dgAberta);
    var ganhas = rows.filter(function(r){ return r.status === 'Ganha'; });
    var perdidas = rows.filter(function(r){ return r.status === 'Perdida'; });
    var soma = function(a){ return a.reduce(function(t, r){ return t + dgVal(r); }, 0); };
    var comValor = ganhas.filter(function(r){ return dgVal(r) > 0; });
    var kp = $('dashKpis');
    kp.appendChild(kpi(brl(soma(abertas)), 'pipeline aberto', null, false, 'Soma do valor das oportunidades em aberto', dgAberta));
    kp.appendChild(kpi(brl(soma(ganhas)), 'ganho no período', ctx && ctx.anterior ? pctDelta(soma(ganhas), ctx.anterior.ganhoValor) : null, false, null, function(r){ return r.status === 'Ganha'; }));
    kp.appendChild(kpi(comValor.length ? brl(soma(comValor) / comValor.length) : '—', 'ticket médio', null, false, 'Valor médio das oportunidades ganhas', function(r){ return r.status === 'Ganha' && dgVal(r) > 0; }));

    // Alertas
    var atrasadas = abertas.filter(function(r){ return r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; });
    var semContato = abertas.filter(function(r){ return !r.proxima_contato; });
    var aSemContato = semContato.filter(function(r){ return r.classificacao === 'A'; });
    var parados = abertas.filter(function(r){ return (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; });
    var al = [];
    if (aSemContato.length) al.push(['bad', aSemContato.length + ' lead(s) A (qualificados) em aberto sem próximo contato agendado. Priorize.', function(r){ return dgAberta(r) && !r.proxima_contato && r.classificacao === 'A'; }]);
    if (atrasadas.length) al.push(['bad', atrasadas.length + ' follow-up(s) atrasado(s). Veja a aba Hoje.', function(r){ return dgAberta(r) && r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; }]);
    if (semContato.length - aSemContato.length > 0) al.push(['warn', (semContato.length - aSemContato.length) + ' lead(s) aberto(s) sem próximo contato.', function(r){ return dgAberta(r) && !r.proxima_contato && r.classificacao !== 'A'; }]);
    if (parados.length) al.push(['warn', parados.length + ' lead(s) aberto(s) sem atualização há mais de 14 dias (' + brl(soma(parados)) + ' parados).', function(r){ return dgAberta(r) && (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; }]);
    var fech = ganhas.length + perdidas.length;
    if (fech >= 5) {
      var wr = Math.round(ganhas.length / fech * 100);
      al.push(['info', 'Taxa de ganho do período: ' + wr + '% (' + ganhas.length + ' ganhas de ' + fech + ' fechadas).', dgFech]);
    }
    var grp = function(chave){ var m = {}; rows.forEach(function(r){ if (r.status !== 'Ganha' && r.status !== 'Perdida') return; var k = r[chave]; if (!k) return; (m[k] = m[k] || { g:0, t:0 }).t++; if (r.status === 'Ganha') m[k].g++; }); return m; };
    [['canal', 'canal de origem'], ['segmento', 'segmento']].forEach(function(p){
      var m = grp(p[0]), ks = Object.keys(m).filter(function(k){ return m[k].t >= 3; });
      if (ks.length >= 2) {
        ks.sort(function(a, b){ return m[b].g / m[b].t - m[a].g / m[a].t; });
        var b = ks[0], w = ks[ks.length - 1];
        al.push(['info', 'Melhor ' + p[1] + ': ' + b + ' (' + Math.round(m[b].g / m[b].t * 100) + '% de ganho). Pior: ' + w + ' (' + Math.round(m[w].g / m[w].t * 100) + '%).', function(r){ return dgFech(r) && (r[p[0]] === b || r[p[0]] === w); }]);
      }
    });
    var perd = rows.filter(function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda; });
    if (perd.length >= 5) {
      var mt = {}; perd.forEach(function(r){ mt[r.motivo_perda] = (mt[r.motivo_perda] || 0) + 1; });
      var top = Object.keys(mt).sort(function(a, b){ return mt[b] - mt[a]; })[0];
      al.push(['info', 'Principal motivo de perda: ' + top + ' (' + Math.round(mt[top] / perd.length * 100) + '% das perdas).' + (top === 'Gap de produto' ? ' Leve ao produto.' : ''), function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda === top; }]);
    }
    var box = $('dashInsights');
    box.innerHTML = '';
    if (!al.length) { box.textContent = 'Sem alertas no período.'; }
    al.forEach(function(a){ var d = document.createElement('div'); d.className = 'dg-al ' + a[0]; d.textContent = a[1]; if (a[2]) { d.classList.add('clk'); d.tabIndex = 0; d.setAttribute('role', 'button'); d.title = 'Clique para ver os leads'; d.addEventListener('click', function(){ dashDrill(a[1], a[2]); }); d.addEventListener('keydown', function(e){ if (e.key === 'Enter') dashDrill(a[1], a[2]); }); } box.appendChild(d); });

    // Funil de oportunidades abertas por etapa
    var fun = ETAPAS.map(function(e){ var l = abertas.filter(function(r){ return r.etapa === e; }); return { e:e, n:l.length, v:soma(l) }; });
    var semEt = abertas.filter(function(r){ return ETAPAS.indexOf(r.etapa) < 0; });
    if (semEt.length) fun.unshift({ e:'Sem etapa', n:semEt.length, v:soma(semEt) });
    renderBars($('dashFunil'), fun.filter(function(x){ return x.n; }).map(function(x){ return { label:x.e + ' — ' + brl(x.v), titulo:'Etapa: ' + x.e, value:x.n, pred:function(r){ return dgAberta(r) && (x.e === 'Sem etapa' ? ETAPAS.indexOf(r.etapa) < 0 : r.etapa === x.e); } }; }));

    // Evolução semanal (12 semanas)
    var sem = [], ini = dgSemana(hoje); ini.setDate(ini.getDate() - 11 * 7);
    for (var i = 0; i < 12; i++) { var d0 = new Date(ini); d0.setDate(d0.getDate() + i * 7); sem.push({ t:d0.getTime(), novas:0, ganhas:0 }); }
    var pos = function(dt){ var w = dgSemana(dt).getTime(); for (var j = 0; j < sem.length; j++) if (sem[j].t === w) return sem[j]; return null; };
    rows.forEach(function(r){ var s = pos(r.created_at); if (s) s.novas++; if (r.status === 'Ganha') { var g = pos(r.updated_at); if (g) g.ganhas++; } });
    var fmt = function(t){ var d = new Date(t); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
    renderBars($('dashSemana'), sem.map(function(s){ return { label:fmt(s.t) + ' · ' + s.ganhas + ' ganha(s)', titulo:'Leads criados na semana de ' + fmt(s.t), value:s.novas, pred:function(r){ return dgSemana(r.created_at).getTime() === s.t; } }; }));
    (function(){
      var box = $('dashSemana'), rows = box.querySelectorAll('.bar-row'), old = $('dashSemanaMais'); if (old) old.remove();
      if (rows.length <= 4) return;
      var aberto = false, b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.id = 'dashSemanaMais'; b.style.marginTop = '8px';
      function ap(){ rows.forEach(function(r, i){ r.classList.toggle('hidden', !aberto && i < rows.length - 4); }); b.textContent = aberto ? 'Ver só as últimas 4' : 'Ver as ' + rows.length + ' semanas'; b.setAttribute('aria-expanded', String(aberto)); }
      b.addEventListener('click', function(){ aberto = !aberto; ap(); });
      ap(); box.appendChild(b);
    })();

    // Idade do pipeline aberto
    var faixas = [['0 a 7 dias', 0, 7], ['8 a 14 dias', 8, 14], ['15 a 30 dias', 15, 30], ['31 a 60 dias', 31, 60], ['Mais de 60 dias', 61, 99999]];
    var idade = function(r){ return Math.floor((Date.now() - new Date(r.created_at)) / 86400000); };
    renderBars($('dashAging'), faixas.map(function(f){
      var l = abertas.filter(function(r){ var d = idade(r); return d >= f[1] && d <= f[2]; });
      return { label: f[0] + ' — ' + brl(soma(l)), titulo: 'Abertas: ' + f[0], value: l.length, cls: f[1] > 30 ? 'C' : '', pred: function(r){ var d = idade(r); return dgAberta(r) && d >= f[1] && d <= f[2]; } };
    }).filter(function(x){ return x.value; }));
    // Perdas por segmento e por vendedor
    var perd2 = rows.filter(function(r){ return r.status === 'Perdida' || r.status === 'Descartada'; });
    var agrupa = function(chave, nome){
      var m = {}; perd2.forEach(function(r){ var k = r[chave] || 'Não informado'; (m[k] = m[k] || []).push(r); });
      return Object.keys(m).sort(function(a, b){ return m[b].length - m[a].length; }).map(function(k){
        return { label: nome(k) + ' — ' + brl(soma(m[k])), titulo: 'Perdas · ' + nome(k), value: m[k].length, cls: 'C', pred: function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && (r[chave] || 'Não informado') === k; } };
      });
    };
    renderBars($('dashPerdaSeg'), agrupa('segmento', function(k){ return k; }));
    var pv = $('dashPerdaVendCard'); if (pv) { pv.classList.toggle('hidden', !isGestor); if (isGestor) renderBars($('dashPerdaVend'), agrupa('vendedor', vn)); }
    // Disciplina por vendedor (gestor)
    var card = $('dashDiscCard');
    if (card) {
      card.classList.toggle('hidden', !isGestor);
      if (isGestor) {
        var vs = {};
        abertas.forEach(function(r){
          var v = r.vendedor || '—', o = vs[v] = vs[v] || { n:0, sem:0, atr:0, par:0, val:0 };
          o.n++; o.val += dgVal(r);
          if (!r.proxima_contato) o.sem++; else if (new Date(r.proxima_contato + 'T00:00:00') < hoje) o.atr++;
          if ((Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14) o.par++;
        });
        var tb = $('dashDisc').querySelector('tbody'); tb.innerHTML = '';
        Object.keys(vs).sort(function(a, b){ return (vs[b].sem + vs[b].atr + vs[b].par) - (vs[a].sem + vs[a].atr + vs[a].par); }).forEach(function(v){
          var o = vs[v], tr = document.createElement('tr');
          var preds = [null,
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && !r.proxima_contato; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; }];
          var nomes = ['', 'abertas', 'sem próximo contato', 'follow-up atrasado', 'paradas há +14 dias'];
          [vn(v), o.n, o.sem, o.atr, o.par, brl(o.val)].forEach(function(c, idx){
            var td = document.createElement('td'); td.textContent = c; if ((idx === 2 || idx === 3 || idx === 4) && c > 0) td.style.color = 'var(--bad)';
            if (preds[idx] && c > 0) { td.classList.add('clk'); td.title = 'Ver os leads'; td.addEventListener('click', function(){ dashDrill(vn(v) + ' · ' + nomes[idx], preds[idx]); }); }
            tr.appendChild(td);
          });
          tb.appendChild(tr);
        });
        if (!tb.children.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 6; c0.textContent = 'Sem leads abertos.'; t0.appendChild(c0); tb.appendChild(t0); }
      }
    }
  }
