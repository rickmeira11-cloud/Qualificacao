  // Reatribuição de leads e alerta de SLA (somente gestor). SQL: migration_reatribuicao.sql
  var SLA_PRIMEIRO_H = 24, SLA_ATRASO_D = 2;
  var histSel = {};
  var reatribIds = [], vendedoresCache = null;

  function histSelIds(){ return Object.keys(histSel); }
  function atualizaSelBar(){
    var n = histSelIds().length;
    $('histSelBar').classList.toggle('hidden', !isGestor || !n);
    $('histSelCount').textContent = n + ' selecionado(s)';
  }
  function limpaSelecao(){ histSel = {}; atualizaSelBar(); document.querySelectorAll('#historyList .hist-sel').forEach(function(c){ c.checked = false; }); }

  async function carregaVendedores(){
    if (vendedoresCache) return vendedoresCache;
    var r = await sb.rpc('listar_vendedores');
    if (r.error) { console.error(r.error); return null; }
    vendedoresCache = r.data || []; return vendedoresCache;
  }
  async function abrirReatrib(ids){
    if (!isGestor || !ids.length) return;
    reatribIds = ids; $('reatribMsg').textContent = '';
    $('reatribInfo').textContent = ids.length + ' lead(s) serão passados para o vendedor escolhido.';
    var sel = $('reatribSel'); sel.innerHTML = '<option value="">Carregando...</option>';
    showModal($('reatribModal'));
    var v = await carregaVendedores();
    if (!v) { sel.innerHTML = '<option value="">—</option>'; $('reatribMsg').textContent = 'Não foi possível listar os vendedores. Rode migration_reatribuicao.sql no Supabase.'; return; }
    sel.innerHTML = '<option value="">Escolha o vendedor…</option>';
    v.forEach(function(u){ var o = document.createElement('option'); o.value = u.id; o.textContent = (u.apelido || u.nome || u.email) + ' · ' + u.email; sel.appendChild(o); });
  }
  $('reatribClose').addEventListener('click', function(){ hideModal($('reatribModal')); });
  $('reatribCancel').addEventListener('click', function(){ hideModal($('reatribModal')); });
  $('reatribGo').addEventListener('click', async function(){
    var uid = $('reatribSel').value; if (!uid) { $('reatribMsg').textContent = 'Escolha o vendedor.'; return; }
    var btn = this; btn.disabled = true; $('reatribMsg').textContent = 'Reatribuindo...';
    var r = await sb.rpc('reatribuir_leads', { p_ids: reatribIds, p_user: uid });
    btn.disabled = false;
    if (r.error) { console.error(r.error); $('reatribMsg').textContent = 'Não foi possível reatribuir' + (r.error.message ? ' (' + r.error.message + ')' : '') + '.'; return; }
    hideModal($('reatribModal')); limpaSelecao();
    if (currentView === 'hist') loadHistory(false); else if (currentView === 'hoje') loadHoje(); else if (currentView === 'com') loadCom();
  });
  $('histSelBtn').addEventListener('click', function(){ abrirReatrib(histSelIds()); });
  $('histSelClear').addEventListener('click', limpaSelecao);

  // Checkbox de seleção em cada linha da lista (gestor).
  function addSelecao(item, row){
    if (!isGestor || row.deleted_at) return;
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'hist-sel'; cb.checked = !!histSel[row.id];
    cb.setAttribute('aria-label', 'Selecionar ' + (row.empresa || 'lead'));
    cb.addEventListener('click', function(e){ e.stopPropagation(); });
    cb.addEventListener('change', function(){ if (cb.checked) histSel[row.id] = 1; else delete histSel[row.id]; atualizaSelBar(); });
    item.insertBefore(cb, item.firstChild);
  }

  // Card de SLA no Dashboard > Hoje: leads sem 1º contato no prazo ou com contato muito atrasado, por vendedor.
  function renderSla(abertas, hojeD){
    var card = $('hojeSlaCard'); card.classList.toggle('hidden', !isGestor);
    if (!isGestor) return;
    var agora = Date.now(), lim = isoDay(new Date(hojeD.getTime() - SLA_ATRASO_D * 86400000));
    var por = {};
    abertas.forEach(function(r){
      var sem1 = !(Number(r.tentativas) > 0) && r.created_at && (agora - new Date(r.created_at).getTime()) > SLA_PRIMEIRO_H * 3600000;
      var atr = !!r.proxima_contato && r.proxima_contato < lim;
      if (!sem1 && !atr) return;
      var k = r.vendedor || 'Sem vendedor'; var o = por[k] || (por[k] = { sem1:0, atr:0, ids:[] });
      if (sem1) o.sem1++; if (atr) o.atr++; o.ids.push(r.id);
    });
    var nomes = Object.keys(por).sort(function(a, b){ return por[b].ids.length - por[a].ids.length; });
    var box = $('hojeSla'); box.innerHTML = '';
    if (!nomes.length) { box.innerHTML = '<p class="side-note">Nenhum lead com SLA vencido. 🎉</p>'; card.classList.add('hidden'); return; }
    var t = document.createElement('table'); t.className = 'tbl';
    t.innerHTML = '<thead><tr><th>Vendedor</th><th>Sem 1º contato (&gt;' + SLA_PRIMEIRO_H + 'h)</th><th>Contato atrasado (&gt;' + SLA_ATRASO_D + ' dias)</th><th></th></tr></thead>';
    var tb = document.createElement('tbody');
    nomes.forEach(function(n){
      var o = por[n], tr = document.createElement('tr');
      tr.innerHTML = '<td data-l="Vendedor">' + escapeHtml(n) + '</td><td data-l="Sem 1º contato">' + o.sem1 + '</td><td data-l="Atrasados">' + o.atr + '</td><td></td>';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.textContent = 'Reatribuir ' + o.ids.length;
      b.addEventListener('click', function(){ abrirReatrib(o.ids); });
      tr.lastChild.appendChild(b); tb.appendChild(tr);
    });
    t.appendChild(tb); box.appendChild(t);
  }
