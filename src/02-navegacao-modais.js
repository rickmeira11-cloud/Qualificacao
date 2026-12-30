  // ---------- ABA: Histórico / Usuário / Trocar senha ----------
  function atualizaCfgSec(){ $('cfgSec').classList.toggle('hidden', $('eqBtn').classList.contains('hidden') && $('admBtn').classList.contains('hidden')); }
  function setNavActive(which){
    var ativo = (which === 'hoje' || which === 'com' || which === 'qld') ? 'dash' : (which === 'cad' ? (currentEditId ? 'hist' : '') : which);
    ['qual','acom','dash','hist','adm','eq'].forEach(function(k){
      var b = $(k + 'Btn'); b.classList.toggle('active', ativo === k);
      if (ativo === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('tabQld').classList.toggle('hidden', !isGestor); $('resumoCard').classList.toggle('hidden', !isGestor);
    if (typeof atualizaBottomNav === 'function') atualizaBottomNav(ativo, which);
    var emDash = which === 'hoje' || which === 'dash' || which === 'com' || which === 'qld';
    $('dashTabsWrap').classList.toggle('hidden', !emDash);
    [['hoje','tabHoje'],['dash','tabDash'],['com','tabCom'],['qld','tabQld']].forEach(function(t){
      var b = $(t[1]), on = which === t[0];
      b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    });
    if (emDash) { try { localStorage.setItem('dashTab', which); } catch (e) {} }
  }
  var mqMobile = window.matchMedia('(max-width: 900px)');
  function isNavVisible(){ return mqMobile.matches ? document.body.classList.contains('nav-open') : !document.body.classList.contains('nav-collapsed'); }
  try { if (localStorage.getItem('navCollapsed') === '1') document.body.classList.add('nav-collapsed'); } catch (e) {}
  $('menuToggle').addEventListener('click', function(){
    if (mqMobile.matches) document.body.classList.toggle('nav-open');
    else {
      document.body.classList.toggle('nav-collapsed');
      try { localStorage.setItem('navCollapsed', document.body.classList.contains('nav-collapsed') ? '1' : '0'); } catch (e) {}
    }
    this.setAttribute('aria-expanded', String(isNavVisible()));
  });
  $('sideBackdrop').addEventListener('click', function(){ document.body.classList.remove('nav-open'); $('menuToggle').setAttribute('aria-expanded', 'false'); });
  var ROTAS = { hoje:'hoje', cad:'cadastro', qual:'qualificacao', acom:'acompanhamento', hist:'historico', dash:'painel', com:'comercial', qld:'qualidade', adm:'admin', eq:'equipe' };
  var STEP_DE = { cad:1, qual:2, acom:3 };
  function isFichaView(){ return !!STEP_DE[currentView]; }
  var currentView = null;
  var TITULOS = { hoje:['Painel','Hoje'], dash:['Painel','Visão Geral'], cad:['Leads','Cadastro de Leads'], qual:['Leads','Qualificação'], acom:['Leads','Acompanhamento Comercial'], hist:['Leads','Lista de Leads'], com:['Painel','Comercial'], qld:['Painel','Qualidade dos dados'], adm:['Plataforma','Administração'], eq:['Empresa','Equipe'] };
  function showView(which){
    currentView = which;
    $('viewEyebrow').textContent = TITULOS[which][0];
    $('viewTitle').textContent = TITULOS[which][1];
    document.title = TITULOS[which][1] + ' · Qualificação de Leads';
    document.body.classList.remove('nav-open');
    $('menuToggle').setAttribute('aria-expanded', String(isNavVisible()));
    var alvoEl = STEP_DE[which] ? 'ficha' : (which === 'hist' ? 'history' : which);
    ['hoje','ficha','dash','com','qld','history','adm','eq'].forEach(function(k){ $(k + 'View').classList.toggle('hidden', k !== alvoEl); });
    if (STEP_DE[which]) mostraPasso(STEP_DE[which]);
    setNavActive(which);
    var h = '#/' + ROTAS[which];
    if (location.hash !== h) location.hash = h;
    atualizaUltAtu();
  }
  function showHistoryView(){ showView('hist'); loadHistory(true); }
  function showFichaView(){ showView('cad'); }
  function showHojeView(){ showView('hoje'); loadHoje(); }
  function showDashView(){
    showView('dash');
    $('dashVendCard').classList.toggle('hidden', !isGestor);
    $('dashVendWinCard').classList.toggle('hidden', !isGestor);
    loadDash();
  }
  function showComView(){ showView('com'); loadCom(); loadLeadsFrios(); loadKanban(); }
  function route(){
    var nome = (location.hash || '').replace(/^#\/?/, '');
    if (nome === 'nova-ficha') nome = 'cadastro';
    var alvo = Object.keys(ROTAS).filter(function(k){ return ROTAS[k] === nome; })[0] || 'hoje';
    if (alvo === 'qld' && !isGestor) alvo = 'hoje';
    if (alvo === currentView) return;
    ({ hoje:showHojeView, cad:function(){ showView('cad'); }, qual:function(){ showView('qual'); }, acom:function(){ showView('acom'); }, hist:showHistoryView, dash:showDashView, com:showComView, qld:showQldView, adm:function(){ if (isPlataformaAdmin) showAdmView(); else showHojeView(); }, eq:function(){ if (isGestor && EMP) showEquipeView(); else showHojeView(); } })[alvo]();
  }
  window.addEventListener('hashchange', function(){ if (!$('appScreen').classList.contains('hidden')) route(); });
  ['qual','acom'].forEach(function(k){ $(k + 'Btn').addEventListener('click', function(){ location.hash = '#/' + ROTAS[k]; }); });
  $('dashBtn').addEventListener('click', function(){
    var t = 'hoje'; try { t = localStorage.getItem('dashTab') || 'hoje'; } catch (e) {}
    if (!ROTAS[t] || ['hoje','dash','com','qld'].indexOf(t) < 0) t = 'hoje';
    location.hash = '#/' + ROTAS[t];
  });
  [['hoje','tabHoje'],['dash','tabDash'],['com','tabCom'],['qld','tabQld']].forEach(function(t, i, arr){
    var b = $(t[1]);
    b.addEventListener('click', function(){ location.hash = '#/' + ROTAS[t[0]]; });
    b.addEventListener('keydown', function(e){
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      var n = arr[(i + d + arr.length) % arr.length]; location.hash = '#/' + ROTAS[n[0]]; $(n[1]).focus();
    });
  });
  function novoLead(){ if (!confirmDiscard()) return; clearForm(); showView('cad'); $('cbInput').value = ''; setSaveStatus('Lead em branco pronto para preencher.'); $('f-empresa').focus(); }
  $('novoBtn').addEventListener('click', novoLead);
  $('histNovoBtn').addEventListener('click', novoLead);
  $('histBtn').addEventListener('click', function(){ location.hash = '#/' + ROTAS.hist; });

  function syncEtapaStatus(src){
    var st = $('f-status').value, et = $('f-etapa');
    var fechado = st === 'Ganha' || st === 'Perdida' || st === 'Descartada';
    if (fechado) et.value = '';
    et.disabled = fechado;
    if (src === 'etapa' && et.value && st === 'Rascunho') $('f-status').value = 'Em andamento';
  }
  $('f-status').addEventListener('change', function(){ syncEtapaStatus('status'); });
  $('f-etapa').addEventListener('change', function(){ syncEtapaStatus('etapa'); });

  $('fichaView').addEventListener('input', function(e){ if (e.target.id !== 'cbInput') isDirty = true; });
  $('fichaView').addEventListener('change', function(e){ if (e.target.id !== 'cbInput') isDirty = true; });

  function irTopo(){ window.scrollTo({ top:0, behavior:'smooth' }); var m = document.querySelector('main'); if (m) m.scrollTop = 0; }
  function irInicio(){
    if (currentView === 'hoje') { loadHoje(); irTopo(); } else { location.hash = '#/' + ROTAS.hoje; window.scrollTo({ top:0 }); }
  }
  function goHome(){
    if (isDirty) {
      showModal($('homeConfirmModal'));
      return;
    }
    clearForm();
    irInicio();
  }
  var ANEXO_MAX = 10 * 1024 * 1024;
  function fmtTam(b){ return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  async function loadAnexos(){
    var box = $('anexosBox'); if (!box) return;
    box.classList.toggle('hidden', !currentEditId);
    var el = $('anexoList'); el.innerHTML = ''; $('anexoMsg').textContent = '';
    if (!currentEditId) return;
    var id = currentEditId;
    var r = await sb.from('lead_arquivos').select('*').eq('lead_id', id).order('created_at', { ascending:false });
    if (id !== currentEditId) return;
    if (r.error) { $('anexoMsg').textContent = 'Upload disponível após rodar migration_anexos.sql.'; $('anexoFile').disabled = true; return; }
    $('anexoFile').disabled = false;
    (r.data || []).forEach(function(a){
      var row = document.createElement('div'); row.className = 'link-chip';
      var ab = document.createElement('a'); ab.href = '#'; ab.textContent = '📎 ' + a.nome + (a.tamanho ? ' (' + fmtTam(a.tamanho) + ')' : '');
      ab.addEventListener('click', async function(e){
        e.preventDefault();
        var s = await sb.storage.from('anexos').createSignedUrl(a.path, 60);
        if (s.error || !s.data) { $('anexoMsg').textContent = 'Não foi possível abrir o arquivo.'; return; }
        window.open(s.data.signedUrl, '_blank', 'noopener');
      });
      var del = document.createElement('button'); del.type = 'button'; del.className = 'copy-btn'; del.style.margin = '0 0 0 8px'; del.textContent = 'Excluir';
      del.addEventListener('click', async function(){
        if (!window.confirm('Excluir o arquivo "' + a.nome + '"?')) return;
        var d = await sb.from('lead_arquivos').delete().eq('id', a.id);
        if (d.error) { $('anexoMsg').textContent = 'Sem permissão para excluir (só quem enviou ou o gestor).'; return; }
        await sb.storage.from('anexos').remove([a.path]);
        loadAnexos();
      });
      row.appendChild(ab); row.appendChild(del); el.appendChild(row);
    });
  }
  $('anexoFile').addEventListener('change', async function(){
    var f = this.files && this.files[0]; this.value = '';
    if (!f || !currentEditId) return;
    if (f.size > ANEXO_MAX) { $('anexoMsg').textContent = 'Arquivo acima de 10 MB.'; return; }
    var id = currentEditId, safe = f.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
    var path = id + '/' + Date.now() + '_' + safe;
    $('anexoMsg').textContent = 'Enviando...';
    var up = await sb.storage.from('anexos').upload(path, f, { contentType: f.type || 'application/octet-stream' });
    if (up.error) { console.error(up.error); $('anexoMsg').textContent = 'Falha no envio.'; return; }
    var ins = await sb.from('lead_arquivos').insert({ lead_id: id, nome: f.name.slice(0, 200), path: path, tamanho: f.size });
    if (ins.error) { console.error(ins.error); await sb.storage.from('anexos').remove([path]); $('anexoMsg').textContent = 'Falha ao registrar o arquivo.'; return; }
    loadAnexos();
    atualizaTelaFicha();
  });
  function refreshAuditBtn(){
    $('auditBtn').classList.toggle('hidden', !currentEditId);
    $('lgpdBtn').classList.toggle('hidden', !currentEditId);
    $('rdSyncBtn').classList.toggle('hidden', !(currentEditId && isGestor));
    $('mergeBtn').classList.toggle('hidden', !currentEditId);
    loadAnexos();
  }

  var AUDIT_IGNORE = { updated_at:1, updated_by:1 };
  var AUDIT_LABELS = { empresa:'Empresa', contato:'Contato', contato_email:'E-mail', contato_telefone:'Telefone', canal:'Canal', cargo:'Cargo', cidade:'Cidade', uf:'UF', segmento:'Segmento', erp:'ERP atual',
    produto:'Produto', timeline:'Prazo', concorrencia:'Avaliando outra solução', faturamento_faixa:'Faturamento', num_usuarios:'Nº de usuários', sazonalidade:'Sazonalidade', stack_atual:'Sistemas complementares',
    obs:'Observações', obs_sucessao:'Risco de sucessão', status:'Status', consentimento:'Consentimento (LGPD)', consentimento_em:'Data do consentimento', consentimento_origem:'Origem do consentimento', proxima_contato:'Próximo contato', proxima_tipo:'Tipo do próximo contato', proxima_hora:'Horário', fluxo:'Inbound/Outbound', gatilho:'Gatilho de compra', tentativas:'Tentativas', motivo_perda:'Motivo da perda', etapa:'Etapa',
    proximo_passo:'Próximo passo', risco_motivo:'Risco', pendencia_interna:'Pendência interna', valor_oportunidade:'Valor da oportunidade', concorrente:'Concorrente', cnpj:'CNPJ', links:'Links', tags:'Tags',
    total:'Pontuação', classificacao:'Classificação', classificacao_label:'Classificação (texto)', deleted_at:'Exclusão', vendedor:'Vendedor', perfil_contato:'Perfil do contato',
    flag_financeiro:'Corte financeiro', flag_aderencia:'Corte de aderência', apresentacao_enviada_em:'Apresentação enviada', proposta_enviada_em:'Proposta enviada' };
  var AUDIT_ACAO = { INSERT:'Criou o lead', UPDATE:'Alterou', DELETE:'Excluiu' };
  function auditNome(k){ if (AUDIT_LABELS[k]) return AUDIT_LABELS[k]; if (k.indexOf('crit_') === 0) return 'Nota: ' + k.slice(5).replace(/_/g, ' '); return k; }
  function auditVal(v){
    var t = v == null || v === '' ? '—' : v === true ? 'Sim' : v === false ? 'Não' : String(v);
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) { var d = new Date(t); if (!isNaN(d)) t = /T/.test(t) ? d.toLocaleString('pt-BR') : t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4); }
    return t.length > 80 ? t.slice(0, 77) + '...' : t;
  }
  async function openAudit(){
    if (!currentEditId) return;
    showModal($('auditModal'));
    var list = $('auditList');
    list.textContent = 'Carregando...';
    var res = await sb.from('lead_audit').select('*').eq('lead_id', currentEditId)
      .order('changed_at', { ascending:false }).limit(100);
    if (res.error) { console.error(res.error); list.textContent = 'Não foi possível carregar as alterações.'; return; }
    if (!res.data.length) { list.textContent = 'Nenhuma alteração ainda. As mudanças aparecem aqui depois que o lead é salvo.'; return; }
    list.innerHTML = '';
    res.data.forEach(function(a){
      var box = document.createElement('div');
      box.className = 'aud-item';
      var head = document.createElement('div');
      head.className = 'aud-head';
      head.textContent = (AUDIT_ACAO[a.action] || a.action) + ' · ' + (a.changed_by_email || 'desconhecido').split('@')[0] + ' · ' + fmtDate(a.changed_at);
      box.appendChild(head);
      if (a.action === 'UPDATE' && a.old_data && a.new_data) {
        Object.keys(a.new_data).forEach(function(k){
          if (AUDIT_IGNORE[k] || JSON.stringify(a.old_data[k]) === JSON.stringify(a.new_data[k])) return;
          var line = document.createElement('div');
          line.className = 'hist-meta aud-linha';
          var nm = document.createElement('b'); nm.textContent = auditNome(k); line.appendChild(nm);
          line.appendChild(document.createTextNode(': ' + auditVal(a.old_data[k]) + ' → ' + auditVal(a.new_data[k])));
          box.appendChild(line);
        });
      }
      list.appendChild(box);
    });
  }
  $('auditBtn').addEventListener('click', openAudit);
  $('rdSyncBtn').addEventListener('click', async function(){
    if (!currentEditId) return;
    $('rdSyncBtn').disabled = true;
    $('rdSyncStatus').textContent = 'Enviando para o RD CRM...';
    try{
      var res = await sb.functions.invoke('rd-sync', { body: { leadId: currentEditId } });
      if (res.error || !res.data || !res.data.ok) {
        var msg = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); msg = (cj && (cj.error || cj.message)) || msg; } catch(_){} }
        $('rdSyncStatus').textContent = 'Não foi possível enviar: ' + msg; alert('RD CRM: não foi possível enviar.\n' + msg);
      } else {
        $('rdSyncStatus').textContent = 'Enviado ao RD CRM com sucesso.'; alert('Enviado ao RD CRM com sucesso.');
      }
    }catch(e){
      console.error(e);
      $('rdSyncStatus').textContent = 'Não foi possível enviar ao RD CRM agora.'; alert('RD CRM: não foi possível enviar agora.');
    }finally{
      $('rdSyncBtn').disabled = false;
    }
  });
  $('closeAuditBtn').addEventListener('click', function(){ hideModal($('auditModal')); });
  $('auditModal').addEventListener('click', function(e){ if (e.target === this) hideModal(this); });

  function confirmDiscard(){
    return !isDirty || window.confirm('Há alterações não salvas no lead atual. Descartar?');
  }
  var toTop = $('toTopBtn');
  window.addEventListener('scroll', function(){ toTop.classList.toggle('hidden', window.scrollY < 400); }, { passive:true });
  toTop.addEventListener('click', function(){
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top:0, behavior: reduz ? 'auto' : 'smooth' });
  });
  $('homeBtn').addEventListener('click', goHome);
  $('homeBtn').addEventListener('keydown', function(e){
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); }
  });
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    hideModal($('passModal'));
    hideModal($('reatribModal'));
    hideModal($('filtroModal'));
    hideModal($('homeConfirmModal'));
    hideModal($('auditModal'));
    hideModal($('contatoModal'));
    hideModal($('msgModal'));
    document.body.classList.remove('nav-open');
    $('userMenuDropdown').classList.add('hidden');
  });
  $('homeCancelBtn').addEventListener('click', function(){
    hideModal($('homeConfirmModal'));
  });
  $('homeDiscardBtn').addEventListener('click', function(){
    hideModal($('homeConfirmModal'));
    clearForm();
    irInicio();
  });
  $('homeSaveBtn').addEventListener('click', async function(){
    var ok = await saveLead();
    if (ok) {
      hideModal($('homeConfirmModal'));
      clearForm();
      irInicio();
    }
  });

  var modalReturnFocus = null;
  function focusables(el){ return el.querySelectorAll('button:not([disabled]), input:not([disabled]), select, textarea'); }
  function showModal(el){
    modalReturnFocus = document.activeElement;
    el.classList.remove('hidden');
    var f = focusables(el);
    if (f.length) f[0].focus();
  }
  function hideModal(el){
    if (el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    if (modalReturnFocus && modalReturnFocus.focus) { try { modalReturnFocus.focus(); } catch (e) {} }
    modalReturnFocus = null;
  }
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Tab') return;
    var aberto = document.querySelector('.modal-overlay:not(.hidden)');
    if (!aberto) return;
    var f = focusables(aberto);
    if (!f.length) return;
    var primeiro = f[0], ultimo = f[f.length - 1];
    if (!aberto.contains(document.activeElement)) { e.preventDefault(); primeiro.focus(); }
    else if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
  });

  $('userMenuBtn').addEventListener('click', function(e){
    e.stopPropagation();
    $('userMenuDropdown').classList.toggle('hidden');
  });
  document.addEventListener('click', function(){
    $('userMenuDropdown').classList.add('hidden');
  });

  function openPassModal(){
    $('userMenuDropdown').classList.add('hidden');
    $('oldPass').value = '';
    $('oldPassWrap').classList.toggle('hidden', recoveryMode);
    $('newPass1').value = '';
    $('newPass2').value = '';
    $('passError').textContent = '';
    showModal($('passModal'));
  }
  $('notifBtn').addEventListener('click', async function(){
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission === 'denied') window.alert('As notificações estão bloqueadas no navegador. Libere nas configurações do site.');
    atualizaBtnAvisos(); iniciarAvisos(); ativaPush();
    $('userMenuDropdown').classList.add('hidden');
  });
  $('changePassBtn').addEventListener('click', function(){ recoveryMode = false; openPassModal(); });
  function handleSignedOut(){
    if (manualLogout || $('appScreen').classList.contains('hidden')) return;
    hideModal($('passModal')); hideModal($('homeConfirmModal')); hideModal($('auditModal'));
    $('appScreen').classList.add('hidden');
    $('loginScreen').classList.remove('hidden');
    $('login-senha').value = '';
    var err = $('loginError');
    err.style.color = '';
    err.textContent = 'Sessão expirada. Entre novamente; o lead em edição foi mantido.';
    if (histChannel) { sb.removeChannel(histChannel); histChannel = null; }
  }
  sb.auth.onAuthStateChange(function(ev){
    if (ev === 'PASSWORD_RECOVERY') { recoveryMode = true; setTimeout(openPassModal, 300); }
    else if (ev === 'SIGNED_OUT') handleSignedOut();
  });
  $('forgotBtn').addEventListener('click', async function(){
    var v = $('login-nome').value.trim();
    var err = $('loginError');
    err.style.color = '';
    if (v.indexOf('@') === -1) { err.textContent = 'Informe seu e-mail completo no campo acima.'; return; }
    var r = await sb.auth.resetPasswordForEmail(v, { redirectTo: location.origin + location.pathname });
    if (r.error) { console.error(r.error); err.textContent = 'Não foi possível enviar o e-mail agora.'; return; }
    err.style.color = 'var(--good)';
    err.textContent = 'Se o e-mail existir, enviamos um link para redefinir a senha.';
  });
  $('closePassBtn').addEventListener('click', function(){
    hideModal($('passModal'));
  });
  $('passModal').addEventListener('click', function(e){
    if (e.target === this) hideModal(this);
  });
  $('savePassBtn').addEventListener('click', async function(){
    var atual = $('oldPass').value, p1 = $('newPass1').value, p2 = $('newPass2').value;
    if (!recoveryMode && !atual) { $('passError').textContent = 'Informe a senha atual.'; return; }
    if (p1.length < 8) { $('passError').textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
    if (p1 !== p2) { $('passError').textContent = 'As senhas não conferem.'; return; }
    var btn = $('savePassBtn');
    btn.disabled = true; var original = btn.textContent; btn.textContent = 'Salvando...';
    try {
      if (!recoveryMode) {
        var chk = await sb.auth.signInWithPassword({ email: currentLoginEmail, password: atual });
        if (chk.error) { $('passError').textContent = 'Senha atual incorreta.'; return; }
      }
      var res = await sb.auth.updateUser({ password: p1 });
      if (res.error) { console.error(res.error); $('passError').textContent = 'Não foi possível trocar a senha agora.'; return; }
      recoveryMode = false;
      hideModal($('passModal'));
    } finally {
      btn.disabled = false; btn.textContent = original;
    }
  });

  async function checkSession(){
    var { data } = await sb.auth.getSession();
    if (data && data.session) {
      var email = data.session.user.email || '';
      currentUserEmail = email.split('@')[0];
      currentLoginEmail = email;
      try { await showApp({ manter: true }); } finally { document.documentElement.classList.remove('boot'); }
    } else document.documentElement.classList.remove('boot');
  }
  setTimeout(function(){ document.documentElement.classList.remove('boot'); }, 8000);

