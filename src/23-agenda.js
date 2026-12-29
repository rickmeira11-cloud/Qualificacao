  // Agenda (visitas/qualificações) e Inbound x Outbound.
  var FLUXO_CANAL = { 'Site':'Inbound', 'WhatsApp receptivo':'Inbound', 'Indicação':'Inbound', 'E-mail':'Inbound',
    'WhatsApp ativo':'Outbound', 'Ligação ativa':'Outbound', 'Executivo prospecção':'Outbound' };
  function fluxoDe(r){ return r.fluxo || FLUXO_CANAL[r.canal] || ''; }
  function aQualificar(r){ return r.status === 'Rascunho' || r.classificacao === 'I'; }
  function agendaLimite(hoje){ var d = new Date(hoje + 'T00:00:00'); d.setDate(d.getDate() + 7); return isoDay(d); }
  function agendaItens(abertas, hoje){
    var lim = agendaLimite(hoje);
    return abertas.filter(function(r){ return r.proxima_tipo && r.proxima_contato && r.proxima_contato <= lim; })
      .sort(function(a, b){ return (a.proxima_contato + (a.proxima_hora || '')) < (b.proxima_contato + (b.proxima_hora || '')) ? -1 : 1; });
  }
  function agendaCont(abertas, hoje, tipo){ return agendaItens(abertas, hoje).filter(function(r){ return r.proxima_tipo === tipo; }).length; }
  var agendaSel = 'Todos', agendaCache = null;
  function renderAgenda(abertas, hoje){
    if (abertas) agendaCache = { abertas: abertas, hoje: hoje };
    if (!agendaCache) return;
    var ab = agendaCache.abertas, h = agendaCache.hoje;
    var itens = agendaItens(ab, h), qual = ab.filter(aQualificar);
    var tipos = ['Visita','Qualificação','Demonstração','Ligação','Reunião online','Outro'];
    var chips = [['Todos', itens.length]].concat(tipos.map(function(t){ return [t, itens.filter(function(r){ return r.proxima_tipo === t; }).length]; }).filter(function(x){ return x[1] > 0; }));
    chips.push(['A qualificar', qual.length]);
    if (!chips.some(function(c){ return c[0] === agendaSel; })) agendaSel = 'Todos';
    var f = $('agendaFiltro'); f.innerHTML = '';
    f.classList.toggle('hidden', !itens.length && !qual.length);
    chips.forEach(function(c){
      var b = document.createElement('button'); b.type = 'button'; b.className = 'dash-tab' + (c[0] === agendaSel ? ' active' : '');
      b.textContent = c[0] + ' (' + c[1] + ')';
      b.addEventListener('click', function(){ agendaSel = c[0]; renderAgenda(); });
      f.appendChild(b);
    });
    var hojeD = new Date(h + 'T00:00:00');
    if (agendaSel === 'A qualificar') {
      comList($('hojeAgenda'), qual.slice(0, 50), function(r){
        return { alerta: false, meta: (r.status === 'Rascunho' ? 'Rascunho' : 'Lead incompleto') + ' desde ' + fmtDate(r.created_at) + (r.vendedor ? ' · ' + vn(r.vendedor) : ''), tag: r.etapa || r.status || 'Rascunho' };
      }, 'Nenhum lead a qualificar.', true);
      return;
    }
    var lista = agendaSel === 'Todos' ? itens : itens.filter(function(r){ return r.proxima_tipo === agendaSel; });
    comList($('hojeAgenda'), lista, function(r){
      var n = Math.round((hojeD - new Date(r.proxima_contato + 'T00:00:00')) / 86400000);
      var quando = n > 0 ? '⚠ atrasada há ' + n + ' d' : n === 0 ? 'hoje' : fmtDay(r.proxima_contato);
      return { alerta: n > 0, meta: r.proxima_tipo + ' · ' + quando + (r.proxima_hora ? ' ' + r.proxima_hora : '') + (r.proximo_passo ? ' · ' + r.proximo_passo : '') + (r.vendedor ? ' · ' + vn(r.vendedor) : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhum compromisso agendado.', true);
  }
  // Tipo de lead sugerido pelo canal (não sobrescreve escolha manual).
  $('f-canal').addEventListener('change', function(){
    var f = $('f-fluxo'), s = FLUXO_CANAL[$('f-canal').value];
    if (s && (!f.value || f.dataset.auto === '1')) { f.value = s; f.dataset.auto = '1'; }
  });
  $('f-fluxo').addEventListener('change', function(){ $('f-fluxo').dataset.auto = ''; });
