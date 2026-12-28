  // ---------- RESUMO DA SEMANA ----------
  var resumoTexto = '';
  async function renderResumoSemana(){
    var box = $('resumoSemana'); if (!box) return;
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var ini = new Date(hoje.getTime() - 6 * 86400000), iniAnt = new Date(hoje.getTime() - 13 * 86400000), fim = new Date(hoje.getTime() + 86400000);
    var rec = await sb.from('leads').select('id,vendedor,status,classificacao,created_at,updated_at,valor_oportunidade,proxima_contato,motivo_perda').is('deleted_at', null).gte('updated_at', iniAnt.toISOString()).limit(3000);
    var abertas = await sb.from('leads').select('vendedor,classificacao,valor_oportunidade,proxima_contato').is('deleted_at', null).not('status', 'in', '(Ganha,Perdida,Descartada)').limit(5000);
    if (rec.error || abertas.error) { box.textContent = 'Resumo indisponível agora.'; return; }
    var no = function(r, campo, a, b){ var d = new Date(r[campo]); return d >= a && d < b; };
    var R = rec.data || [], v = function(r){ return Number(r.valor_oportunidade) || 0; };
    var cont = function(a, b){
      var novas = R.filter(function(r){ return no(r, 'created_at', a, b); }).length;
      var g = R.filter(function(r){ return r.status === 'Ganha' && no(r, 'updated_at', a, b); });
      var p = R.filter(function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && no(r, 'updated_at', a, b); });
      return { novas: novas, ganhas: g, perdidas: p, valor: g.reduce(function(t, r){ return t + v(r); }, 0) };
    };
    var a = cont(ini, fim), b = cont(iniAnt, ini);
    var seta = function(x, y){ if (!y && !x) return ''; if (!y) return ' (novo)'; var d = Math.round((x - y) / y * 100); return ' (' + (d > 0 ? '▲' : d < 0 ? '▼' : '=') + (d ? Math.abs(d) + '%' : '') + ' vs semana anterior)'; };
    var A = abertas.data || [], todayIso = isoDay(hoje);
    var atras = A.filter(function(r){ return r.proxima_contato && r.proxima_contato < todayIso; }).length;
    var aSem = A.filter(function(r){ return r.classificacao === 'A' && !r.proxima_contato; }).length;
    var f = function(d){ return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
    var lin = [];
    lin.push('Resumo da semana (' + f(ini) + ' a ' + f(hoje) + ') · ' + (EMP ? EMP.nome : 'Mira'));
    lin.push('• Novos leads: ' + a.novas + seta(a.novas, b.novas));
    lin.push('• Ganhos: ' + a.ganhas.length + ' · ' + brl(a.valor) + seta(a.valor, b.valor));
    lin.push('• Perdidos/descartados: ' + a.perdidas.length + seta(a.perdidas.length, b.perdidas.length));
    lin.push('• Pipeline aberto: ' + A.length + ' lead(s) · ' + brl(A.reduce(function(t, r){ return t + v(r); }, 0)));
    var aten = []; if (atras) aten.push(atras + ' follow-up(s) atrasado(s)'); if (aSem) aten.push(aSem + ' lead(s) A sem próximo contato');
    lin.push('• Atenção: ' + (aten.length ? aten.join('; ') : 'nada crítico'));
    if (isGestor && a.ganhas.length) {
      var por = {}; a.ganhas.forEach(function(r){ por[r.vendedor || '—'] = (por[r.vendedor || '—'] || 0) + 1; });
      var top = Object.keys(por).sort(function(x, y){ return por[y] - por[x]; })[0];
      lin.push('• Destaque: ' + vn(top) + ' com ' + por[top] + ' ganho(s)');
    }
    var mt = {}; a.perdidas.forEach(function(r){ if (r.motivo_perda) mt[r.motivo_perda] = (mt[r.motivo_perda] || 0) + 1; });
    var mk = Object.keys(mt).sort(function(x, y){ return mt[y] - mt[x]; })[0];
    if (mk) lin.push('• Principal motivo de perda na semana: ' + mk + ' (' + mt[mk] + ')');
    resumoTexto = lin.join('\n');
    var dl = function(x, y, ruim){
      if (!y && !x) return '<span class="rs-d">—</span>';
      if (!y) return '<span class="rs-d up' + (ruim ? ' neg' : '') + '">novo</span>';
      var d = Math.round((x - y) / y * 100);
      if (!d) return '<span class="rs-d">= igual</span>';
      var sobe = d > 0, bom = ruim ? !sobe : sobe;
      return '<span class="rs-d ' + (bom ? 'bom' : 'neg') + '">' + (sobe ? '▲ ' : '▼ ') + Math.abs(d) + '%</span>';
    };
    var tile = function(rot, val, sub, delta){ return '<div class="rs-tile"><div class="rs-rot">' + rot + '</div><div class="rs-val">' + val + '</div><div class="rs-sub">' + sub + '</div>' + (delta || '') + '</div>'; };
    var html = '<div class="rs-periodo">' + escapeHtml(f(ini) + ' a ' + f(hoje) + ' · ' + (EMP ? EMP.nome : 'Mira')) + ' · vs. 7 dias anteriores</div><div class="rs-grid">' +
      tile('Novos leads', a.novas, 'na semana', dl(a.novas, b.novas)) +
      tile('Ganhos', a.ganhas.length, escapeHtml(brl(a.valor)), dl(a.valor, b.valor)) +
      tile('Perdidos / descartados', a.perdidas.length, 'na semana', dl(a.perdidas.length, b.perdidas.length, true)) +
      tile('Pipeline aberto', A.length, escapeHtml(brl(A.reduce(function(t, r){ return t + v(r); }, 0))), '') + '</div>';
    var extra = [];
    if (!aten.length) extra.push('<div class="rs-li ok"><b>Atenção</b> nada crítico</div>');
    if (false) extra.push('<div class="rs-li ' + (aten.length ? 'warn' : 'ok') + '"><b>Atenção</b> ' + escapeHtml(aten.length ? aten.join(' · ') : 'nada crítico') + '</div>');
    if (isGestor && a.ganhas.length) extra.push('<div class="rs-li"><b>Destaque</b> ' + escapeHtml(lin.filter(function(l){ return l.indexOf('• Destaque') === 0; })[0].replace('• Destaque: ', '')) + '</div>');
    if (mk) extra.push('<div class="rs-li"><b>Principal motivo de perda</b> ' + escapeHtml(mk + ' (' + mt[mk] + ')') + '</div>');
    box.innerHTML = html + extra.join('');
  }
  $('resumoCopiaBtn').addEventListener('click', async function(){
    try { await navigator.clipboard.writeText(resumoTexto); $('resumoMsg').textContent = 'Resumo copiado. Cole no e-mail ou no WhatsApp.'; }
    catch (e) { $('resumoMsg').textContent = 'Não foi possível copiar; selecione o texto manualmente.'; }
  });
