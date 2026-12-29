  // ---------- Equipe: o gestor gere os acessos da própria empresa ----------
  function mostraBtnEquipe(){ $('eqBtn').classList.toggle('hidden', !(isGestor && EMP)); atualizaCfgSec(); }
  $('eqBtn').addEventListener('click', function(){ location.hash = '#/' + ROTAS.eq; });
  function showEquipeView(){ showView('eq'); loadEquipe(); carregaSegsEq(); loadPlanoAcessos(); montaCriterios(); loadApiKeys(); if (typeof loadIaConfig === 'function') loadIaConfig(); var ult = 'equipe'; try { ult = sessionStorage.getItem('eqAba') || 'equipe'; } catch (e) {} eqAba(ult); }
  async function loadEquipe(){
    var r = await sb.rpc('membros_empresa', { p_empresa: EMP.id });
    var tb = $('eqTabela').querySelector('tbody'); tb.innerHTML = '';
    if (r.error) { $('eqMsg').textContent = 'Não foi possível carregar a equipe.'; return; }
    (r.data || []).forEach(function(m){
      var tr = document.createElement('tr'); tr.dataset.uid = m.user_id;
      var td1 = document.createElement('td'); td1.textContent = m.email; tr.appendChild(td1);
      var td2 = document.createElement('td'), sel = document.createElement('select');
      sel.innerHTML = '<option value="vendedor">Vendedor</option><option value="gestor">Gestor</option>'; sel.value = m.papel; td2.appendChild(sel); tr.appendChild(td2);
      var td3 = document.createElement('td'), ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = m.ativo; td3.appendChild(ck); tr.appendChild(td3);
      var salvar = async function(){
        var x = await sb.rpc('set_membro', { p_empresa: EMP.id, p_user: m.user_id, p_papel: sel.value, p_ativo: ck.checked });
        $('eqMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível alterar: ' + x.error.message) : 'Acesso atualizado.';
        if (x.error) loadEquipe(); else logAtividade('equipe', 'alterou o acesso de ' + m.email + ' (' + sel.value + ', ' + (ck.checked ? 'ativo' : 'inativo') + ')');
      };
      sel.addEventListener('change', salvar); ck.addEventListener('change', salvar);
      var td4 = document.createElement('td'), rm = document.createElement('button'); rm.type = 'button'; rm.className = 'copy-btn eq-rm'; rm.textContent = 'Remover';
      rm.addEventListener('click', async function(){
        if (!window.confirm('Remover o acesso de ' + m.email + ' a esta empresa?')) return;
        var x = await sb.rpc('remover_membro', { p_empresa: EMP.id, p_user: m.user_id });
        $('eqMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível remover: ' + x.error.message) : 'Acesso removido.';
        if (!x.error) logAtividade('equipe', 'removeu o acesso de ' + m.email);
        loadEquipe();
      });
      td4.appendChild(rm); tr.appendChild(td4);
      tb.appendChild(tr);
    });
    marcaOnlineEq();
  }
  $('eqAddBtn').addEventListener('click', async function(){
    var email = $('eq-email').value.trim(), papel = $('eq-papel').value, senha = $('eq-senha').value, msg = $('eqMsg');
    msg.textContent = '';
    if (!email) { msg.textContent = 'Informe o e-mail.'; return; }
    var r = await sb.rpc('vincular_usuario', { p_empresa: EMP.id, p_email: email, p_papel: papel });
    if (r.error && /usuario_inexistente/.test(r.error.message)) {
      if (senha.length < 8) { msg.textContent = 'Esse e-mail ainda não tem conta. Informe uma senha inicial (mín. 8 caracteres) para criar.'; return; }
      var f = await sb.functions.invoke('admin-usuarios', { body: { empresa_id: EMP.id, email: email, senha: senha, papel: papel } });
      if (f.error) { msg.textContent = 'Não foi possível criar o usuário agora.'; return; }
    } else if (r.error) { msg.textContent = 'Não foi possível adicionar: ' + r.error.message; return; }
    $('eq-email').value = ''; $('eq-senha').value = ''; msg.textContent = 'Acesso adicionado.'; logAtividade('equipe', 'adicionou o acesso de ' + email + ' (' + papel + ')');
    loadEquipe();
  });

  // Segmentos próprios da empresa
  function carregaSegsEq(){ $('eq-segs').value = (SEG_EMP && SEG_EMP.length ? SEG_EMP : []).join('\n'); }
  $('eqSegBtn').addEventListener('click', async function(){
    var msg = $('eqSegMsg'), arr = [], vistos = {};
    $('eq-segs').value.split('\n').forEach(function(x){ x = x.trim(); var k = x.toLowerCase(); if (x && !vistos[k]) { vistos[k] = 1; arr.push(x); } });
    msg.textContent = 'Salvando…';
    var r = await sb.from('empresas').update({ segmentos: arr.length ? arr : null }).eq('id', EMP.id);
    if (r.error) { msg.textContent = 'Não foi possível salvar: ' + r.error.message; return; }
    var segAntes = SEG_EMP && SEG_EMP.length ? SEG_EMP.slice() : [], difS = [];
    var add = arr.filter(function(x){ return segAntes.indexOf(x) < 0; }), rem = segAntes.filter(function(x){ return arr.indexOf(x) < 0; });
    if (add.length) difS.push('Adicionados: ' + add.join(', '));
    if (rem.length) difS.push('Removidos: ' + rem.join(', '));
    SEG_EMP = arr.length ? arr : null; aplicaPacote(EMP.vertical);
    msg.textContent = arr.length ? 'Segmentos salvos.' : 'Usando o padrão do tipo de negócio.'; logAtividade('segmentos', arr.length ? 'alterou os segmentos (' + arr.length + ' no total)' : 'voltou ao padrão do tipo de negócio', difS);
  });

  // Plano e acessos simultâneos
  var PLANO_NOMES = { person: 'Person (1 acesso)', enterprise: 'Enterprise (até 5)', custom: 'Custom' };
  var eqOnlineIds = {}, eqTimer = null;
  async function loadPlanoAcessos(){
    var r = await sb.rpc('plano_acessos', { p_empresa: EMP.id });
    var box = $('eqPlano'); box.innerHTML = '';
    if (r.error || !r.data) { $('eqOnline').textContent = 'Plano indisponível no momento. Tente atualizar ou fale com o suporte.'; return; }
    var d = r.data, on = d.online || [], lim = d.limite;
    eqOnlineIds = {}; on.forEach(function(x){ eqOnlineIds[x.user_id] = 1; });
    box.appendChild(kpi(PLANO_NOMES[d.plano] || d.plano, 'plano'));
    box.appendChild(kpi(on.length + (lim == null ? '' : ' / ' + lim), 'acessos em uso agora', null, false, lim == null ? 'Sem limite de acessos simultâneos' : 'Vagas livres: ' + Math.max(0, lim - on.length)));
    box.appendChild(kpi(d.cadastrados, 'e-mails cadastrados (ativos)'));
    $('eqOnline').textContent = on.length ? 'Online agora: ' + on.map(function(x){ return x.email; }).join(', ') : 'Ninguém online agora.';
    if (lim != null && on.length >= lim) $('eqOnline').textContent += ' · Limite atingido: novos acessos serão bloqueados até alguém sair.';
    marcaOnlineEq();
    if (!eqTimer) eqTimer = setInterval(function(){ if (currentView === 'eq') loadPlanoAcessos(); }, 30000);
  }
  function marcaOnlineEq(){
    document.querySelectorAll('#eqTabela tbody tr').forEach(function(tr){ var uid = tr.dataset.uid; var td = tr.firstChild; if (!td || !uid) return; td.classList.toggle('eq-on', !!eqOnlineIds[uid]); });
  }
  $('eqPlanoBtn').addEventListener('click', loadPlanoAcessos);

  // Critérios da empresa (perfil ideal e verificações de Qualidade)
  function montaCriterios(){
    var cfg = icpCfg(), sel = $('eq-icp-fat');
    sel.innerHTML = faixasFat().map(function(f, i){ return '<option value="' + i + '">' + (i === 0 ? 'Qualquer faixa' : 'A partir de ' + escapeHtml(f)) + '</option>'; }).join('');
    sel.value = String(cfg.fatMin); $('eq-icp-us').value = cfg.usuarios; $('eq-icp-ufs').value = cfg.ufs.join(', '); $('eq-icp-gat').checked = !!cfg.gatilho;
    var off = (CRIT_CFG && CRIT_CFG.qld_off) || [];
    var SEVN = { 1: 'Críticas — travam o processo', 2: 'Importantes — validar com o lead', 3: 'Recomendadas — melhoram a análise' };
    $('eqQldRegras').innerHTML = [1, 2, 3].map(function(sv){
      var itens = QLD_REGRAS.filter(function(g){ return g.sev === sv; });
      if (!itens.length) return '';
      return '<div class="qld-grupo"><h4 class="qld-grupo-t s' + sv + '">' + SEVN[sv] + '</h4>' + itens.map(function(g){
        return '<label class="chk"><input type="checkbox" data-id="' + g.id + '"' + (off.indexOf(g.id) < 0 ? ' checked' : '') + '> ' + escapeHtml(g.nome) + '</label>';
      }).join('') + '</div>';
    }).join('');
  }
  $('eqCritBtn').addEventListener('click', async function(){
    var msg = $('eqCritMsg'), off = [];
    $('eqQldRegras').querySelectorAll('input').forEach(function(c){ if (!c.checked) off.push(c.dataset.id); });
    var valor = { icp: { fatMin: Number($('eq-icp-fat').value) || 0, usuarios: Math.max(0, Number($('eq-icp-us').value) || 0), ufs: $('eq-icp-ufs').value.toUpperCase().split(/[^A-Z]+/).filter(function(u){ return u.length === 2; }), gatilho: $('eq-icp-gat').checked }, qld_off: off };
    msg.textContent = 'Salvando…';
    var r = await sb.from('config_comercial').upsert({ key: 'criterios', value: valor, updated_at: new Date().toISOString() });
    if (r.error) { msg.textContent = 'Não foi possível salvar: ' + r.error.message; return; }
    var difC = critDiff(icpCfg(), (CRIT_CFG && CRIT_CFG.qld_off) || [], valor);
    CRIT_CFG = valor; computeAndRender(); msg.textContent = 'Critérios salvos.'; logAtividade('criterios', difC.length ? 'alterou os critérios da empresa' : 'salvou os critérios (sem mudanças)', difC);
  });

  // ---- Integrações (API): só o gestor da empresa vê client_id/secret ----
  var eqApiTemAtiva = false;
  function fmtApiData(v){ return v ? new Date(v).toLocaleString('pt-BR') : '—'; }
  async function loadApiKeys(){
    var card = $('eqApiCard'); if (!card) return;
    $('eqTabApi').classList.toggle('hidden', !(isGestor && EMP));
    if (!isGestor || !EMP) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    var r = await sb.rpc('listar_api_keys', { p_empresa: EMP.id });
    var box = $('eqApiAtiva'); box.innerHTML = '';
    if (r.error) { $('eqApiMsg').textContent = /listar_api_keys/.test(r.error.message || '') ? 'Rode migration_api_keys_ui.sql no Supabase.' : 'Não foi possível carregar as credenciais.'; return; }
    var ativas = (r.data || []).filter(function(k){ return k.ativo; });
    eqApiTemAtiva = ativas.length > 0;
    $('eqApiBtn').textContent = eqApiTemAtiva ? 'Gerar novas credenciais' : 'Gerar credenciais';
    if (!eqApiTemAtiva) { box.textContent = 'Nenhuma credencial ativa.'; return; }
    ativas.forEach(function(k){
      var it = document.createElement('div');
      it.innerHTML = '<div class="hist-empresa">client_id: <code>' + escapeHtml(k.client_id) + '</code></div>' +
        '<div class="hist-meta">ativa · criada em ' + fmtApiData(k.created_at) + ' · último uso: ' + fmtApiData(k.last_used_at) + ' · limite ' + k.limite_min + '/min · o secret não é exibido novamente</div>';
      box.appendChild(it);
    });
  }
  $('eqApiBtn').addEventListener('click', async function(){
    if (!isGestor || !EMP) return;
    if (eqApiTemAtiva && !confirm('ATENÇÃO: esta ação é IRREVERSÍVEL.\n\nA credencial atual será revogada na hora e qualquer integração que a use deixará de funcionar até você atualizar o novo client_id e client_secret.\n\nDeseja mesmo revogar a credencial atual e gerar uma nova?')) return;
    $('eqApiBtn').disabled = true;
    var r = eqApiTemAtiva ? await sb.rpc('rotacionar_api_key', { p_empresa: EMP.id }) : await sb.rpc('criar_api_key', { p_empresa: EMP.id, p_nome: 'API' });
    $('eqApiBtn').disabled = false;
    if (r.error || !r.data || !r.data[0]) { $('eqApiMsg').textContent = /rotacionar_api_key/.test((r.error && r.error.message) || '') ? 'Rode migration_api_keys_rotacionar.sql no Supabase.' : 'Não foi possível gerar as credenciais.'; return; }
    logAtividade('api', eqApiTemAtiva ? 'gerou novas credenciais (a anterior foi revogada)' : 'gerou credenciais da API');
    $('eqApiId').value = r.data[0].client_id; $('eqApiSecret').value = r.data[0].client_secret;
    $('eqApiNova').classList.remove('hidden'); $('eqApiMsg').textContent = '';
    loadApiKeys();
  });
  $('eqApiCopiar').addEventListener('click', function(){
    var t = 'client_id: ' + $('eqApiId').value + '\nclient_secret: ' + $('eqApiSecret').value;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function(){ $('eqApiMsg').textContent = 'Copiado.'; }, function(){ $('eqApiSecret').select(); });
  });
  $('eqApiFechar').addEventListener('click', function(){ $('eqApiId').value = ''; $('eqApiSecret').value = ''; $('eqApiNova').classList.add('hidden'); });

  // ---- Abas da tela Equipe ----
  var eqAbaSel = 'equipe';
  function eqAba(nome){
    if (['equipe','crit','api'].indexOf(nome) < 0 || (nome === 'api' && !isGestor)) nome = 'equipe';
    document.querySelectorAll('[data-eqpane]').forEach(function(el){ el.classList.toggle('hidden', el.getAttribute('data-eqpane') !== nome); });
    document.querySelectorAll('[data-eqtab]').forEach(function(b){ var on = b.getAttribute('data-eqtab') === nome; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
    try { sessionStorage.setItem('eqAba', nome); } catch (e) {}
    eqAbaSel = nome;
    atualizaUltAtu();
  }
  function eqAbaAtual(){ return eqAbaSel; }
  document.querySelectorAll('[data-eqtab]').forEach(function(b){ b.addEventListener('click', function(){ eqAba(b.getAttribute('data-eqtab')); }); });

  // Diferença (antes → depois) dos critérios da empresa, em linhas legíveis.
  function critDiff(antes, offAntes, valor){
    var d = [], novo = valor.icp || {};
    var fx = function(i){ return faixasFat()[i] || String(i); };
    if (antes.fatMin !== novo.fatMin) d.push('Faturamento mínimo do perfil ideal: ' + fx(antes.fatMin) + ' → ' + fx(novo.fatMin));
    if (antes.usuarios !== novo.usuarios) d.push('Nº mínimo de usuários: ' + antes.usuarios + ' → ' + novo.usuarios);
    var uf = function(a){ return (a && a.length) ? a.join(', ') : 'qualquer'; };
    if (uf(antes.ufs) !== uf(novo.ufs)) d.push('UFs prioritárias: ' + uf(antes.ufs) + ' → ' + uf(novo.ufs));
    if (!!antes.gatilho !== !!novo.gatilho) d.push('Exigir gatilho de compra: ' + (antes.gatilho ? 'sim' : 'não') + ' → ' + (novo.gatilho ? 'sim' : 'não'));
    var off = valor.qld_off || [], nome = function(id){ var r = QLD_REGRAS.filter(function(x){ return x.id === id; })[0]; return r ? r.nome : id; };
    var desl = off.filter(function(x){ return offAntes.indexOf(x) < 0; }), liga = offAntes.filter(function(x){ return off.indexOf(x) < 0; });
    if (desl.length) d.push('Verificações desativadas: ' + desl.map(nome).join('; '));
    if (liga.length) d.push('Verificações reativadas: ' + liga.map(nome).join('; '));
    return d;
  }
