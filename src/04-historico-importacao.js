  function getHistoryFilters(){
    return {
      status: $('hf-status').value,
      vendedor: $('hf-vendedor').value.trim(),
      empresa: $('hf-empresa').value.trim(),
      uf: $('hf-uf').value,
      canal: $('hf-canal').value,
      tag: $('hf-tag').value.trim(),
      excluidas: $('hf-excluidas').value,
      de: $('hf-de').value,
      ate: $('hf-ate').value
    };
  }

  function likePattern(s){ return '%' + s.replace(/[\\%_]/g, '\\$&') + '%'; }

  function semAcento(s){ return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  async function buildHistoryQuery(cols, opts){
    var f = getHistoryFilters();
    var q = sb.from('leads').select(cols || '*', opts).order('updated_at', { ascending:false, nullsFirst:false }).order('id', { ascending:false });
    if (f.status) q = q.eq('status', f.status);
    q = f.excluidas ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null);
    if (f.vendedor) q = q.ilike('vendedor', likePattern(f.vendedor));
    if (f.empresa) {
      var ids = [];
      var rr = await sb.rpc('buscar_leads', { q: f.empresa, lim: 50 });
      if (!rr.error && Array.isArray(rr.data)) {
        var n = semAcento(f.empresa);
        ids = rr.data.filter(function(x){ return semAcento(x.empresa).indexOf(n) >= 0; }).map(function(x){ return x.id; });
      }
      if (ids.length) q = q.or('empresa.ilike.' + likePattern(f.empresa).replace(/[,()]/g, ' ') + ',id.in.(' + ids.join(',') + ')');
      else q = q.ilike('empresa', likePattern(f.empresa));
    }
    if (f.uf) q = q.eq('uf', f.uf);
    if (f.canal) q = q.eq('canal', f.canal);
    if (f.tag) q = q.ilike('tags', likePattern(f.tag));
    if (f.de) q = q.gte('created_at', new Date(f.de + 'T00:00:00').toISOString());
    if (f.ate) {
      var fim = new Date(f.ate + 'T00:00:00'); fim.setDate(fim.getDate() + 1);
      q = q.lt('created_at', fim.toISOString());
    }
    return { q: q };
  }

  function fmtDay(s){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? (m[3] + '/' + m[2] + '/' + m[1]) : (s || '');
  }

  function toIntOrNull(v){
    var n = parseInt(v, 10);
    return (isNaN(n) || n < 0) ? null : n;
  }

  function scheduleHistoryReload(){
    clearTimeout(histDebounce);
    histDebounce = setTimeout(function(){ loadHistory(false); }, 300);
  }

  var HF_ROTULOS = { 'hf-status':'Status', 'hf-vendedor':'Vendedor', 'hf-empresa':'Empresa', 'hf-uf':'UF', 'hf-canal':'Canal', 'hf-tag':'Tag', 'hf-excluidas':'Excluídas', 'hf-de':'De', 'hf-ate':'Até' };
  function limpaCamposFiltro(){ Object.keys(HF_ROTULOS).forEach(function(id){ $(id).value = ''; }); $('hf-salvos').value = ''; $('hfDelSavedBtn').classList.add('hidden'); }
  function renderChips(){
    var box = $('hfChips'); box.innerHTML = ''; var n = 0;
    Object.keys(HF_ROTULOS).forEach(function(id){
      var el = $(id), v = el.value; if (!v) return; n++;
      var txt = id === 'hf-excluidas' ? 'Só excluídas' : (/^hf-(de|ate)$/.test(id) ? fmtDay(v) : v);
      var c = document.createElement('button'); c.type = 'button'; c.className = 'hf-chip';
      c.innerHTML = '<span>' + escapeHtml(HF_ROTULOS[id] + ': ' + txt) + '</span><b aria-hidden="true">&times;</b>';
      c.setAttribute('aria-label', 'Remover filtro ' + HF_ROTULOS[id]);
      c.addEventListener('click', function(){ el.value = ''; loadHistory(true); });
      box.appendChild(c);
    });
    var ct = $('hfCount'); ct.textContent = n; ct.classList.toggle('hidden', !n);
    $('hfOpenBtn').classList.toggle('on', n > 0);
  }
  function hfAddVend(v){
    var s = $('hf-vendedor'); if (!v) return;
    for (var i = 0; i < s.options.length; i++) if (s.options[i].value === v) return;
    var op = document.createElement('option'); op.value = v; op.textContent = vn(v); s.appendChild(op);
  }
  async function hfCarregaVendedores(){
    try {
      var r = await sb.from('leads').select('vendedor').not('vendedor', 'is', null).limit(5000);
      var cur = $('hf-vendedor').value, set = {};
      (r.data || []).forEach(function(x){ if (x.vendedor && String(x.vendedor).trim()) set[String(x.vendedor).trim()] = 1; });
      var s = $('hf-vendedor'); s.innerHTML = '<option value="">Todos</option>';
      Object.keys(set).sort(function(a, b){ return vn(a).localeCompare(vn(b), 'pt-BR'); }).forEach(hfAddVend);
      if (cur) { hfAddVend(cur); s.value = cur; }
    } catch (e) {}
  }
  $('hfOpenBtn').addEventListener('click', function(){ showModal($('filtroModal')); hfCarregaVendedores(); });
  $('filtroClose').addEventListener('click', function(){ hideModal($('filtroModal')); });
  $('filtroModal').addEventListener('mousedown', function(e){ if (e.target === this) hideModal(this); });
  $('filtroModal').addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('hfApplyBtn').click(); } });
  $('hfApplyBtn').addEventListener('click', function(){ hideModal($('filtroModal')); loadHistory(true); });
  $('hfClearBtn').addEventListener('click', function(){ limpaCamposFiltro(); hideModal($('filtroModal')); loadHistory(true); });
  var FILTROS_KEY = 'filtrosHistorico';
  var HF_IDS = ['hf-status','hf-vendedor','hf-empresa','hf-uf','hf-canal','hf-tag','hf-excluidas','hf-de','hf-ate'];
  function lerFiltros(){ try { return JSON.parse(localStorage.getItem(FILTROS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function gravarFiltros(o){ try { localStorage.setItem(FILTROS_KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function renderFiltrosSalvos(sel){
    var o = lerFiltros(), s = $('hf-salvos'); s.innerHTML = '<option value="">— escolher —</option>';
    Object.keys(o).sort().forEach(function(n){ var op = document.createElement('option'); op.value = n; op.textContent = n; s.appendChild(op); });
    if (sel && o[sel]) s.value = sel;
    $('hfDelSavedBtn').classList.toggle('hidden', !s.value);
  }
  $('hf-salvos').addEventListener('change', function(){
    var f = lerFiltros()[this.value];
    $('hfDelSavedBtn').classList.toggle('hidden', !this.value);
    if (!f) return;
    if (f['hf-vendedor']) hfAddVend(f['hf-vendedor']);
    HF_IDS.forEach(function(id){ $(id).value = f[id] || ''; });
  });
  $('hfSaveBtn').addEventListener('click', function(){
    var nome = (window.prompt('Nome para este filtro:') || '').trim().slice(0, 40);
    if (!nome) return;
    var o = lerFiltros(), f = {}; HF_IDS.forEach(function(id){ f[id] = $(id).value; });
    o[nome] = f;
    if (!gravarFiltros(o)) { window.alert('Não foi possível salvar o filtro neste navegador.'); return; }
    renderFiltrosSalvos(nome);
  });
  $('hfDelSavedBtn').addEventListener('click', function(){
    var nome = $('hf-salvos').value; if (!nome || !window.confirm('Excluir o filtro "' + nome + '"?')) return;
    var o = lerFiltros(); delete o[nome]; gravarFiltros(o); renderFiltrosSalvos();
  });
  renderFiltrosSalvos();
  $('histPrevBtn').addEventListener('click', function(){ if (histPage > 0) loadHistory(false, histPage - 1); });
  $('histNextBtn').addEventListener('click', function(){ loadHistory(false, histPage + 1); });

  async function deleteLead(row){
    if (!window.confirm('Excluir o lead de "' + (row.empresa || 'sem nome') + '"?')) return;
    var res = await sb.rpc('soft_delete_lead', { p_id: row.id });
    if (res.error) {
      console.error(res.error);
      window.alert('Não foi possível excluir o lead.' + (res.error.code ? ' (código ' + res.error.code + ')' : ''));
      return;
    }
    if (currentEditId === row.id) clearForm();
    loadHistory(false);
    loadAgenda();
  }

  async function apagarDeVez(row){
    if (!window.confirm('Apagar DEFINITIVAMENTE o lead de "' + (row.empresa || 'sem nome') + '", com contatos, histórico e anexos? Não dá para desfazer.')) return;
    if (!window.confirm('Confirma? Exporte os dados antes se precisar guardar uma cópia.')) return;
    var ar = await sb.from('lead_arquivos').select('path').eq('lead_id', row.id);
    var paths = (ar.data || []).map(function(x){ return x.path; }).filter(Boolean);
    if (paths.length) {
      var rm = await sb.storage.from('anexos').remove(paths);
      if (rm.error) { console.error(rm.error); window.alert('Não foi possível apagar os anexos do lead. Nada foi apagado.'); return; }
    }
    var res = await sb.rpc('apagar_lead_definitivo', { p_id: row.id });
    if (res.error) { console.error(res.error); window.alert('Não foi possível apagar o lead.' + (res.error.code ? ' (código ' + res.error.code + ')' : '')); return; }
    loadHistory(false);
  }

  async function exportarDadosLead(){
    if (!currentEditId) return;
    if (!window.confirm('Baixar todos os dados deste lead em um arquivo JSON?')) return;
    var res = await sb.rpc('exportar_dados_lead', { p_id: currentEditId });
    if (res.error) { console.error(res.error); window.alert('Não foi possível exportar os dados.' + (res.error.code ? ' (código ' + res.error.code + ')' : '')); return; }
    var blob = new Blob([JSON.stringify(res.data, null, 2)], { type:'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lead-' + currentEditId + '-dados.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  }
  $('lgpdBtn').addEventListener('click', exportarDadosLead);

  async function restoreLead(row){
    if (!window.confirm('Restaurar o lead de "' + (row.empresa || 'sem nome') + '"?')) return;
    var res = await sb.rpc('restore_lead', { p_id: row.id });
    if (res.error) {
      console.error(res.error);
      window.alert('Não foi possível restaurar o lead.' + (res.error.code ? ' (código ' + res.error.code + ')' : ''));
      return;
    }
    loadHistory(true);
    loadAgenda();
  }

  // Mesclar lead duplicado no lead aberto.
  var mergeTimer = null;
  function fecharMerge(){ $('mergeModal').classList.add('hidden'); }
  $('mergeBtn').addEventListener('click', function(){
    $('mergeBusca').value = (currentRow && currentRow.cnpj) || ''; $('mergeLista').innerHTML = ''; $('mergeMsg').textContent = '';
    $('mergeModal').classList.remove('hidden'); $('mergeBusca').focus(); if ($('mergeBusca').value) buscaMerge();
  });
  $('mergeClose').addEventListener('click', fecharMerge);
  $('mergeModal').addEventListener('click', function(e){ if (e.target === this) fecharMerge(); });
  $('mergeBusca').addEventListener('input', function(){ clearTimeout(mergeTimer); mergeTimer = setTimeout(buscaMerge, 300); });
  async function buscaMerge(){
    var q = $('mergeBusca').value.trim(), box = $('mergeLista'); box.innerHTML = '';
    var dig = q.replace(/\D/g, '');
    if (q.length < 3 && dig.length < 14) return;
    var qb = sb.from('leads').select('*').is('deleted_at', null).neq('id', currentEditId).limit(20);
    qb = dig.length >= 14 ? qb.eq('cnpj', dig) : qb.ilike('empresa', '%' + q.replace(/[%,()]/g, ' ') + '%');
    var r = await qb;
    if (r.error) { $('mergeMsg').textContent = 'Não foi possível buscar agora.'; return; }
    if (!(r.data || []).length) { box.innerHTML = '<p class="side-note">Nenhum lead encontrado.</p>'; return; }
    r.data.forEach(function(row){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'button'); it.tabIndex = 0;
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div><div class="hist-meta">' +
        escapeHtml([vn(row.vendedor), row.status, row.cnpj ? formataCnpj(row.cnpj) : ''].filter(Boolean).join(' · ')) + '</div></div><div class="hist-right"><span class="hist-pill" style="background:var(--bad); color:#fff;">Mesclar</span></div>';
      var go = function(){ mesclar(row); };
      it.addEventListener('click', go); it.addEventListener('keydown', function(e){ if (e.key === 'Enter') go(); });
      box.appendChild(it);
    });
  }
  async function mesclar(dup){
    if (!window.confirm('Mesclar "' + (dup.empresa || 'lead') + '" neste lead? O duplicado será excluído.')) return;
    $('mergeMsg').textContent = 'Mesclando...';
    var principal = currentRow || {};
    var patch = {}, SKIP = { vendedor:1, obs:1, links:1, status:1, etapa:1 };
    Object.keys(fieldToColumn).forEach(function(id){
      var c = fieldToColumn[id]; if (SKIP[c]) return;
      var vazio = principal[c] == null || String(principal[c]).trim() === '';
      if (vazio && dup[c] != null && String(dup[c]).trim() !== '') patch[c] = dup[c];
    });
    var junta = function(a, b, sep){ a = (a || '').trim(); b = (b || '').trim(); if (!b || a.indexOf(b) >= 0) return a; return a ? a + sep + b : b; };
    var obs = junta(principal.obs, dup.obs ? '[Mesclada de ' + (dup.empresa || 'duplicada') + '] ' + dup.obs : '', '\n');
    if (obs !== (principal.obs || '').trim()) patch.obs = obs;
    var lk = junta(principal.links, dup.links, '\n'); if (lk && lk !== (principal.links || '').trim()) patch.links = lk;
    if (Object.keys(patch).length) {
      var u = await sb.from('leads').update(patch).eq('id', currentEditId);
      if (u.error) { console.error(u.error); $('mergeMsg').textContent = 'Não foi possível atualizar o lead principal.'; return; }
    }
    var m = await sb.from('lead_contatos').update({ lead_id: currentEditId }).eq('lead_id', dup.id);
    if (m.error) { console.error(m.error); $('mergeMsg').textContent = 'Campos mesclados, mas os contatos não foram movidos (rode migration_mesclar.sql). O duplicado foi mantido.'; return; }
    var d = await sb.rpc('soft_delete_lead', { p_id: dup.id });
    if (d.error) { console.error(d.error); $('mergeMsg').textContent = 'Mesclado, mas não foi possível excluir o duplicado.'; return; }
    var fresh = await sb.from('leads').select('*').eq('id', currentEditId).maybeSingle();
    if (fresh.data) { currentRow = fresh.data; applyFormData(fresh.data); syncEtapaStatus('status'); }
    fecharMerge(); setSaveStatus('Lead mesclado com "' + (dup.empresa || 'duplicada') + '".');
  }

  // Importação de leads por CSV.
  function parseCsv(txt){
    txt = txt.replace(/^\uFEFF/, '');
    var primeira = txt.split(/\r?\n/)[0] || '';
    var sep = (primeira.split(';').length >= primeira.split(',').length) ? ';' : ',';
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(function(x){ return x.trim(); })) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some(function(x){ return x.trim(); })) rows.push(row);
    return rows;
  }
  var IMPORT_COLS = { empresa:'empresa', contato:'contato', email:'contato_email', 'e-mail':'contato_email', telefone:'contato_telefone', cnpj:'cnpj', cidade:'cidade', uf:'uf', canal:'canal', segmento:'segmento', erp:'erp', cargo:'cargo', valor:'valor_oportunidade', tags:'tags', tag:'tags', campanha:'tags', consentimento:'consentimento', lgpd:'consentimento', 'data do consentimento':'consentimento_em', 'origem do consentimento':'consentimento_origem' };
  var importPend = [];
  function semAcento(s){ return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  $('hfImportBtn').addEventListener('click', function(){ $('hfImportFile').value = ''; $('hfImportFile').click(); });
  $('importClose').addEventListener('click', function(){ $('importModal').classList.add('hidden'); });
  $('hfImportFile').addEventListener('change', async function(){
    var f = this.files && this.files[0]; if (!f) return;
    $('importModal').classList.remove('hidden'); $('importMsg').textContent = ''; $('importGo').disabled = true; $('importResumo').textContent = 'Lendo arquivo...';
    var linhas = parseCsv(await f.text());
    if (linhas.length < 2) { $('importResumo').textContent = 'Arquivo vazio ou sem linhas de dados.'; return; }
    var cab = linhas[0].map(function(x){ return IMPORT_COLS[semAcento(x)] || null; });
    if (cab.indexOf('empresa') < 0) { $('importResumo').textContent = 'Não encontrei a coluna "Empresa" no cabeçalho.'; return; }
    var ex = await sb.from('leads').select('empresa,cnpj').is('deleted_at', null).limit(5000);
    var nomes = {}, cnpjs = {};
    (ex.data || []).forEach(function(r){ if (r.empresa) nomes[semAcento(r.empresa)] = 1; if (r.cnpj) cnpjs[r.cnpj] = 1; });
    var ok = [], dup = 0, inval = 0, semCnpj = 0, vistos = {};
    linhas.slice(1).forEach(function(l){
      var rec = {};
      cab.forEach(function(c, i){ if (c && (l[i] || '').trim()) rec[c] = l[i].trim(); });
      if (!rec.empresa) { inval++; return; }
      rec.cnpj = (rec.cnpj || '').replace(/\D/g, '');
      if (!validaCnpj(rec.cnpj)) { semCnpj++; return; }
      if (rec.segmento) rec.segmento = normSegmento(rec.segmento) || 'Outro';
      if (rec.uf) rec.uf = rec.uf.toUpperCase().slice(0, 2);
      if (rec.tags) rec.tags = normTags(rec.tags);
      if (rec.consentimento) { var cs = semAcento(rec.consentimento); rec.consentimento = /^(sim|s|concedido|autorizou|autorizado|true|1)$/.test(cs) ? 'concedido' : (/^(nao|n|negado|false|0)$/.test(cs) ? 'negado' : null); if (!rec.consentimento) delete rec.consentimento; }
      if (rec.consentimento_em) { var dm = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rec.consentimento_em); if (dm) rec.consentimento_em = dm[3] + '-' + dm[2] + '-' + dm[1]; if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.consentimento_em)) delete rec.consentimento_em; }
      if (rec.valor_oportunidade) { var v = Number(String(rec.valor_oportunidade).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); if (isFinite(v) && v >= 0) rec.valor_oportunidade = v; else delete rec.valor_oportunidade; }
      var nk = semAcento(rec.empresa);
      if ((rec.cnpj && cnpjs[rec.cnpj]) || nomes[nk] || vistos[nk]) { dup++; return; }
      vistos[nk] = 1; ok.push(rec);
    });
    importPend = ok;
    $('importResumo').innerHTML = '<p><b>' + ok.length + '</b> lead(s) novo(s) para importar.<br>' + dup + ' ignorado(s) por já existirem (CNPJ ou nome).<br>' + inval + ' linha(s) sem empresa.<br>' + semCnpj + ' linha(s) sem CNPJ válido (obrigatório).</p>';
    $('importGo').disabled = !ok.length; $('importGo').textContent = 'Importar ' + ok.length + ' lead(s)';
  });
  $('importGo').addEventListener('click', async function(){
    var btn = this; btn.disabled = true; $('importMsg').textContent = 'Importando...';
    var cls = classify(0, false, false, crits.length);
    var base = { vendedor: firstNameFromEmail(currentLoginEmail), status: 'Rascunho', flag_financeiro: false, flag_aderencia: false, total: 0, classificacao: cls.cls, classificacao_label: cls.label };
    var lote = importPend.map(function(r){ var o = Object.assign({}, base, r); crits.forEach(function(c){ o['crit_' + c] = null; }); return o; });
    var feitos = 0;
    for (var i = 0; i < lote.length; i += 100) {
      var r = await sb.from('leads').insert(lote.slice(i, i + 100));
      if (r.error) { console.error(r.error); $('importMsg').textContent = 'Erro após ' + feitos + ' lead(s): ' + (r.error.message || 'falha ao inserir') + '. Parte já foi importada.'; btn.disabled = false; return; }
      feitos += Math.min(100, lote.length - i);
    }
    importPend = []; $('importMsg').textContent = feitos + ' lead(s) importada(s).';
    if (currentView === 'hist') { try { loadHistory(true); } catch(e) {} }
  });

  // Tema único (claro); atalhos de teclado
  try { localStorage.removeItem('tema'); } catch(e) {}
  document.documentElement.removeAttribute('data-theme');
  var tcm = document.querySelector('meta[name="theme-color"]'); if (tcm) tcm.setAttribute('content', '#131428');
  document.addEventListener('keydown', function(e){
    if (e.ctrlKey || e.metaKey || e.altKey || $('appScreen').classList.contains('hidden')) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if (document.querySelector('.modal-overlay:not(.hidden)')) return;
    var k = e.key.toLowerCase();
    if (k === 'n') { e.preventDefault(); location.hash = '#/cadastro'; }
    else if (k === 'h') { e.preventDefault(); location.hash = '#/hoje'; }
    else if (k === 'c') { e.preventDefault(); location.hash = '#/comercial'; }
    else if (k === 'p') { e.preventDefault(); location.hash = '#/painel'; }
    else if (k === '/') { e.preventDefault(); $('gsearchInput').focus(); }
  });

  // Busca de leads sem acento/caixa via função do banco (migration_busca_sem_acento.sql); sem ela, cai no ilike antigo.
  async function buscaLeads(q, lim){
    var r = await sb.rpc('buscar_leads', { q: q, lim: lim });
    if (!r.error && Array.isArray(r.data)) return r;
    var dig = q.replace(/\D/g, '');
    var like = likePattern(q).replace(/[,()]/g, ' ');
    var filtros = ['empresa.ilike.' + like, 'contato.ilike.' + like, 'contato_email.ilike.' + like];
    if (dig.length >= 4) filtros.push('cnpj.like.%' + dig + '%');
    return await sb.from('leads').select('*').is('deleted_at', null).order('updated_at', { ascending:false }).limit(lim).or(filtros.join(','));
  }

  // Busca global
  var gsTimer = null, gsSeq = 0;
  function gsFecha(){ $('gsearchRes').classList.add('hidden'); }
  async function gsBusca(){
    var q = $('gsearchInput').value.trim(), box = $('gsearchRes'), seq = ++gsSeq;
    var dig = q.replace(/\D/g, '');
    if (q.length < 2 && dig.length < 4) { gsFecha(); return; }
    var r = await buscaLeads(q, 8);
    if (seq !== gsSeq) return;
    box.innerHTML = ''; box.classList.remove('hidden');
    if (r.error) { box.innerHTML = '<p class="side-note" style="margin:8px;">Não foi possível buscar agora.</p>'; return; }
    if (!(r.data || []).length) { box.innerHTML = '<p class="side-note" style="margin:8px;">Nenhum lead encontrado.</p>'; return; }
    r.data.forEach(function(row){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'option'); it.tabIndex = 0;
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div><div class="hist-meta">' +
        escapeHtml([row.contato, vn(row.vendedor), row.cnpj ? formataCnpj(row.cnpj) : ''].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div class="hist-right"><span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(row.etapa || row.status || 'Rascunho') + '</span></div>';
      var go = function(){ gsFecha(); $('gsearchInput').value = ''; openLead(row); };
      it.addEventListener('click', go); it.addEventListener('keydown', function(e){ if (e.key === 'Enter') go(); });
      box.appendChild(it);
    });
  }
  $('gsearchInput').addEventListener('input', function(){ clearTimeout(gsTimer); gsTimer = setTimeout(gsBusca, 300); });
  $('gsearchInput').addEventListener('keydown', function(e){ if (e.key === 'Escape') { gsFecha(); this.blur(); } });
  document.addEventListener('click', function(e){ if (!$('gsearch').contains(e.target)) gsFecha(); });

  // Barra de salvar sempre visível quando há alterações no lead; Ctrl/Cmd+S também salva.
  function syncSaveBar(){
    var mostra = isFichaView() && isDirty;
    $('saveBar').classList.toggle('hidden', !mostra);
    var sb_ = $('saveBtn'); $('saveBarBtn').disabled = sb_.disabled; $('saveBarBtn').textContent = sb_.disabled ? 'Salvando...' : 'Salvar alterações';
  }
  setInterval(syncSaveBar, 300);
  $('saveBarBtn').addEventListener('click', function(){ $('saveBtn').click(); });
  document.addEventListener('keydown', function(e){
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && isFichaView() && !$('appScreen').classList.contains('hidden')) { e.preventDefault(); if (!$('saveBtn').disabled) $('saveBtn').click(); }
  });

  function openLead(row){
    if (!confirmDiscard()) return;
    applyFormData(row); syncEtapaStatus('status');
    currentEditId = row.id; currentRow = row;
    refreshAuditBtn();
    showView(isFichaView() ? currentView : 'cad');
    setSaveStatus('Lead de "' + (row.empresa || 'lead') + '" carregado. Salvar vai atualizar este registro.');
    window.scrollTo({ top:0, behavior:'smooth' });
  }

  var histTotal = null;
  function renderHistory(rows, total){
    var container = $('historyList');
    container.innerHTML = '';
    var pages = total != null ? Math.max(1, Math.ceil(total / HIST_SIZE)) : null;
    var temProx = pages != null ? histPage + 1 < pages : rows.length === HIST_SIZE;
    $('histPager').classList.toggle('hidden', histPage === 0 && !temProx);
    $('histPrevBtn').disabled = histPage === 0;
    $('histNextBtn').disabled = !temProx;
    $('histPageInfo').textContent = 'Página ' + (histPage + 1) + (pages != null ? ' de ' + pages : '');
    if(!rows || !rows.length){
      $('historyStatus').textContent = 'Nenhum lead encontrado.';
      return;
    }
    var ini = histPage * HIST_SIZE;
    $('historyStatus').textContent = (histAviso ? histAviso + ' ' : '') + 'Mostrando ' + (ini + 1) + '–' + (ini + rows.length) + (total != null ? ' de ' + total : '') + ' lead(s). Clique para abrir.';
    rows.forEach(function(row){
      var item = document.createElement('div');
      item.className = 'hist-item' + (histDestaque && row.id === histDestaque ? ' novo' : '');
      item.setAttribute('role', 'button');
      item.tabIndex = 0;
      var cls = ['A','B','C','I'].indexOf(row.classificacao) !== -1 ? row.classificacao : 'C';
      var vendedorTxt = row.vendedor ? (' · ' + vn(row.vendedor)) : '';
      var proximoTxt = row.proxima_contato ? (' · próx. contato: ' + fmtDay(row.proxima_contato)) : '';
      item.innerHTML =
        '<div class="hist-main">' +
          '<div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
          '<div class="hist-meta">' + escapeHtml('Atualizado ' + fmtDate(row.updated_at || row.created_at)) + escapeHtml(vendedorTxt) + escapeHtml(proximoTxt) + '</div>' +
        '</div>' +
        '<div class="hist-right">' +
          (row.total != null ? '<span class="hist-score">' + escapeHtml(row.total) + '</span>' : '') +
          '<span class="hist-pill ' + cls + '">' + escapeHtml(row.classificacao_label || row.classificacao || '') + '</span>' +
          '<span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(row.status || 'Rascunho') + '</span>' +
          (isGestor ? '<button class="hist-del" type="button">' + (row.deleted_at ? 'Restaurar' : 'Excluir') + '</button>' : '') +
          (isGestor && row.deleted_at ? '<button class="hist-del hist-purge" type="button">Apagar de vez</button>' : '') +
        '</div>';
      var excluida = !!row.deleted_at;
      if (excluida) item.style.opacity = '0.7';
      item.addEventListener('click', function(){ if (!excluida) openLead(row); });
      item.addEventListener('keydown', function(e){
        if (e.target === item && !excluida && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLead(row); }
      });
      var del = item.querySelector('.hist-del');
      if (del) del.addEventListener('click', function(e){ e.stopPropagation(); if (excluida) restoreLead(row); else deleteLead(row); });
      var purge = item.querySelector('.hist-purge');
      if (purge) purge.addEventListener('click', function(e){ e.stopPropagation(); apagarDeVez(row); });
      addSelecao(item, row);
      container.appendChild(item);
    });
    atualizaSelBar();
  }

  var HIST_SIZE = 10;
  async function loadHistory(reset, page){
    var seq = ++histSeq;
    if (reset) histPage = 0; else if (page != null) histPage = page;
    renderChips();
    var from = histPage * HIST_SIZE;
    $('historyStatus').textContent = 'Carregando...';
    var res = await (await buildHistoryQuery('*', { count:'exact' })).q.range(from, from + HIST_SIZE - 1);
    if (seq !== histSeq) return;
    if (res.error) {
      console.error(res.error);
      $('historyStatus').textContent = 'Não foi possível carregar o histórico agora.';
      return;
    }
    var data = res.data || [];
    histTotal = typeof res.count === 'number' ? res.count : null;
    if (!data.length && histPage > 0) { histPage = Math.max(0, Math.ceil((histTotal || 0) / HIST_SIZE) - 1); return loadHistory(false, histPage); }
    allHistoryRows = data;
    renderHistory(data, histTotal);
    histDestaque = null; histAviso = '';
  }

  async function loadAgenda(){
    var d = new Date();
    var hoje = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    var res = await sb.from('leads').select('*').is('deleted_at', null).lte('proxima_contato', hoje)
      .in('status', ['Rascunho','Em andamento','Aguardando retorno cliente','Em nutrição']).order('proxima_contato', { ascending:true }).limit(20);
    var card = $('agendaCard'), list = $('agendaList');
    list.innerHTML = '';
    if (res.error || !res.data || !res.data.length) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    res.data.forEach(function(row){
      var item = document.createElement('div');
      item.className = 'hist-item';
      item.setAttribute('role', 'button');
      item.tabIndex = 0;
      var atrasado = row.proxima_contato < hoje;
      var metaTxt = (atrasado ? 'Atrasado — contato previsto para ' : 'Contato previsto para hoje, ') + fmtDay(row.proxima_contato) + (row.vendedor ? ' · ' + row.vendedor : '');
      item.innerHTML =
        '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
        '<div class="hist-meta' + (atrasado ? ' atrasado' : '') + '">' + escapeHtml(metaTxt) + '</div></div>' +
        '<div class="hist-right"><span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(row.status || 'Rascunho') + '</span></div>';
      item.addEventListener('click', function(){ openLead(row); });
      item.addEventListener('keydown', function(e){
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLead(row); }
      });
      list.appendChild(item);
    });
  }

  function onLeadsChanged(){ scheduleHistoryReload(); loadAgenda(); if (currentView === 'hoje') loadHoje(); else if (currentView === 'com') loadCom(); }

  function baixaCsv(nome, linhas){
    var blob = new Blob(['﻿' + linhas.map(function(l){ return l.map(csvCell).join(';'); }).join('\r\n')], { type:'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome + '-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  }
  function csvCell(v){
    if (typeof v === 'number') return String(v);
    var t = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }

  function fmtDateTime(ts){
    var d = new Date(ts);
    if (isNaN(d)) return '';
    var p = function(n){ return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '/' + p(d.getMonth()+1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  async function exportCsv(){
    var btn = $('hfExportBtn');
    btn.disabled = true;
    var original = btn.textContent;
    btn.textContent = 'Exportando...';
    try{
      var res = await (await buildHistoryQuery()).q.limit(5000);
      if (res.error) throw res.error;
      var sim = function(v){ return v ? 'Sim' : 'Não'; };
      var colunas = [
        ['Criada em', function(r){ return fmtDateTime(r.created_at); }],
        ['Canal de origem', function(r){ return r.canal; }],
        ['Inbound/Outbound', function(r){ return fluxoDe(r); }],
        ['Vendedor', function(r){ return vn(r.vendedor); }],
        ['Empresa', function(r){ return r.empresa; }],
        ['CNPJ', function(r){ return r.cnpj ? formataCnpj(r.cnpj) : ''; }],
        ['Contato', function(r){ return r.contato; }],
        ['E-mail do contato', function(r){ return r.contato_email; }],
        ['Telefone do contato', function(r){ return r.contato_telefone; }],
        ['Cargo', function(r){ return r.cargo; }],
        ['Perfil do contato', function(r){ return r.perfil_contato; }],
        ['Porte estimado', function(r){ return classifyPorte(r.faturamento_faixa, r.num_usuarios); }],
        ['Cidade', function(r){ return r.cidade; }],
        ['UF', function(r){ return r.uf; }],
        ['Segmento', function(r){ return r.segmento; }],
        ['ERP atual', function(r){ return r.erp; }],
        ['Produto de interesse', function(r){ return r.produto; }],
        ['Prazo de decisão', function(r){ return r.timeline; }],
        ['Avaliando outra solução', function(r){ return r.concorrencia; }],
        ['Faturamento (faixa)', function(r){ return r.faturamento_faixa; }],
        ['Nº de usuários', function(r){ return r.num_usuarios; }],
        ['Fase da coleção', function(r){ return r.sazonalidade; }],
        ['Sistemas complementares', function(r){ return r.stack_atual; }],
        ['Pontuação', function(r){ return r.total; }],
        ['Classificação', function(r){ return r.classificacao_label; }],
        ['Status', function(r){ return r.status; }],
        ['Próximo contato', function(r){ return fmtDay(r.proxima_contato); }],
        ['Tipo do próximo contato', function(r){ return r.proxima_tipo; }],
        ['Tentativas', function(r){ return r.tentativas; }],
        ['Motivo (perdida/descartada)', function(r){ return r.motivo_perda; }],
        ['Incompatibilidade financeira', function(r){ return sim(r.flag_financeiro); }],
        ['Sem aderência técnica', function(r){ return sim(r.flag_aderencia); }],
        ['Apresentação enviada', function(r){ return r.apresentacao_enviada_em ? fmtDateTime(r.apresentacao_enviada_em) : 'Não'; }],
        ['Proposta enviada', function(r){ return r.proposta_enviada_em ? fmtDateTime(r.proposta_enviada_em) : 'Não'; }],
        ['Etapa', function(r){ return r.etapa; }],
        ['Próximo passo', function(r){ return r.proximo_passo; }],
        ['Valor da oportunidade (R$)', function(r){ return r.valor_oportunidade != null ? Number(r.valor_oportunidade) : ''; }],
        ['Risco', function(r){ return r.risco_motivo; }],
        ['Pendência interna', function(r){ return r.pendencia_interna; }],
        ['Concorrente', function(r){ return r.concorrente; }],
        ['Observações comerciais', function(r){ return r.obs; }],
        ['Risco de sucessão/família', function(r){ return r.obs_sucessao; }],
        ['Dores (dor / impacto / prioridade)', function(r){ return Array.isArray(r.dores) ? r.dores.map(function(x){ return x.dor + ' / ' + (x.impacto || '-') + ' / ' + (x.prioridade || '-'); }).join(' | ') : ''; }],
        ['Tags', function(r){ return r.tags; }],
        ['Links', function(r){ return r.links; }],
        ['Respostas do roteiro', function(r){ return flattenRoteiro(r.roteiro_respostas); }]
      ];
      var nomesCrit = { perfil:'Perfil', complexidade:'Complexidade', dor:'Dor', momento:'Momento', decisor:'Decisor', investimento:'Investimento', maturidade:'Maturidade', porte:'Porte' };
      crits.forEach(function(c){
        colunas.push(['Nota: ' + nomesCrit[c], function(r){ return r['crit_' + c]; }]);
      });
      var lines = [colunas.map(function(c){ return csvCell(c[0]); }).join(';')];
      (res.data || []).forEach(function(r){
        lines.push(colunas.map(function(c){ return csvCell(c[1](r)); }).join(';'));
      });
      var blob = new Blob(['﻿' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'leads-' + new Date().toISOString().slice(0,10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
    }catch(e){
      console.error(e);
      window.alert('Não foi possível exportar agora.');
    }finally{
      btn.disabled = false; btn.textContent = original;
    }
  }
  $('hfExportBtn').addEventListener('click', exportCsv);
  async function fetchAll(tabela){
    var out = [], de = 0, passo = 1000;
    for (;;) {
      var r = await sb.from(tabela).select('*').range(de, de + passo - 1);
      if (r.error) return { error: r.error, data: out };
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < passo) break;
      de += passo;
    }
    return { error: null, data: out };
  }
  async function backupCompleto(){
    var btn = $('hfBackupBtn'), original = btn.textContent;
    btn.disabled = true; btn.textContent = 'Gerando...';
    try {
      var tabelas = ['leads','lead_contatos','lead_audit','lead_etapa_hist','metas','config_comercial'];
      var dump = { exportado_em: new Date().toISOString(), por: currentUserEmail || null };
      for (var i = 0; i < tabelas.length; i++) {
        var r = await fetchAll(tabelas[i]);
        dump[tabelas[i]] = r.error ? { indisponivel: String(r.error.message || r.error) } : r.data;
      }
      if (dump.leads && dump.leads.indisponivel) throw new Error(dump.leads.indisponivel);
      var blob = new Blob([JSON.stringify(dump, null, 2)], { type:'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'backup-leads-' + new Date().toISOString().slice(0,10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
    } catch(e) {
      console.error(e); window.alert('Não foi possível gerar o backup agora.');
    } finally { btn.disabled = false; btn.textContent = original; }
  }
  $('hfBackupBtn').addEventListener('click', backupCompleto);


  function subscribeHistory(){
    loadHistory(true);
    loadAgenda();
    if (histChannel) { sb.removeChannel(histChannel); histChannel = null; }
    histChannel = sb.channel('leads-changes')
      .on('postgres_changes', { event:'*', schema:'public', table:'leads' }, onLeadsChanged)
      .subscribe();
  }

