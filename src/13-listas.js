  // ---------- ERP atual / Concorrente: lista compartilhada + "Outro" ----------
  var LISTAS = {
    erp: { campo: 'f-erp', base: ['TOTVS', 'TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'], itens: [] },
    concorrente: { campo: 'f-concorrente', base: ['TOTVS', 'TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'], itens: [] }
  };
  function normOpc(t){ return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function achaOpc(tipo, v){ var n = normOpc(v); return LISTAS[tipo].itens.filter(function(x){ return normOpc(x) === n; })[0] || ''; }
  function addOpc(tipo, v){
    var L = LISTAS[tipo]; if (achaOpc(tipo, v)) return;
    L.itens.push(v); L.itens.sort(function(a, b){ return a.localeCompare(b, 'pt-BR'); });
  }
  function montaSel(tipo){
    var L = LISTAS[tipo], sel = $(L.campo + '-sel'); if (!sel) return;
    var atual = sel.value;
    sel.innerHTML = '<option value="">—</option>' + L.itens.slice().sort(function(a, b){ return a.localeCompare(b, 'pt-BR'); }).map(function(x){ return '<option>' + escapeHtml(x) + '</option>'; }).join('') + '<option value="__outro">Outro…</option>';
    sel.value = atual;
  }
  function syncLista(tipo){
    var L = LISTAS[tipo], inp = $(L.campo), sel = $(L.campo + '-sel'); if (!sel) return;
    var v = (inp.value || '').trim(), m = v ? achaOpc(tipo, v) : '';
    if (m) { sel.value = m; inp.classList.add('hidden'); }
    else if (v) { montaSel(tipo); sel.value = '__outro'; inp.classList.remove('hidden'); }
    else { sel.value = ''; inp.classList.add('hidden'); }
  }
  function syncListas(){ syncLista('erp'); syncLista('concorrente'); }
  function dispara(el){ el.dispatchEvent(new Event('input', { bubbles: true })); }
  async function confirmaOutro(tipo){
    var L = LISTAS[tipo], inp = $(L.campo), v = (inp.value || '').replace(/\s+/g, ' ').trim();
    if (!v) { syncLista(tipo); return; }
    var ja = achaOpc(tipo, v);
    if (ja) { inp.value = ja; dispara(inp); montaSel(tipo); syncLista(tipo); return; }
    inp.value = v; addOpc(tipo, v); montaSel(tipo); syncLista(tipo); dispara(inp);
    try { await sb.from('lista_opcoes').insert({ tipo: tipo, valor: v }); } catch (e) {}
  }
  async function carregaListas(){
    Object.keys(LISTAS).forEach(function(t){ LISTAS[t].itens = LISTAS[t].base.slice(); });
    try {
      var r = await sb.from('lista_opcoes').select('tipo,valor');
      (r.data || []).forEach(function(o){ if (LISTAS[o.tipo]) addOpc(o.tipo, o.valor); });
    } catch (e) {}
    Object.keys(LISTAS).forEach(montaSel);
    syncListas();
  }
  Object.keys(LISTAS).forEach(function(tipo){
    var L = LISTAS[tipo], inp = $(L.campo); L.itens = L.base.slice();
    var sel = document.createElement('select'); sel.id = L.campo + '-sel';
    inp.parentNode.insertBefore(sel, inp); inp.classList.add('hidden'); inp.placeholder = 'Digite o nome';
    montaSel(tipo);
    sel.addEventListener('change', function(){
      if (sel.value === '__outro') { inp.value = ''; inp.classList.remove('hidden'); inp.focus(); return; }
      inp.value = sel.value; inp.classList.add('hidden'); dispara(inp);
    });
    inp.addEventListener('change', function(){ confirmaOutro(tipo); });
    inp.addEventListener('keydown', function(e){ if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  });
