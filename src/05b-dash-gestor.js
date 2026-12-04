  // ---------- DASHBOARD DO GESTOR: alertas, dinheiro, funil, evolução e disciplina ----------
  function dgAberta(r){ return r.status !== 'Ganha' && r.status !== 'Perdida' && r.status !== 'Descartada'; }
  function dgVal(r){ return Number(r.valor_oportunidade) || 0; }
  function dgSemana(d){ var x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function renderDashGestor(rows, ctx){
    var hoje = new Date(); hoje.setHours(0,0,0,0);
    var abertas = rows.filter(dgAberta);
    var ganhas = rows.filter(function(r){ return r.status === 'Ganha'; });
    var perdidas = rows.filter(function(r){ return r.status === 'Perdida'; });
    var soma = function(a){ return a.reduce(function(t, r){ return t + dgVal(r); }, 0); };
    var comValor = ganhas.filter(function(r){ return dgVal(r) > 0; });
    var kp = $('dashKpis');
    kp.appendChild(kpi(brl(soma(abertas)), 'pipeline aberto (valor das oportunidades)', null));
    kp.appendChild(kpi(brl(soma(ganhas)), 'ganho no período', null));
    kp.appendChild(kpi(comValor.length ? brl(soma(comValor) / comValor.length) : '—', 'ticket médio das ganhas', null));
    kp.appendChild(kpi(brl(soma(perdidas)), 'valor perdido no período', null, true));

    // Alertas
    var atrasadas = abertas.filter(function(r){ return r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; });
    var semContato = abertas.filter(function(r){ return !r.proxima_contato; });
    var aSemContato = semContato.filter(function(r){ return r.classificacao === 'A'; });
    var parados = abertas.filter(function(r){ return (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; });
    var al = [];
    if (aSemContato.length) al.push(['bad', aSemContato.length + ' ficha(s) A (qualificadas) em aberto sem próximo contato agendado. Priorize.']);
    if (atrasadas.length) al.push(['bad', atrasadas.length + ' follow-up(s) atrasado(s). Veja a aba Hoje.']);
    if (semContato.length - aSemContato.length > 0) al.push(['warn', (semContato.length - aSemContato.length) + ' ficha(s) abertas sem próximo contato.']);
    if (parados.length) al.push(['warn', parados.length + ' ficha(s) abertas sem atualização há mais de 14 dias (' + brl(soma(parados)) + ' parados).']);
    var fech = ganhas.length + perdidas.length;
    if (fech >= 5) {
      var wr = Math.round(ganhas.length / fech * 100);
      al.push(['info', 'Taxa de ganho do período: ' + wr + '% (' + ganhas.length + ' ganhas de ' + fech + ' fechadas).']);
    }
    var grp = function(chave){ var m = {}; rows.forEach(function(r){ if (r.status !== 'Ganha' && r.status !== 'Perdida') return; var k = r[chave]; if (!k) return; (m[k] = m[k] || { g:0, t:0 }).t++; if (r.status === 'Ganha') m[k].g++; }); return m; };
    [['canal', 'canal de origem'], ['segmento', 'segmento']].forEach(function(p){
      var m = grp(p[0]), ks = Object.keys(m).filter(function(k){ return m[k].t >= 3; });
      if (ks.length >= 2) {
        ks.sort(function(a, b){ return m[b].g / m[b].t - m[a].g / m[a].t; });
        var b = ks[0], w = ks[ks.length - 1];
        al.push(['info', 'Melhor ' + p[1] + ': ' + b + ' (' + Math.round(m[b].g / m[b].t * 100) + '% de ganho). Pior: ' + w + ' (' + Math.round(m[w].g / m[w].t * 100) + '%).']);
      }
    });
    var perd = rows.filter(function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda; });
    if (perd.length >= 5) {
      var mt = {}; perd.forEach(function(r){ mt[r.motivo_perda] = (mt[r.motivo_perda] || 0) + 1; });
      var top = Object.keys(mt).sort(function(a, b){ return mt[b] - mt[a]; })[0];
      al.push(['info', 'Principal motivo de perda: ' + top + ' (' + Math.round(mt[top] / perd.length * 100) + '% das perdas).' + (top === 'Gap de produto' ? ' Leve ao produto.' : '')]);
    }
    var box = $('dashInsights');
    box.innerHTML = '';
    if (!al.length) { box.textContent = 'Sem alertas no período.'; }
    al.forEach(function(a){ var d = document.createElement('div'); d.className = 'dg-al ' + a[0]; d.textContent = a[1]; box.appendChild(d); });

    // Funil de oportunidades abertas por etapa
    var fun = ETAPAS.map(function(e){ var l = abertas.filter(function(r){ return r.etapa === e; }); return { e:e, n:l.length, v:soma(l) }; });
    var semEt = abertas.filter(function(r){ return ETAPAS.indexOf(r.etapa) < 0; });
    if (semEt.length) fun.unshift({ e:'Sem etapa', n:semEt.length, v:soma(semEt) });
    renderBars($('dashFunil'), fun.filter(function(x){ return x.n; }).map(function(x){ return { label:x.e + ' — ' + brl(x.v), value:x.n }; }));

    // Evolução semanal (12 semanas)
    var sem = [], ini = dgSemana(hoje); ini.setDate(ini.getDate() - 11 * 7);
    for (var i = 0; i < 12; i++) { var d0 = new Date(ini); d0.setDate(d0.getDate() + i * 7); sem.push({ t:d0.getTime(), novas:0, ganhas:0 }); }
    var pos = function(dt){ var w = dgSemana(dt).getTime(); for (var j = 0; j < sem.length; j++) if (sem[j].t === w) return sem[j]; return null; };
    rows.forEach(function(r){ var s = pos(r.created_at); if (s) s.novas++; if (r.status === 'Ganha') { var g = pos(r.updated_at); if (g) g.ganhas++; } });
    var fmt = function(t){ var d = new Date(t); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
    renderBars($('dashSemana'), sem.map(function(s){ return { label:fmt(s.t) + ' · ' + s.ganhas + ' ganha(s)', value:s.novas }; }));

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
          [v, o.n, o.sem, o.atr, o.par, brl(o.val)].forEach(function(c, idx){ var td = document.createElement('td'); td.textContent = c; if ((idx === 2 || idx === 3 || idx === 4) && c > 0) td.style.color = 'var(--bad)'; tr.appendChild(td); });
          tb.appendChild(tr);
        });
        if (!tb.children.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 6; c0.textContent = 'Sem fichas abertas.'; t0.appendChild(c0); tb.appendChild(t0); }
      }
    }
  }
