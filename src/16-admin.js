  // ---------- Painel de administração da plataforma (empresas, planos, contrato, acessos) ----------
  var isPlataformaAdmin = false, admEmpresaId = null, admLista = [];
  async function detectaAdminPlataforma(){
    try { var r = await sb.rpc('is_plataforma_admin'); isPlataformaAdmin = r && r.data === true; } catch (e) { isPlataformaAdmin = false; }
    $('admBtn').classList.toggle('hidden', !isPlataformaAdmin); atualizaCfgSec();
  }
  $('admBtn').addEventListener('click', function(){ location.hash = '#/' + ROTAS.adm; });
  function showAdmView(){ showView('adm'); loadAdm(); }
  var PLANO_NOME = { person:'Person', enterprise:'Enterprise', custom:'Custom' };
  var PLANO_LIMITE = { person:1, enterprise:5 };
  function ajustaLimitePlano(){
    var pl = $('adm-plano').value, fixo = PLANO_LIMITE[pl];
    $('adm-max').disabled = fixo != null; if (fixo != null) $('adm-max').value = fixo;
  }
  $('adm-plano').addEventListener('change', function(){ if (PLANO_LIMITE[$('adm-plano').value] == null) $('adm-max').value = ''; ajustaLimitePlano(); });
  function brl(v){ return v == null ? '—' : Number(v).toLocaleString('pt-BR', { style:'currency', currency:'BRL' }); }
  function dataBr(d){ return d ? d.split('-').reverse().join('/') : '—'; }
  var admVerts = [];
  async function loadVerticais(){
    var r = await sb.from('verticais').select('codigo,nome,descricao,segmentos,ativo,ordem').order('ordem');
    admVerts = (r.data || []).slice().sort(function(a, b){ return a.nome.localeCompare(b.nome, 'pt-BR'); });
    var tb = $('admVertTabela').querySelector('tbody'); tb.innerHTML = '';
    admVerts.forEach(function(v){
      var tr = document.createElement('tr'); tr.style.cursor = 'pointer';
      [v.nome, v.codigo, (v.segmentos || []).length + ' segmentos', v.ativo ? 'Sim' : 'Não'].forEach(function(c){ var td = document.createElement('td'); td.textContent = c; tr.appendChild(td); });
      tr.addEventListener('click', function(){ abreVert(v); });
      tb.appendChild(tr);
    });
    if (!admVerts.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 4; c0.textContent = 'Nenhum tipo de negócio cadastrado ainda.'; t0.appendChild(c0); tb.appendChild(t0); }
    var sel = $('adm-vertical'), cur = sel.value;
    sel.innerHTML = admVerts.filter(function(v){ return v.ativo; }).map(function(v){ return '<option value="' + escapeHtml(v.codigo) + '">' + escapeHtml(v.nome) + '</option>'; }).join('') || '<option value="textil">Indústria têxtil</option>';
    if (cur) sel.value = cur;
  }
  var admVertCodigo = null;
  function abreVert(v){
    admVertCodigo = v ? v.codigo : null; $('admVertForm').classList.remove('hidden');
    $('admv-nome').value = v ? v.nome : ''; $('admv-codigo').value = v ? v.codigo : ''; $('admv-codigo').disabled = !!v;
    $('admv-desc').value = v ? v.descricao : ''; $('admv-segs').value = v ? (v.segmentos || []).join('\n') : 'Outro'; $('admv-ativo').checked = v ? v.ativo : true;
    $('admvMsg').textContent = '';
  }
  $('admVertNovoBtn').addEventListener('click', function(){ abreVert(null); });
  $('admvFechaBtn').addEventListener('click', function(){ $('admVertForm').classList.add('hidden'); });
  $('admvSalvarBtn').addEventListener('click', async function(){
    var nome = $('admv-nome').value.trim(), codigo = $('admv-codigo').value.trim().toLowerCase();
    var segs = $('admv-segs').value.split('\n').map(function(x){ return x.trim(); }).filter(Boolean);
    if (!nome) { $('admvMsg').textContent = 'Informe o nome.'; return; }
    if (!admVertCodigo && !/^[a-z0-9-]{2,40}$/.test(codigo)) { $('admvMsg').textContent = 'Código: 2 a 40 caracteres, só letras minúsculas, números e hífen.'; return; }
    if (!segs.length) { $('admvMsg').textContent = 'Informe ao menos um segmento.'; return; }
    var d = { nome: nome, descricao: $('admv-desc').value.trim(), segmentos: segs, ativo: $('admv-ativo').checked };
    var r;
    if (admVertCodigo) r = await sb.from('verticais').update(d).eq('codigo', admVertCodigo);
    else { d.codigo = codigo; d.ordem = 200; r = await sb.from('verticais').insert(d); }
    if (r.error) { $('admvMsg').textContent = /duplicate|unique/i.test(r.error.message) ? 'Já existe um tipo com esse código.' : 'Não foi possível salvar: ' + r.error.message; return; }
    $('admvMsg').textContent = 'Tipo de negócio salvo.'; admVertCodigo = d.codigo || admVertCodigo; $('admv-codigo').disabled = true;
    loadVerticais();
  });
  async function loadAdm(){
    await loadVerticais();
    var r = await sb.rpc('admin_listar_empresas');
    var tb = $('admTabela').querySelector('tbody'); tb.innerHTML = '';
    if (r.error) { $('admMsg').textContent = 'Sem acesso ao painel (rode migration_admin.sql).'; return; }
    $('admMsg').textContent = '';
    admLista = r.data || [];
    admLista.forEach(function(e){
      var tr = document.createElement('tr'); tr.style.cursor = 'pointer';
      var cells = [e.nome, e.codigo, PLANO_NOME[e.plano] || e.plano, e.status, e.membros, e.online + ' / ' + (e.limite == null ? '∞' : e.limite), e.leads, dataBr(e.contrato_fim), brl(e.valor_mensal)];
      cells.forEach(function(c, i){ var td = document.createElement('td'); if (i === 3) { var sp = document.createElement('span'); sp.className = 'hist-pill ' + (c === 'ativa' ? 'A' : (c === 'suspensa' ? 'B' : 'C')); sp.textContent = c; td.appendChild(sp); } else td.textContent = c; tr.appendChild(td); });
      tr.addEventListener('click', function(){ abreEmpresa(e); });
      tb.appendChild(tr);
    });
  }
  function abreEmpresa(e){
    admEmpresaId = e ? e.id : null;
    $('admForm').classList.remove('hidden');
    ['admDadosBox','admMembrosCorpo'].forEach(function(id){ $(id).classList.remove('hidden'); });
    $('admDadosToggle').textContent = 'Minimizar'; $('admMembrosToggle').textContent = 'Minimizar';
    $('admFormTitulo').textContent = e ? 'Editar empresa' : 'Nova empresa';
    $('adm-nome').value = e ? e.nome : ''; $('adm-codigo').value = e ? e.codigo : ''; $('adm-codigo').disabled = !!e;
    $('adm-status').value = e ? e.status : 'ativa'; $('adm-vertical').value = e ? (e.vertical || 'textil') : 'textil'; $('adm-plano').value = e ? e.plano : 'person';
    $('adm-max').value = e && e.max_usuarios ? e.max_usuarios : ''; ajustaLimitePlano(); $('adm-valor').value = e && e.valor_mensal != null ? e.valor_mensal : '';
    $('adm-ini').value = e && e.contrato_inicio || ''; $('adm-fim').value = e && e.contrato_fim || ''; $('adm-obs').value = e && e.obs || '';
    $('admFormMsg').textContent = ''; $('admMembroMsg').textContent = '';
    $('admMembrosBox').classList.toggle('hidden', !e);
    if (e) loadMembros();
    $('admForm').scrollIntoView({ behavior:'smooth', block:'start' });
  }
  $('admNovaBtn').addEventListener('click', function(){ abreEmpresa(null); });
  $('admCancelaBtn').addEventListener('click', function(){ $('admForm').classList.add('hidden'); });
  $('admSalvarBtn').addEventListener('click', async function(){
    var nome = $('adm-nome').value.trim(), codigo = $('adm-codigo').value.trim().toLowerCase();
    if (!nome) { $('admFormMsg').textContent = 'Informe o nome da empresa.'; return; }
    if (!admEmpresaId && !/^[a-z0-9-]{2,40}$/.test(codigo)) { $('admFormMsg').textContent = 'Código: 2 a 40 caracteres, só letras minúsculas, números e hífen.'; return; }
    var d = { nome: nome, vertical: $('adm-vertical').value, status: $('adm-status').value, plano: $('adm-plano').value,
      max_usuarios: $('adm-plano').value === 'custom' && $('adm-max').value ? parseInt($('adm-max').value, 10) : null, valor_mensal: $('adm-valor').value ? Number($('adm-valor').value) : null,
      contrato_inicio: $('adm-ini').value || null, contrato_fim: $('adm-fim').value || null, obs: $('adm-obs').value.trim() || null };
    var r;
    if (admEmpresaId) r = await sb.from('empresas').update(d).eq('id', admEmpresaId);
    else { d.codigo = codigo; r = await sb.from('empresas').insert(d).select('id').single(); }
    if (r.error) { $('admFormMsg').textContent = /duplicate|unique/i.test(r.error.message) ? 'Já existe uma empresa com esse código.' : 'Não foi possível salvar: ' + r.error.message; return; }
    $('admFormMsg').textContent = 'Empresa salva.';
    if (!admEmpresaId && r.data) { admEmpresaId = r.data.id; $('adm-codigo').disabled = true; $('admMembrosBox').classList.remove('hidden'); loadMembros(); }
    loadAdm();
  });
  async function loadMembros(){
    var r = await sb.rpc('membros_empresa', { p_empresa: admEmpresaId });
    var tb = $('admMembros').querySelector('tbody'); tb.innerHTML = '';
    (r.data || []).forEach(function(m){
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = m.email; tr.appendChild(td1);
      var td2 = document.createElement('td'), sel = document.createElement('select');
      sel.innerHTML = '<option value="vendedor">Vendedor</option><option value="gestor">Gestor</option>'; sel.value = m.papel; td2.appendChild(sel); tr.appendChild(td2);
      var td3 = document.createElement('td'), ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = m.ativo; td3.appendChild(ck); tr.appendChild(td3);
      var salvar = async function(){
        var x = await sb.rpc('set_membro', { p_empresa: admEmpresaId, p_user: m.user_id, p_papel: sel.value, p_ativo: ck.checked });
        $('admMembroMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível alterar: ' + x.error.message) : 'Acesso atualizado.';
        if (x.error) loadMembros(); else loadAdm();
      };
      sel.addEventListener('change', salvar); ck.addEventListener('change', salvar);
      var td4 = document.createElement('td'), rm = document.createElement('button'); rm.type = 'button'; rm.className = 'copy-btn eq-rm'; rm.textContent = 'Remover';
      rm.addEventListener('click', async function(){
        if (!window.confirm('Remover o acesso de ' + m.email + ' a esta empresa?')) return;
        var x = await sb.rpc('remover_membro', { p_empresa: admEmpresaId, p_user: m.user_id });
        $('admMembroMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível remover: ' + x.error.message) : 'Acesso removido.';
        loadMembros(); loadAdm();
      });
      td4.appendChild(rm); tr.appendChild(td4);
      tb.appendChild(tr);
    });
  }
  $('admAddMembroBtn').addEventListener('click', async function(){
    var email = $('adm-m-email').value.trim(), papel = $('adm-m-papel').value, senha = $('adm-m-senha').value;
    var msg = $('admMembroMsg'); msg.textContent = '';
    if (!email) { msg.textContent = 'Informe o e-mail.'; return; }
    var r = await sb.rpc('vincular_usuario', { p_empresa: admEmpresaId, p_email: email, p_papel: papel });
    if (r.error && /usuario_inexistente/.test(r.error.message)) {
      if (senha.length < 8) { msg.textContent = 'Esse e-mail ainda não tem conta. Informe uma senha inicial (mín. 8 caracteres) para criar.'; return; }
      var f = await sb.functions.invoke('admin-usuarios', { body: { empresa_id: admEmpresaId, email: email, senha: senha, papel: papel } });
      if (f.error) { msg.textContent = 'Não foi possível criar o usuário (a função admin-usuarios está publicada?).'; return; }
    } else if (r.error) {
      msg.textContent = 'Não foi possível adicionar: ' + r.error.message; return;
    }
    $('adm-m-email').value = ''; $('adm-m-senha').value = ''; msg.textContent = 'Acesso adicionado.';
    loadMembros(); loadAdm();
  });
  function admAba(v){
    $('admPaneEmp').classList.toggle('hidden', v); $('admPaneVert').classList.toggle('hidden', !v);
    [['admTabEmp', !v], ['admTabVert', v]].forEach(function(t){ $(t[0]).classList.toggle('active', t[1]); $(t[0]).setAttribute('aria-selected', String(t[1])); });
  }
  $('admTabEmp').addEventListener('click', function(){ admAba(false); });
  $('admTabVert').addEventListener('click', function(){ admAba(true); });
  function ligaToggle(btnId, corpoId){
    $(btnId).addEventListener('click', function(){
      var oculto = $(corpoId).classList.toggle('hidden');
      this.textContent = oculto ? 'Expandir' : 'Minimizar'; this.setAttribute('aria-expanded', String(!oculto));
    });
  }
  ligaToggle('admDadosToggle', 'admDadosBox'); ligaToggle('admMembrosToggle', 'admMembrosCorpo');
