  function comList(el, rows, textFn, emptyMsg, actions){
    el.innerHTML = '';
    if (!rows.length) { var v = document.createElement('p'); v.className = 'side-note'; v.textContent = emptyMsg; el.appendChild(v); return; }
    rows.forEach(function(r){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'button'); it.tabIndex = 0;
      var t = textFn(r);
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(r.empresa || 'Sem nome') + '</div>' +
        '<div class="hist-meta' + (t.alerta ? ' atrasado' : '') + '">' + escapeHtml(t.meta) + '</div></div>' +
        '<div class="hist-right"><span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(t.tag) + '</span></div>';
      it.addEventListener('click', function(){ openLead(r); });
      it.addEventListener('keydown', function(e){ if (e.target === it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLead(r); } });
      if (actions) {
        var box = document.createElement('div'); box.className = 'hist-right'; box.style.gap = '6px'; box.style.flexWrap = 'wrap';
        box.addEventListener('click', function(e){ e.stopPropagation(); });
        var dt = document.createElement('input'); dt.type = 'date'; dt.style.cssText = 'width:auto; margin:0; padding:5px 6px; font-size:0.8rem;';
        dt.setAttribute('aria-label', 'Nova data de contato para ' + (r.empresa || 'ficha')); dt.value = r.proxima_contato || '';
        var b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'copy-btn'; b1.style.margin = '0'; b1.textContent = 'Reagendar';
        var b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'copy-btn'; b2.style.margin = '0'; b2.textContent = 'Registrar contato';
        b1.addEventListener('click', function(){ if (dt.value && confirmaAcao('Reagendar o próximo contato de "' + (r.empresa || 'lead') + '" para ' + dt.value.split('-').reverse().join('/') + '?')) quickUpdate(r, { proxima_contato: dt.value }, [b1, b2]); });
        b2.addEventListener('click', function(){ openContato(r); });
        var b3 = document.createElement('button'); b3.type = 'button'; b3.className = 'copy-btn'; b3.style.margin = '0'; b3.textContent = 'Mensagem';
        b3.addEventListener('click', function(){ openMensagem(r); });
        var b4 = document.createElement('button'); b4.type = 'button'; b4.className = 'copy-btn'; b4.style.margin = '0'; b4.textContent = '📞 Liguei';
        b4.title = 'Registra ligação feita e reagenda pela cadência da etapa';
        b4.addEventListener('click', function(){ if (!confirmaAcao('Registrar "Ligação realizada" com "' + (r.empresa || 'lead') + '" e reagendar o próximo contato pela cadência da etapa?')) return; quickRegistro(r, 'Ligação realizada.', [b1, b2, b3, b4]); });
        var more = document.createElement('div'); more.className = 'hist-more hidden';
        more.appendChild(dt); more.appendChild(b1); more.appendChild(b2); more.appendChild(b3);
        var bm = document.createElement('button'); bm.type = 'button'; bm.className = 'copy-btn'; bm.style.margin = '0'; bm.textContent = '⋯'; bm.title = 'Mais ações'; bm.setAttribute('aria-expanded', 'false'); bm.setAttribute('aria-label', 'Mais ações para ' + (r.empresa || 'lead'));
        bm.addEventListener('click', function(){ var h = more.classList.toggle('hidden'); bm.setAttribute('aria-expanded', String(!h)); });
        box.appendChild(b4);
        var tel = normalizaTelefone(r.contato_telefone);
        if (tel) {
          var b5 = document.createElement('button'); b5.type = 'button'; b5.className = 'copy-btn'; b5.style.margin = '0'; b5.textContent = '💬 WhatsApp';
          b5.title = 'Abre o WhatsApp com a mensagem da etapa e registra o envio';
          b5.addEventListener('click', function(){
            if (!confirmaAcao('Abrir o WhatsApp para "' + (r.empresa || 'lead') + '" e registrar o envio com reagendamento pela cadência?')) return;
            var msg = montaMensagem(MODELOS_MSG[r.etapa || ''] != null ? (r.etapa || '') : '', r, nomeApp());
            window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
            quickRegistro(r, 'WhatsApp enviado.', [b1, b2, b3, b4, b5]);
          });
          box.appendChild(b5);
        }
        box.appendChild(bm); box.appendChild(more);
        it.appendChild(box);
      }
      el.appendChild(it);
    });
  }
  function addLote(el, rows){
    var items = el.querySelectorAll(':scope > .hist-item');
    if (rows.length < 2 || items.length !== rows.length) return;
    var bar = document.createElement('div'); bar.className = 'lote-bar';
    bar.innerHTML = '<label class="chk"><input type="checkbox" id="loteTodos"> Selecionar todos</label>' +
      '<select id="loteDias" aria-label="Reagendar para"><option value="1">+1 dia útil</option><option value="2" selected>+2 dias úteis</option><option value="3">+3 dias úteis</option><option value="5">+5 dias úteis</option></select>' +
      '<button type="button" class="copy-btn" id="loteBtn" disabled style="margin:0;">Reagendar selecionados</button><span class="side-note" id="loteMsg" style="margin:0;"></span>';
    el.insertBefore(bar, el.firstChild);
    var boxes = [];
    items.forEach(function(it){
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'lote-cb'; cb.setAttribute('aria-label', 'Selecionar lead');
      cb.addEventListener('click', function(e){ e.stopPropagation(); upd(); });
      it.insertBefore(cb, it.firstChild); boxes.push(cb);
    });
    function upd(){ var n = boxes.filter(function(b){ return b.checked; }).length; $('loteBtn').disabled = !n; $('loteBtn').textContent = n ? 'Reagendar selecionados (' + n + ')' : 'Reagendar selecionados'; }
    $('loteTodos').addEventListener('change', function(){ var v = this.checked; boxes.forEach(function(b){ b.checked = v; }); upd(); });
    $('loteBtn').addEventListener('click', async function(){
      var n = parseInt($('loteDias').value, 10) || 2;
      var d = new Date(); d.setHours(0,0,0,0);
      while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
      var ids = rows.filter(function(r, i){ return boxes[i].checked; }).map(function(r){ return r.id; });
      if (!confirmaAcao('Reagendar ' + ids.length + ' lead(s) em ' + n + ' dia(s) útil(eis)?')) return;
      $('loteBtn').disabled = true;
      var res = await sb.from('leads').update({ proxima_contato: isoDay(d) }).in('id', ids);
      if (res.error) { console.error(res.error); $('loteMsg').textContent = 'Não foi possível reagendar agora.'; $('loteBtn').disabled = false; return; }
      reloadOps();
    });
  }
  // Cadência: dias úteis até o próximo contato conforme a etapa.
  var CADENCIA = { 'Primeiro contato':2, 'Diagnóstico':3, 'Demonstração':3, 'Negociação':3, 'Proposta enviada':5, 'Aguardando assinatura':2 };
  function cadenciaData(etapa){
    var d = new Date(); d.setHours(0,0,0,0);
    var n = CADENCIA[etapa] || 3;
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d);
  }
  async function mediaEtapas(){
    var r = await sb.from('lead_etapa_hist').select('etapa,dias').limit(5000), soma = {}, n = {};
    if (r.error) return {};
    (r.data || []).forEach(function(x){ soma[x.etapa] = (soma[x.etapa] || 0) + Number(x.dias); n[x.etapa] = (n[x.etapa] || 0) + 1; });
    var out = {}; Object.keys(n).forEach(function(e){ out[e] = { media: soma[e] / n[e], n: n[e] }; });
    return out;
  }
  // Registro de contato em um toque: grava o contato e reagenda pela cadência da etapa.
  async function quickRegistro(row, texto, btns){
    btns.forEach(function(b){ b.disabled = true; });
    var ins = await sb.from('lead_contatos').insert({ lead_id: row.id, texto: texto });
    if (ins.error) { console.error(ins.error); btns.forEach(function(b){ b.disabled = false; }); window.alert('Não foi possível registrar o contato agora.'); return; }
    var upd = await sb.from('leads').update({ proxima_contato: cadenciaData(row.etapa), tentativas: (row.tentativas || 0) + 1 }).eq('id', row.id);
    if (upd.error) console.error(upd.error);
    reloadOps();
  }
  var contatoRow = null;
  function openContato(row){
    contatoRow = row;
    $('contatoEmpresa').textContent = (row.empresa || 'Sem nome') + (row.etapa ? ' · ' + row.etapa : '');
    $('contatoTexto').value = '';
    $('contatoProx').value = cadenciaData(row.etapa);
    $('contatoErro').textContent = '';
    showModal($('contatoModal'));
  }
  $('contatoCancelar').addEventListener('click', function(){ hideModal($('contatoModal')); });
  $('contatoModal').addEventListener('click', function(e){ if (e.target === this) hideModal(this); });
  $('regContatoBtn').addEventListener('click', function(){ if (currentRow) openContato(currentRow); });
  $('contatoSalvar').addEventListener('click', async function(){
    var texto = $('contatoTexto').value.trim();
    if (!texto) { $('contatoErro').textContent = 'Descreva em uma linha o que foi tratado.'; return; }
    var btn = this; btn.disabled = true; $('contatoErro').textContent = '';
    var row = contatoRow, prox = $('contatoProx').value || null;
    var ins = await sb.from('lead_contatos').insert({ lead_id: row.id, texto: texto });
    if (ins.error) {
      console.error(ins.error); btn.disabled = false;
      $('contatoErro').textContent = /lead_contatos/.test(ins.error.message || '') ? 'Tabela de contatos ausente: rode migration_contatos.sql no Supabase.' : 'Não foi possível salvar o contato agora.';
      return;
    }
    var tentativas = (row.tentativas || 0) + 1;
    var upd = await sb.from('leads').update({ proxima_contato: prox, tentativas: tentativas }).eq('id', row.id);
    btn.disabled = false;
    if (upd.error) { console.error(upd.error); $('contatoErro').textContent = 'Contato salvo, mas não foi possível reagendar o lead.'; return; }
    row.proxima_contato = prox; row.tentativas = tentativas;
    if (currentEditId === row.id) {
      $('f-proxima-contato').value = prox || ''; $('f-tentativas').value = tentativas;
      loadContatosTimeline(row);
    }
    hideModal($('contatoModal'));
    reloadOps();
  });

  var RASCUNHO_PARADO_DIAS = 14;
  function rascunhoParado(r){
    if ((r.status || 'Rascunho') !== 'Rascunho') return false;
    var ref = r.updated_at || r.created_at; if (!ref) return false;
    return (Date.now() - new Date(ref).getTime()) / 86400000 >= RASCUNHO_PARADO_DIAS;
  }
  async function loadHoje(){
    var st = $('hojeStatus'); st.textContent = 'Carregando...';
    var res = await sb.from('leads').select('*').is('deleted_at', null).not('status', 'in', '(Ganha,Perdida,Descartada)').order('proxima_contato', { ascending:true }).limit(5000);
    if (res.error) { console.error(res.error); st.textContent = 'Não foi possível carregar agora.'; return; }
    st.textContent = '';
    var abertas = res.data || [];
    var hojeD = new Date(); hojeD.setHours(0,0,0,0); var hoje = isoDay(hojeD);
    var atras = function(r){ return Math.round((hojeD - new Date(r.proxima_contato + 'T00:00:00')) / 86400000); };
    var agora = abertas.filter(function(r){ return r.proxima_contato && r.proxima_contato <= hoje; });
    var semAgenda = abertas.filter(function(r){ return !r.proxima_contato; });
    var pend = abertas.filter(function(r){ return r.pendencia_interna; });
    var riscos = abertas.filter(function(r){ return r.risco_motivo; });
    renderSla(abertas, hojeD);
    var kEl = $('hojeKpis'); kEl.innerHTML = '';
    [[agora.filter(function(r){ return r.proxima_contato === hoje; }).length, 'Contatos de hoje', function(r){ return r.proxima_contato === hoje; }],
     [agora.filter(function(r){ return r.proxima_contato < hoje; }).length, 'Atrasados', function(r){ return r.proxima_contato && r.proxima_contato < hoje; }],
     [semAgenda.length, 'Sem próximo contato', function(r){ return !r.proxima_contato; }],
     [pend.length, 'Pendências internas', function(r){ return !!r.pendencia_interna; }],
     [agendaCont(abertas, hoje, 'Visita'), 'Visitas pendentes', function(r){ return r.proxima_tipo === 'Visita' && r.proxima_contato && r.proxima_contato <= agendaLimite(hoje); }],
     [abertas.filter(rascunhoParado).length, 'Rascunhos parados', rascunhoParado],
     [abertas.filter(aQualificar).length, 'A qualificar', aQualificar]].forEach(function(k){
      var d = document.createElement('div'); d.className = 'kpi';
      d.innerHTML = '<b>' + escapeHtml(String(k[0])) + '</b><span>' + escapeHtml(k[1]) + '</span>'; tornaClicavel(d, k[1], k[2], abertas); kEl.appendChild(d);
    });
    var ETP = ['Primeiro contato','Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura'];
    var plano = abertas.filter(function(r){ return agora.indexOf(r) < 0; }).map(function(r){
      var p = 0, m = [], n = r.proxima_contato ? atras(r) : null;
      if (n != null && n > 0) { p += 30 + Math.min(n, 10); m.push('atrasado ' + n + ' d'); } else if (n === 0) { p += 25; m.push('contato hoje'); }
      if (r.classificacao === 'A') { p += 20; m.push('classe A'); } else if (r.classificacao === 'B') p += 8;
      var ic = icpPontos(r); if (ic >= icpTotal()) { p += 12; m.push('perfil ideal'); } else p += ic * 3;
      if (r.gatilho && r.gatilho !== 'Nenhum por enquanto') { p += 6; m.push(r.gatilho); }
      var v = Number(r.valor_oportunidade) || 0; if (v > 0) { p += Math.min(15, Math.round(v / 10000)); m.push(brl(v)); }
      var e = ETP.indexOf(r.etapa); if (e >= 0) { p += e * 3; if (e >= 3) m.push(r.etapa); }
      if (!r.proxima_contato) { p += 5; m.push('sem próximo contato'); }
      r.__p = p; r.__m = m; return r;
    }).sort(function(a, b){ return b.__p - a.__p; }).slice(0, 5);
    comList($('hojePlano'), plano, function(r){ return { alerta: r.__m.some(function(x){ return /atrasado/.test(x); }), meta: r.__m.join(' · ') + (r.vendedor ? ' · ' + vn(r.vendedor) : ''), tag: r.etapa || r.status || 'Rascunho' }; }, 'Nenhum lead aberta.', true);
    comList($('hojeAgora'), agora, function(r){
      var n = atras(r);
      return { alerta: n > 0, meta: (n > 0 ? '⚠ Atrasado há ' + n + (n === 1 ? ' dia' : ' dias') : 'Hoje') + (r.proximo_passo ? ' · ' + r.proximo_passo : '') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhum contato para hoje. 🎉', true);
    addLote($('hojeAgora'), agora);
    renderAgenda(abertas, hoje);
    var med = await mediaEtapas();
    var paradas = abertas.filter(function(r){
      if (!r.etapa) return false;
      var m = med[r.etapa], lim = (m && m.n >= 3) ? Math.max(3, Math.ceil(m.media)) : 14;
      r.__lim = lim; r.__media = (m && m.n >= 3) ? Math.round(m.media * 10) / 10 : null;
      return diasEtapa(r) > lim;
    }).sort(function(a, b){ return (diasEtapa(b) - b.__lim) - (diasEtapa(a) - a.__lim); }).slice(0, 20);
    comList($('hojeParadas'), paradas, function(r){
      return { alerta: true, meta: 'Há ' + diasEtapa(r) + ' dias em ' + r.etapa + (r.__media != null ? ' (média ' + r.__media + ' d)' : ' (limite ' + r.__lim + ' d)') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa };
    }, 'Nenhum lead parado além do normal.', true);
    comList($('hojePend'), pend, function(r){ return { meta: r.pendencia_interna + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' }; }, 'Nenhuma pendência interna.');
    comList($('hojeRiscos'), riscos, function(r){ return { alerta: true, meta: r.risco_motivo, tag: r.etapa || r.status || 'Rascunho' }; }, 'Nenhum risco registrado.');
    var falta = abertas.map(function(r){
      var f = []; if (!r.etapa) f.push('etapa'); if (!r.proximo_passo) f.push('próximo passo'); if (!r.proxima_contato) f.push('próximo contato');
      return { r:r, f:f };
    }).filter(function(x){ return x.f.length; });
    comList($('hojeFalta'), falta.slice(0, 30).map(function(x){ x.r.__falta = x.f; return x.r; }), function(r){
      return { meta: 'Faltam: ' + r.__falta.join(', ') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Todos os leads em aberto estão completos.');
    comList($('hojeSemAgenda'), semAgenda.slice(0, 30), function(r){
      return { meta: 'Última atualização ' + fmtDate(r.updated_at || r.created_at) + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Todos os leads têm próximo contato.', true);
  }

  async function quickUpdate(r, patch, btns){
    btns.forEach(function(b){ b.disabled = true; });
    var res = await sb.from('leads').update(patch).eq('id', r.id);
    if (res.error) { console.error(res.error); $('comStatus').textContent = 'Não foi possível atualizar o lead agora.'; btns.forEach(function(b){ b.disabled = false; }); return; }
    reloadOps();
  }
  function reloadOps(){ if (currentView === 'hoje') loadHoje(); else loadCom(); }

  // Push no celular (app fechado): exige VAPID_PUBLIC preenchida, migration_push.sql e a função push-diario.
  var VAPID_PUBLIC = 'BBPihp8PmHyf28oQ1KqZXRfCBp9R_hrBqSv5gRosEIeLK3VObctG2j_FBhE8KmYN0IyI31R56wVPiInf-6Qq_Yg';
  function b64ToU8(b){ var p = '='.repeat((4 - b.length % 4) % 4), s = (b + p).replace(/-/g, '+').replace(/_/g, '/'), r = atob(s), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  async function ativaPush(){
    if (!VAPID_PUBLIC || !('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted') return;
    try {
      var reg = await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey: b64ToU8(VAPID_PUBLIC) });
      var j = sub.toJSON();
      await sb.from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict:'endpoint', ignoreDuplicates:true });
    } catch(e) { console.error('push', e); }
  }

  // Avisos de follow-up (funcionam com o app aberto/instalado em segundo plano)
  var avisoTimer = null;
  async function checarAvisos(){
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var hoje = isoDay(new Date());
    var r = await sb.from('leads').select('id', { count:'exact', head:true }).is('deleted_at', null).lte('proxima_contato', hoje).not('status', 'in', '("Ganha","Perdida","Descartada")');
    var n = r.count || 0; if (r.error || !n) return;
    var chave = 'avisoFollowup'; var ult = '';
    try { ult = localStorage.getItem(chave) || ''; } catch(e) {}
    if (ult === hoje + ':' + n) return;
    try { localStorage.setItem(chave, hoje + ':' + n); } catch(e) {}
    new Notification('Follow-ups para hoje', { body: n + ' contato(s) vencido(s) ou para hoje. Abra a tela Hoje.', icon: 'icons/icon-192.png?v=2' });
  }
  function iniciarAvisos(){
    if (avisoTimer) clearInterval(avisoTimer);
    checarAvisos(); avisoTimer = setInterval(checarAvisos, 15 * 60 * 1000);
  }
  function atualizaBtnAvisos(){
    var b = $('notifBtn'); if (!b) return;
    if (!('Notification' in window)) { b.classList.add('hidden'); return; }
    b.textContent = Notification.permission === 'granted' ? 'Avisos de follow-up: ativos' : 'Ativar avisos de follow-up';
  }
