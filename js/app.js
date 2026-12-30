(function(){
  var SUPABASE_URL = 'https://aoyfuceyzjlvjnnhuloy.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_-ehBUT2bnrPmBK_2OUtC3Q_kS25lCkw';
  var EMAIL_DOMAIN = '@systextil.com.br';

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  var ids = ['f-empresa','f-contato','f-contato-email','f-contato-telefone','f-canal','f-cargo','f-cidade','f-uf','f-perfil-contato','f-segmento','f-erp','f-produto','f-timeline','f-concorrencia',
    'f-faturamento','f-num-usuarios','f-sazonalidade','f-stack','f-obs','f-obs-sucessao','f-status','f-proxima-contato','f-tentativas','f-motivo-perda','f-etapa','f-proximo-passo','f-risco-motivo','f-pendencia-interna','f-valor','f-concorrente','f-cnpj','f-links','f-tags','f-cep','f-endereco','f-proxima-tipo','f-proxima-hora','f-fluxo','f-gatilho','f-consent','f-consent-em','f-consent-origem'];
  var crits = ['perfil','complexidade','dor','momento','decisor','investimento','maturidade','porte'];
  var CUT_A = 33, CUT_B = 23;
  var PRECO = { implantacao:'R$200 mil', mensal:'R$6 mil', acessos:10 };
  var critWeights = { perfil:2, complexidade:2, dor:3, momento:2, decisor:3, investimento:3, maturidade:2, porte:3 };
  var maxScore = crits.reduce(function(s,c){ return s + 2*critWeights[c]; }, 0);
  var currentEditId = null;
  var currentRow = null;
  var currentUserEmail = '';
  var currentLoginEmail = '';
  var isDirty = false;
  var isGestor = false;
  var manualLogout = false;
  var recoveryMode = false;
  var PAGE_SIZE = 50;
  var roteiroRespostas = {};
  var ROTEIRO_LABELS = {
    setor_atuacao:'Setor/atuação', demanda_desafio:'Demanda/desafio específico', producao_tipo:'Produção (própria/terceirizada/mista)',
    custo_real:'Custo real vs. planejado', pcp_prazo:'PCP entrega prazo com segurança', impacto_decisao:'Impacto (custo/prazo/decisão)',
    motivo_agora:'Motivo para buscar solução agora', prazo_decisao_detalhe:'Prazo para decidir',
    decisor_participantes:'Participantes da decisão', concorrencia_detalhe:'Outra solução avaliada', reacao_investimento:'Reação ao investimento'
  };

  function $(id){ return document.getElementById(id); }

  function slugifyUser(nome){
    return nome.trim().toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g,'')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
  }

  function firstNameFromEmail(email){
    var local = (email || '').split('@')[0] || '';
    var first = local.split(/[._\-+]+/)[0] || '';
    if (!first) return '';
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  }

  // Apelido (nome exibido no app); o login continua sendo o e-mail. Fica em user_metadata do Supabase Auth.
  var apelido = '';
  // Apelidos (só exibição): nome interno do vendedor -> apelido. O dado gravado continua o mesmo.
  var VEND_APEL = {};
  function vn(v){ return (v && VEND_APEL[v]) || v; }
  function atualizaApelidos(){
    var meu = firstNameFromEmail(currentLoginEmail); if (apelido) VEND_APEL[meu] = apelido; else delete VEND_APEL[meu];
    if (isGestor) sb.rpc('listar_vendedores').then(function(r){ if (r.error) return; (r.data || []).forEach(function(x){ if (x.apelido && x.nome) VEND_APEL[x.nome] = x.apelido; }); });
  }
  function nomeApp(){ return apelido || firstNameFromEmail(currentLoginEmail); }
  function mostraNomeApp(){
    $('userMenuBtn').querySelector('span').textContent = (apelido || currentUserEmail || 'Usuário') + ' ▾';
    $('refNomeVendedor').textContent = nomeApp() || '[seu nome]';
    $('refNomeVendedorSdr').textContent = nomeApp() || '[seu nome]';
  }

  // ---------- LOGIN ----------
  $('loginForm').addEventListener('submit', async function(e){
    e.preventDefault();
    var nome = $('login-nome').value;
    var senha = $('login-senha').value;
    var isEmail = nome.indexOf('@') !== -1;
    var email = isEmail ? nome.trim() : (slugifyUser(nome) + EMAIL_DOMAIN);
    var btn = $('loginSubmit');
    btn.disabled = true; btn.textContent = 'Entrando...';
    $('loginError').textContent = ''; $('loginError').style.color = '';
    var { error } = await sb.auth.signInWithPassword({ email: email, password: senha });
    btn.disabled = false; btn.textContent = 'Entrar';
    if (error) {
      $('loginError').textContent = 'Nome ou senha incorretos.';
      return;
    }
    forcaEscolha = true;
    if (currentLoginEmail && currentLoginEmail !== email) clearForm();
    currentUserEmail = email.split('@')[0];
    currentLoginEmail = email;
    showApp();
  });

  $('logoutBtn').addEventListener('click', async function(){
    if (!confirmDiscard()) return;
    manualLogout = true;
    await fechaSessaoEmpresa();
    await sb.auth.signOut();
    location.reload();
  });

  async function showApp(opts){
    if (!(await resolveEmpresa())) return;
    $('loginScreen').classList.add('hidden'); carregaListas();
    $('appScreen').classList.remove('hidden');
    $('f-vendedor').value = firstNameFromEmail(currentLoginEmail);
    var sess = await sb.auth.getSession();
    var um = sess.data && sess.data.session && sess.data.session.user && sess.data.session.user.user_metadata;
    apelido = (um && um.apelido) || ''; mostraNomeApp();
    var meta = sess.data && sess.data.session && sess.data.session.user && sess.data.session.user.app_metadata;
    isGestor = EMP ? EMP.papel === 'gestor' : (!!meta && meta.role === 'gestor');
    renderEmpresa(); mostraBtnEquipe(); detectaAdminPlataforma().then(function(){ if (location.hash === '#/' + ROTAS.adm) { currentView = null; route(); } });
    $('hfDelWrap').classList.toggle('hidden', !isGestor); atualizaApelidos(); carregaCriterios();
    refreshAuditBtn();
    atualizaBtnAvisos(); iniciarAvisos(); atualizaOffline(); enviaFila(); ativaPush();
    computeAndRender();
    // Ao entrar: início (Dashboard). Ao atualizar a página (F5): mantém a tela atual.
    var alvoHash = (location.hash || '').replace(/^#\/?/, '');
    var manter = opts && opts.manter && Object.keys(ROTAS).some(function(k){ return ROTAS[k] === alvoHash; });
    if (!manter) { try { history.replaceState(null, '', '#/' + ROTAS.hoje); } catch (e) { location.hash = '#/' + ROTAS.hoje; } }
    route();
    subscribeHistory();
    if (typeof ofereceOnboarding === 'function') ofereceOnboarding();
  }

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

  // ---------- SCORE ----------
  function critValue(c){
    var raw = document.querySelector('.crit[data-crit="'+c+'"]').value;
    return raw === '' ? null : parseInt(raw, 10);
  }

  function computeScoreOnly(){
    var total = 0;
    crits.forEach(function(c){ total += (critValue(c) || 0) * critWeights[c]; });
    return total;
  }

  function countUnrated(){
    return crits.filter(function(c){ return critValue(c) === null; }).length;
  }

  function classify(total, financeiro, aderencia, naoAvaliados){
    if (financeiro || aderencia) {
      return { cls:'C', label:'Desqualificado',
        action: financeiro
          ? 'Regra de corte: incompatibilidade financeira grave. Agradeça, não avance, mantenha contato futuro.'
          : 'Regra de corte: ausência de aderência técnica. Agradeça, não avance, mantenha contato futuro.' };
    }
    if (naoAvaliados > 0) return { cls:'I', label:'Incompleta', action: naoAvaliados + ' critério(s) sem avaliação. Complete a pontuação para classificar o lead.' };
    if (total >= CUT_A) return { cls:'A', label:'Qualificado — prioridade', action:'Agendar discovery comercial com as pessoas envolvidas no processo.' };
    if (total >= CUT_B) return { cls:'B', label:'Em maturação', action:'Manter contato, enviar conteúdo e retomar quando o projeto estiver mais estruturado.' };
    return { cls:'C', label:'Desqualificado', action:'Não priorizar esforço comercial agora. Manter contato para o futuro.' };
  }

  function computeAndRender(){
    if (typeof syncCritBtns === 'function') syncCritBtns();
    var total = computeScoreOnly();
    var financeiro = $('flag-financeiro').checked;
    var aderencia = $('flag-aderencia').checked;
    var r = classify(total, financeiro, aderencia, countUnrated());
    $('scoreBig').textContent = total;
    $('pill').textContent = r.label;
    $('actionText').textContent = r.action;
    var box = $('resultBox');
    box.classList.remove('A','B','C','I');
    box.classList.add(r.cls);
    var chip = $('stepScore');
    if (chip) { chip.textContent = total + '/40 · ' + (r.cls === 'I' ? 'incompleta' : r.cls); chip.className = 'step-score ' + r.cls; }
    if (typeof renderIcp === 'function') renderIcp(r);
    if (typeof renderCompletude === 'function') renderCompletude(r);
    return r;
  }

  function collectFormData(){
    var data = {};
    data['f-vendedor'] = $('f-vendedor').value;
    ids.forEach(function(id){ data[id] = $(id).value; });
    crits.forEach(function(c){
      data['crit_'+c] = critValue(c);
    });
    data.flag_financeiro = $('flag-financeiro').checked;
    data.flag_aderencia = $('flag-aderencia').checked;
    data.total = computeScoreOnly();
    var r = classify(data.total, data.flag_financeiro, data.flag_aderencia, countUnrated());
    data.classificacao = r.cls;
    data.classificacao_label = r.label;
    return data;
  }

  function normTags(s){ var seen = {}, out = []; String(s || '').split(/[,;\n]/).forEach(function(t){ t = t.trim(); var k = t.toLowerCase(); if (t && !seen[k]) { seen[k] = 1; out.push(t.slice(0, 40)); } }); return out.join(', '); }
  function renderLinks(){
    var box = $('linksPreview'); if (!box) return; box.innerHTML = '';
    ($('f-links').value || '').split('\n').forEach(function(l){
      l = l.trim(); if (!l) return;
      var p = l.split('|'), url = (p.length > 1 ? p.slice(1).join('|') : p[0]).trim(), nome = (p.length > 1 ? p[0] : url).trim();
      if (!/^https?:\/\//i.test(url)) return;
      var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = '🔗 ' + nome; a.className = 'link-chip';
      box.appendChild(a);
    });
  }
  $('f-links').addEventListener('input', renderLinks);
  var fieldToColumn = {
    'f-empresa':'empresa', 'f-contato':'contato', 'f-contato-email':'contato_email', 'f-contato-telefone':'contato_telefone',
    'f-canal':'canal', 'f-cargo':'cargo', 'f-cidade':'cidade', 'f-uf':'uf', 'f-perfil-contato':'perfil_contato', 'f-segmento':'segmento',
    'f-erp':'erp', 'f-produto':'produto', 'f-timeline':'timeline', 'f-concorrencia':'concorrencia',
    'f-faturamento':'faturamento_faixa', 'f-num-usuarios':'num_usuarios', 'f-sazonalidade':'sazonalidade',
    'f-stack':'stack_atual', 'f-obs':'obs', 'f-obs-sucessao':'obs_sucessao', 'f-status':'status',
    'f-proxima-contato':'proxima_contato', 'f-tentativas':'tentativas', 'f-motivo-perda':'motivo_perda',
    'f-etapa':'etapa', 'f-proximo-passo':'proximo_passo', 'f-risco-motivo':'risco_motivo', 'f-pendencia-interna':'pendencia_interna', 'f-valor':'valor_oportunidade', 'f-concorrente':'concorrente', 'f-cnpj':'cnpj', 'f-links':'links', 'f-tags':'tags', 'f-cep':'cep', 'f-endereco':'endereco', 'f-proxima-tipo':'proxima_tipo', 'f-proxima-hora':'proxima_hora', 'f-fluxo':'fluxo', 'f-gatilho':'gatilho', 'f-consent':'consentimento', 'f-consent-em':'consentimento_em', 'f-consent-origem':'consentimento_origem'
  };

  // Porte estimado: por faturamento anual (faixa) e, na falta, pelo nº de usuários previstos.
  function classifyPorte(faturamentoFaixa, numUsuarios){
    if (faturamentoFaixa === 'Até R$5 milhões') return 'Pequeno';
    if (faturamentoFaixa === 'R$5-20 milhões' || faturamentoFaixa === 'R$20-50 milhões') return 'Médio';
    if (faturamentoFaixa === 'Acima de R$50 milhões' || faturamentoFaixa === 'R$50-80 milhões' || faturamentoFaixa === 'R$80-150 milhões' || faturamentoFaixa === 'R$150-250 milhões' || faturamentoFaixa === 'Acima de R$250 milhões') return 'Grande';
    var n = parseInt(numUsuarios, 10);
    if (!isNaN(n)) {
      if (n < 10) return 'Pequeno';
      if (n <= 50) return 'Médio';
      return 'Grande';
    }
    return null;
  }

  var PERSONA_DICAS = {
    'Dono/Sócio':'Fale direto, sem tecniquês. Foco em crescimento, profissionalização e confiança pessoal — ele decide rápido, mas é sensível a preço/payback.',
    'Financeiro/Controller':'Leve a conversa pra ROI, custo total e condições de pagamento. Compare com o custo de continuar como está (planilha, erro, retrabalho).',
    'Produção/PCP':'Fale a língua operacional: rastreabilidade, prazo de entrega, redução de erro/retrabalho. É quem sente a dor todo dia.',
    'TI/Sistemas':'Foco em integração com o que já existe, segurança dos dados e plano de migração. Evite prometer prazo sem checar com o técnico.',
    'Compras':'Processo mais formal — pergunte se existe cotação, comitê ou RFP antes de avançar. Documentação importa mais que relacionamento aqui.'
  };
  var PORTE_DICAS = {
    'Pequeno':'Porte pequeno: decisão tende a ser rápida e concentrada no dono. Ciclo curto, sensível a preço.',
    'Médio':'Porte médio: decisão por um pequeno comitê (dono + financeiro/produção). Busque um case parecido do setor.',
    'Grande':'Porte grande: decisão formal, múltiplos stakeholders, ciclo mais longo. Pergunte cedo sobre processo de compras/RFP.'
  };
  var DECISOR_HINT_POR_PORTE = {
    'Pequeno':'Pergunte direto: "Você mesmo decide ou mais alguém precisa aprovar?"',
    'Médio':'Pergunte quem mais participa: financeiro, produção, diretoria.',
    'Grande':'Pergunte pelo processo formal: existe comitê de compras? TI avalia? Vai ter RFP?'
  };
  function updatePorteEPersona(){
    var porte = classifyPorte($('f-faturamento').value, $('f-num-usuarios').value);
    var badge = $('porteBadge');
    badge.textContent = porte || '—';
    var persona = $('f-perfil-contato').value;
    var dica = $('dicaPersona');
    var partes = [];
    if (persona && PERSONA_DICAS[persona]) partes.push('<p><strong>' + escapeHtml(persona) + ':</strong> ' + escapeHtml(PERSONA_DICAS[persona]) + '</p>');
    if (porte && PORTE_DICAS[porte]) partes.push('<p>' + escapeHtml(PORTE_DICAS[porte]) + '</p>');
    dica.innerHTML = partes.join('');
    $('decisorHintPorte').textContent = (porte && DECISOR_HINT_POR_PORTE[porte]) ? DECISOR_HINT_POR_PORTE[porte] : '';
  }
  ['f-faturamento','f-num-usuarios','f-perfil-contato'].forEach(function(id){
    $(id).addEventListener('input', updatePorteEPersona);
    $(id).addEventListener('change', updatePorteEPersona);
  });

  // apresentacao/proposta: guardam o timestamp original (ou null) para não reenviar a mesma data a cada save
  var materiaisEnviados = { apresentacao: null, proposta: null };
  function renderMaterialLabel(spanId, iso){
    $(spanId).textContent = iso ? ('em ' + fmtDate(iso)) : '';
  }
  function toggleMaterial(key, checkboxId, spanId){
    if ($(checkboxId).checked) {
      if (!materiaisEnviados[key]) materiaisEnviados[key] = new Date().toISOString();
    } else {
      materiaisEnviados[key] = null;
    }
    renderMaterialLabel(spanId, materiaisEnviados[key]);
  }
  $('f-apresentacao-enviada').addEventListener('change', function(){ toggleMaterial('apresentacao', 'f-apresentacao-enviada', 'apresentacaoData'); });
  $('f-proposta-enviada').addEventListener('change', function(){ toggleMaterial('proposta', 'f-proposta-enviada', 'propostaData'); });

  // Campos de resposta dos roteiros (SDR + Roteiro de apoio). Perguntas repetidas entre os
  // dois cards usam o mesmo data-key (texto livre, guardado em roteiro_respostas) ou o mesmo
  // data-sync (campo já existente no Card 1, ex.: ERP atual / Nº de usuários).
  document.querySelectorAll('.resp-input[data-key]').forEach(function(el){
    el.addEventListener('input', function(){
      var k = el.dataset.key;
      roteiroRespostas[k] = el.value;
      document.querySelectorAll('.resp-input[data-key="' + k + '"]').forEach(function(other){
        if (other !== el) other.value = el.value;
      });
    });
  });
  document.querySelectorAll('.resp-input[data-sync]').forEach(function(el){
    el.addEventListener('input', function(){
      var target = el.dataset.sync;
      $(target).value = el.value; if (typeof syncListas === 'function' && /^f-(erp|concorrente)$/.test(target)) syncListas();
      document.querySelectorAll('.resp-input[data-sync="' + target + '"]').forEach(function(other){
        if (other !== el) other.value = el.value;
      });
    });
  });
  ['f-erp', 'f-num-usuarios'].forEach(function(id){
    $(id).addEventListener('input', function(){
      document.querySelectorAll('.resp-input[data-sync="' + id + '"]').forEach(function(el){ el.value = $(id).value; });
    });
  });

  function applyFormData(row){
    $('f-vendedor').value = row.vendedor || '';
    setTimeout(renderLinks, 0);
    ids.forEach(function(id){
      var col = fieldToColumn[id];
      if (id === 'f-status') { $(id).value = row.status || 'Rascunho'; return; }
      $(id).value = (col && row[col] != null) ? row[col] : '';
    });
    var fz = $('f-faturamento'); Array.prototype.slice.call(fz.options).forEach(function(o){ if (o.dataset.dyn) fz.removeChild(o); });
    if (!fz.value && row.faturamento_faixa) { var of = new Option(row.faturamento_faixa + ' (faixa antiga: revalide)', row.faturamento_faixa); of.dataset.dyn = '1'; fz.add(of); fz.value = row.faturamento_faixa; }
    $('f-cnpj').value = mascaraCnpj($('f-cnpj').value);
    // segmento antigo fora da lista (ex.: texto livre): mantém visível até ser reclassificado
    var sg = $('f-segmento'); Array.prototype.slice.call(sg.options).forEach(function(o){ if (o.dataset.dyn) sg.removeChild(o); });
    if (!sg.value && row.segmento) { var o = new Option(row.segmento, row.segmento); o.dataset.dyn = '1'; sg.add(o); sg.value = row.segmento; }
    renderSegRoteiro(); syncListas();
    crits.forEach(function(c){
      document.querySelector('.crit[data-crit="'+c+'"]').value = (row['crit_'+c] != null) ? row['crit_'+c] : '';
    });
    $('flag-financeiro').checked = !!row.flag_financeiro;
    $('flag-aderencia').checked = !!row.flag_aderencia;
    materiaisEnviados.apresentacao = row.apresentacao_enviada_em || null;
    materiaisEnviados.proposta = row.proposta_enviada_em || null;
    $('f-apresentacao-enviada').checked = !!materiaisEnviados.apresentacao;
    $('f-proposta-enviada').checked = !!materiaisEnviados.proposta;
    renderMaterialLabel('apresentacaoData', materiaisEnviados.apresentacao);
    renderMaterialLabel('propostaData', materiaisEnviados.proposta);
    setDores(row.dores);
    roteiroRespostas = (row.roteiro_respostas && typeof row.roteiro_respostas === 'object') ? Object.assign({}, row.roteiro_respostas) : {};
    document.querySelectorAll('.resp-input[data-key]').forEach(function(el){ el.value = roteiroRespostas[el.dataset.key] || ''; });
    document.querySelectorAll('.resp-input[data-sync]').forEach(function(el){ el.value = $(el.dataset.sync).value || ''; });
    renderTimeline(row);
    loadContatosTimeline(row);
    updatePorteEPersona();
    isDirty = false;
    computeAndRender();
  }

  function renderTimeline(row, contatos){
    var eventos = [];
    (contatos || []).forEach(function(c){ eventos.push({ ts:c.created_at, texto:'Contato: ' + c.texto, contatoId:c.id }); });
    if (row.created_at) eventos.push({ ts:row.created_at, texto:'Lead criado' });
    if (row.apresentacao_enviada_em) eventos.push({ ts:row.apresentacao_enviada_em, texto:'Apresentação enviada' });
    if (row.proposta_enviada_em) eventos.push({ ts:row.proposta_enviada_em, texto:'Proposta enviada' });
    if (row.rd_enviado_em) eventos.push({ ts:row.rd_enviado_em, texto:'Enviado para o RD CRM' });
    if (row.updated_at && row.updated_at !== row.created_at) eventos.push({ ts:row.updated_at, texto:'Última atualização (status: ' + (row.status || 'Rascunho') + ')' });
    if (row.proxima_contato) eventos.push({ ts:row.proxima_contato + 'T00:00:00', texto:'Próximo contato agendado', futuro:true });
    eventos.sort(function(a, b){ return new Date(a.ts) - new Date(b.ts); });
    var card = $('timelineCard'), list = $('timelineList');
    if (!eventos.length) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    list.innerHTML = '';
    eventos.forEach(function(ev){
      var item = document.createElement('div'); item.className = 'hist-item';
      item.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(ev.texto) + '</div>' +
        '<div class="hist-meta">' + (ev.futuro ? fmtDay(row.proxima_contato) : fmtDate(ev.ts)) + '</div></div>';
      if (ev.contatoId != null) {
        var del = document.createElement('button'); del.type = 'button'; del.className = 'copy-btn'; del.textContent = 'Apagar'; del.style.margin = '0 0 0 8px'; del.title = 'Apagar registro feito por engano';
        del.addEventListener('click', async function(){
          if (!confirm('Apagar este registro de contato? Não dá para desfazer.')) return;
          var r = await sb.from('lead_contatos').delete().eq('id', ev.contatoId).select('id');
          if (r.error || !r.data || !r.data.length) { alert('Não foi possível apagar (só o autor ou o gestor podem apagar).'); return; }
          loadContatosTimeline(row);
          if (typeof renderTimeline === 'function') renderTimeline(row, (contatos || []).filter(function(x){ return x.id !== ev.contatoId; }));
        });
        item.appendChild(del);
      }
      list.appendChild(item);
    });
  }

  async function loadContatosTimeline(row){
    if (!row || !row.id) return;
    var res = await sb.from('lead_contatos').select('id,texto,created_at').eq('lead_id', row.id).order('created_at', { ascending:false }).limit(50);
    if (res.error || !res.data || !res.data.length || currentEditId !== row.id) return;
    renderTimeline(row, res.data);
  }

  function clearForm(){
    ids.forEach(function(id){ $(id).value = ''; });
    renderLinks();
    $('f-vendedor').value = firstNameFromEmail(currentLoginEmail);
    $('f-status').value = 'Rascunho'; syncEtapaStatus('status');
    crits.forEach(function(c){ document.querySelector('.crit[data-crit="'+c+'"]').value = ''; });
    $('flag-financeiro').checked = false;
    $('flag-aderencia').checked = false;
    materiaisEnviados.apresentacao = null;
    materiaisEnviados.proposta = null;
    $('f-apresentacao-enviada').checked = false;
    $('f-proposta-enviada').checked = false;
    renderMaterialLabel('apresentacaoData', null);
    renderMaterialLabel('propostaData', null);
    setDores([]);
    roteiroRespostas = {};
    document.querySelectorAll('.resp-input').forEach(function(el){ el.value = ''; });
    $('timelineCard').classList.add('hidden');
    updatePorteEPersona(); syncListas();
    currentEditId = null; currentRow = null;
    isDirty = false;
    refreshAuditBtn();
    computeAndRender();
  }

  function setSaveStatus(text, isError){
    var el = $('saveStatus');
    el.textContent = text;
    el.style.color = isError ? 'var(--bad)' : 'var(--text-dim)';
  }

  function fmtDate(ts){
    try{ return new Date(ts).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' }); }
    catch(e){ return ''; }
  }

  function escapeHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch];
    });
  }

  function flattenRoteiro(obj){
    if (!obj || typeof obj !== 'object') return '';
    return Object.keys(obj).filter(function(k){ return obj[k]; })
      .map(function(k){ return (ROTEIRO_LABELS[k] || k) + ': ' + obj[k]; }).join(' | ');
  }

  var allHistoryRows = [];
  var histPage = 0;
  var histDestaque = null, histAviso = '';
  var histSeq = 0;
  var histChannel = null;
  var histDebounce = null;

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

  // ---------- PAINEL ----------
  function renderBars(container, items){
    container.innerHTML = '';
    var max = items.reduce(function(m, i){ return Math.max(m, i.value); }, 0);
    if (!items.length || !max) { container.textContent = 'Sem dados no período.'; return; }
    items.forEach(function(i){
      var row = document.createElement('div'); row.className = 'bar-row';
      var lab = document.createElement('span'); lab.className = 'bar-label'; lab.textContent = i.label; lab.title = i.label;
      var track = document.createElement('div'); track.className = 'bar-track';
      var fill = document.createElement('div'); fill.className = 'bar-fill' + (i.cls ? ' ' + i.cls : '');
      fill.style.width = (i.value / max * 100) + '%';
      track.appendChild(fill);
      var val = document.createElement('span'); val.className = 'bar-val'; val.textContent = i.value;
      if (i.pred) { row.classList.add('clk'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Ver os leads'; var abre = (function(t, pr){ return function(){ dashDrill(t, pr); }; })(i.titulo || i.label, i.pred); row.addEventListener('click', abre); row.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } }); }
      row.appendChild(lab); row.appendChild(track); row.appendChild(val);
      container.appendChild(row);
    });
  }

  function kpi(valor, rotulo, deltaPct, menorEhMelhor, dica, pred){
    var d = document.createElement('div'); d.className = 'kpi'; if (dica) d.title = dica;
    if (pred) { d.classList.add('clk'); d.tabIndex = 0; d.setAttribute('role', 'button'); d.title = (dica ? dica + ' · ' : '') + 'clique para ver os leads'; d.addEventListener('click', function(){ dashDrill(rotulo, pred); }); d.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dashDrill(rotulo, pred); } }); }
    var b = document.createElement('b'); b.textContent = valor;
    if (deltaPct != null && isFinite(deltaPct)) {
      var efetivo = menorEhMelhor ? -deltaPct : deltaPct;
      var arrow = document.createElement('span');
      arrow.textContent = ' ' + (deltaPct > 0 ? '▲' : deltaPct < 0 ? '▼' : '—') + ' ' + Math.abs(Math.round(deltaPct)) + '%';
      arrow.style.fontSize = '0.72rem';
      arrow.style.color = efetivo > 0 ? 'var(--good)' : efetivo < 0 ? 'var(--bad)' : 'var(--text-dim)';
      b.appendChild(arrow);
    }
    var s = document.createElement('span'); s.textContent = rotulo;
    d.appendChild(b); d.appendChild(s);
    return d;
  }
  function pctDelta(atual, anterior){
    if (anterior == null || !isFinite(anterior) || anterior === 0) return null;
    if (atual == null || !isFinite(atual)) return null;
    return (atual - anterior) / Math.abs(anterior) * 100;
  }

  var dashSeq = 0;
  function agregarResumo(rows){
    var A = 0, ganhas = 0, fechadas = 0, ciclos = [];
    rows.forEach(function(r){
      if (r.classificacao === 'A') A++;
      if (r.status === 'Ganha' || r.status === 'Perdida') {
        fechadas++;
        if (r.status === 'Ganha') ganhas++;
        if (r.created_at && r.updated_at) {
          var d = (new Date(r.updated_at) - new Date(r.created_at)) / 86400000;
          if (d >= 0) ciclos.push(d);
        }
      }
    });
    var gv = rows.filter(function(r){ return r.status === 'Ganha'; }).reduce(function(t, r){ return t + (Number(r.valor_oportunidade) || 0); }, 0);
    return {
      ganhoValor: gv,
      n: rows.length,
      pctA: rows.length ? A / rows.length * 100 : null,
      winRate: fechadas ? ganhas / fechadas * 100 : null,
      cicloMedio: ciclos.length ? ciclos.reduce(function(a, b){ return a + b; }, 0) / ciclos.length : null
    };
  }

  var dashRows = [];
  $('dashPrintBtn').addEventListener('click', function(){ window.print(); });
  async function loadDash(){
    var seq = ++dashSeq;
    var dias = $('dash-periodo').value;
    $('dashStatus').textContent = 'Carregando...';
    var colsBase = 'vendedor,classificacao,status,total,canal,created_at,updated_at,faturamento_faixa,num_usuarios,id,empresa,contato,motivo_perda,proxima_contato,segmento,etapa,valor_oportunidade';
    var buildQ = function(cols){
      var qq = sb.from('leads').select(cols).is('deleted_at', null).limit(5000);
      if (dias) qq = qq.gte('created_at', new Date(Date.now() - parseInt(dias, 10) * 86400000).toISOString());
      return qq;
    };
    var riscoQ = sb.from('leads').select('id', { count:'exact', head:true }).is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').is('proxima_contato', null);
    var anteriorPromise = null;
    if (dias) {
      var diasNum = parseInt(dias, 10);
      var inicioAnterior = new Date(Date.now() - diasNum * 2 * 86400000).toISOString();
      var fimAnterior = new Date(Date.now() - diasNum * 86400000).toISOString();
      anteriorPromise = sb.from('leads').select('classificacao,status,created_at,updated_at,valor_oportunidade').is('deleted_at', null)
        .gte('created_at', inicioAnterior).lt('created_at', fimAnterior).limit(5000);
    }
    var res = await buildQ(colsBase + ',concorrente,tags,fluxo');
    if (res.error) res = await buildQ(colsBase + ',concorrente,tags');
    if (res.error) res = await buildQ(colsBase + ',concorrente');
    if (res.error) res = await buildQ(colsBase); // coluna "concorrente" ainda não criada (migration_comercial2.sql)
    var riscoRes = await riscoQ;
    var anteriorRes = anteriorPromise ? await anteriorPromise : null;
    if (seq !== dashSeq) return;
    if (res.error) { console.error(res.error); $('dashStatus').textContent = 'Não foi possível carregar o painel agora.'; return; }
    var rows = res.data || []; dashRows = rows;
    $('dashStatus').textContent = rows.length >= 5000 ? 'Mostrando as 5000 leads mais recentes do período.' : '';
    var concorr = {}, cls = { A:0, B:0, C:0, I:0 }, clsFechadas = {}, st = {}, vend = {}, vendFechadas = {}, canal = {}, canalFechadas = {}, porte = {}, seg = {}, segFechadas = {}, motivo = {}, soma = 0, ciclos = [];
    rows.forEach(function(r){
      if (cls[r.classificacao] != null) cls[r.classificacao]++;
      var k = r.status || 'Rascunho'; st[k] = (st[k] || 0) + 1;
      var v = r.vendedor || '—'; vend[v] = (vend[v] || 0) + 1;
      var c = r.canal || 'Não informado'; canal[c] = (canal[c] || 0) + 1;
      var p = classifyPorte(r.faturamento_faixa, r.num_usuarios) || 'Não informado'; porte[p] = (porte[p] || 0) + 1;
      var sg = r.segmento || 'Não informado'; seg[sg] = (seg[sg] || 0) + 1;
      soma += r.total || 0;
      if (r.status === 'Ganha' || r.status === 'Perdida') {
        var ck = r.classificacao || 'I';
        if (!clsFechadas[ck]) clsFechadas[ck] = { ganhas:0, total:0 };
        clsFechadas[ck].total++;
        if (r.status === 'Ganha') clsFechadas[ck].ganhas++;
        if (!vendFechadas[v]) vendFechadas[v] = { ganhas:0, total:0 };
        vendFechadas[v].total++;
        if (r.status === 'Ganha') vendFechadas[v].ganhas++;
        if (!segFechadas[sg]) segFechadas[sg] = { ganhas:0, total:0 };
        segFechadas[sg].total++;
        if (r.status === 'Ganha') segFechadas[sg].ganhas++;
        if (!canalFechadas[c]) canalFechadas[c] = { ganhas:0, total:0 };
        canalFechadas[c].total++;
        if (r.status === 'Ganha') canalFechadas[c].ganhas++;
      }
      if ((r.status === 'Perdida' || r.status === 'Descartada') && r.concorrente) {
        var cn = r.concorrente.trim(); concorr[cn] = (concorr[cn] || 0) + 1;
      }
      if ((r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda) {
        motivo[r.motivo_perda] = (motivo[r.motivo_perda] || 0) + 1;
      }
      if ((r.status === 'Ganha' || r.status === 'Perdida') && r.created_at && r.updated_at) {
        var dias2 = (new Date(r.updated_at) - new Date(r.created_at)) / 86400000;
        if (dias2 >= 0) ciclos.push(dias2);
      }
    });
    var fechadas = (st['Ganha'] || 0) + (st['Perdida'] || 0);
    var cicloMedio = ciclos.length ? Math.round(ciclos.reduce(function(a, b){ return a + b; }, 0) / ciclos.length) : null;
    var anterior = anteriorRes && !anteriorRes.error ? agregarResumo(anteriorRes.data || []) : null;
    var pctA = rows.length ? cls.A / rows.length * 100 : null;
    var winRate = fechadas ? (st['Ganha'] || 0) / fechadas * 100 : null;
    var kp = $('dashKpis'); kp.innerHTML = '';
    kp.appendChild(kpi(rows.length, 'leads no período', anterior ? pctDelta(rows.length, anterior.n) : null, false, null, function(){ return true; }));
    kp.appendChild(kpi(pctA != null ? Math.round(pctA) + '%' : '—', 'qualificadas (A)', anterior ? pctDelta(pctA, anterior.pctA) : null, false, null, function(r){ return r.classificacao === 'A'; }));
    kp.appendChild(kpi(winRate != null ? Math.round(winRate) + '%' : '—', 'taxa de ganho', anterior ? pctDelta(winRate, anterior.winRate) : null, false, 'Ganhas / (ganhas + perdidas)', dgFech));
    kp.appendChild(kpi(cicloMedio != null ? cicloMedio + ' dias' : '—', 'ciclo médio até fechar', anterior ? pctDelta(cicloMedio, anterior.cicloMedio) : null, true));
    kp.appendChild(kpi(rows.filter(function(r){ return dgAberta(r) && !r.proxima_contato; }).length, 'sem próximo contato', null, true, 'Leads abertos do período', function(r){ return dgAberta(r) && !r.proxima_contato; }));
    if (dias) {
      $('dashStatus').textContent = (rows.length >= 5000 ? 'Mostrando as 5000 leads mais recentes do período. ' : '') + 'Variação vs. os ' + dias + ' dias anteriores.';
    }
    renderBars($('dashClass'), [
      { label:'A — Qualificado', value:cls.A, cls:'A', pred:function(r){ return r.classificacao === 'A'; } }, { label:'B — Maturação', value:cls.B, cls:'B', pred:function(r){ return r.classificacao === 'B'; } },
      { label:'C — Desqualificado', value:cls.C, cls:'C', pred:function(r){ return r.classificacao === 'C'; } }, { label:'Incompleta', value:cls.I, cls:'I', pred:function(r){ return r.classificacao === 'I'; } }
    ]);
    var ordem = ['Rascunho','Em andamento','Aguardando retorno cliente','Em nutrição','Ganha','Perdida','Descartada'];
    renderBars($('dashStatusBars'), ordem.filter(function(k){ return st[k]; }).map(function(k){
      var pct = rows.length ? Math.round(st[k] / rows.length * 100) : 0;
      return { label:k + ' — ' + pct + '%', titulo:'Status: ' + k, value:st[k], pred:function(r){ return (r.status || 'Rascunho') === k; } };
    }));
    var tg = {};
    rows.forEach(function(r){ String(r.tags || '').split(',').forEach(function(t){ t = t.trim(); if (t) tg[t] = (tg[t] || 0) + 1; }); });
    var tgOrd = Object.keys(tg).sort(function(a, b){ return tg[b] - tg[a]; }).slice(0, 12);
    if (tgOrd.length) renderBars($('dashTags'), tgOrd.map(function(k){ return { label:k, titulo:'Tag: ' + k, value:tg[k], pred:function(r){ return String(r.tags || '').split(',').map(function(t){ return t.trim(); }).indexOf(k) >= 0; } }; })); else $('dashTags').textContent = 'Nenhuma tag nos leads do período.';
    renderBars($('dashCanal'), Object.keys(canal).sort(function(a, b){ return canal[b] - canal[a]; })
      .map(function(k){ return { label:k, titulo:'Canal: ' + k, value:canal[k], pred:function(r){ return (r.canal || 'Não informado') === k; } }; }));
    var canalWin = Object.keys(canalFechadas).filter(function(c){ return canalFechadas[c].total > 0; })
      .map(function(c){ return { c:c, pct:Math.round(canalFechadas[c].ganhas / canalFechadas[c].total * 100), n:canalFechadas[c].total }; })
      .sort(function(a, b){ return b.pct - a.pct; });
    renderBars($('dashCanalWin'), canalWin.map(function(x){ return { label:x.c + ' (' + x.n + ' fechadas)', titulo:'Fechadas · canal ' + x.c, value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.canal || 'Não informado') === x.c; } }; }));
    var FL = {};
    rows.forEach(function(r){ var k = fluxoDe(r) || 'Não definido'; var o = FL[k] || (FL[k] = { n:0, f:0, g:0, v:0 }); o.n++; if (dgFech(r)) { o.f++; if (r.status === 'Ganha') { o.g++; o.v += dgVal(r) || 0; } } });
    var flKeys = Object.keys(FL).sort(function(a, b){ return FL[b].n - FL[a].n; });
    renderBars($('dashFluxo'), flKeys.map(function(k){ return { label:k, titulo:'Tipo de lead: ' + k, value:FL[k].n, pred:function(r){ return (fluxoDe(r) || 'Não definido') === k; } }; }));
    var flWin = flKeys.filter(function(k){ return FL[k].f > 0; });
    renderBars($('dashFluxoWin'), flWin.map(function(k){ return { label:k + ' (' + FL[k].f + ' fechadas · ' + brl(FL[k].v) + ')', titulo:'Fechadas · ' + k, value:Math.round(FL[k].g / FL[k].f * 100), cls:'A', pred:function(r){ return dgFech(r) && (fluxoDe(r) || 'Não definido') === k; } }; }));
    if (!flWin.length) $('dashFluxoWin').textContent = 'Sem leads fechados no período.';
    renderBars($('dashSeg'), Object.keys(seg).sort(function(a, b){ return seg[b] - seg[a]; }).map(function(k){ return { label:k, titulo:'Segmento: ' + k, value:seg[k], pred:function(r){ return (r.segmento || 'Não informado') === k; } }; }));
    var segWin = Object.keys(segFechadas).map(function(k){ return { k:k, pct:Math.round(segFechadas[k].ganhas / segFechadas[k].total * 100), n:segFechadas[k].total }; })
      .sort(function(a, b){ return b.pct - a.pct; });
    renderBars($('dashSegWin'), segWin.map(function(x){ return { label:x.k + ' (' + x.n + ' fechadas)', titulo:'Fechadas · segmento ' + x.k, value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.segmento || 'Não informado') === x.k; } }; }));
    if (!segWin.length) $('dashSegWin').textContent = 'Sem leads fechados no período.';
    var CLS_NOMES = { A:'A — Qualificado', B:'B — Maturação', C:'C — Desqualificado', I:'Incompleta' };
    var clsWin = ['A','B','C','I'].filter(function(k){ return clsFechadas[k]; }).map(function(k){
      return { label:CLS_NOMES[k] + ' (' + clsFechadas[k].total + ' fechadas)', value:Math.round(clsFechadas[k].ganhas / clsFechadas[k].total * 100), cls:k, titulo:'Fechadas · classe ' + k, pred:function(r){ return dgFech(r) && (r.classificacao || 'I') === k; } };
    });
    renderBars($('dashClassWin'), clsWin);
    if (!clsWin.length) $('dashClassWin').textContent = 'Sem leads fechados no período.';
    if (!canalWin.length) $('dashCanalWin').textContent = 'Sem leads fechados no período.';
    var motivoOrdenado = Object.keys(motivo).sort(function(a, b){ return motivo[b] - motivo[a]; });
    renderBars($('dashMotivoPerda'), motivoOrdenado.map(function(m){ return { label:m, titulo:'Motivo de perda: ' + m, value:motivo[m], cls:'C', pred:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda === m; } }; }));
    if (!motivoOrdenado.length) $('dashMotivoPerda').textContent = 'Sem motivo registrado no período.';
    var concOrd = Object.keys(concorr).sort(function(a, b){ return concorr[b] - concorr[a]; });
    renderBars($('dashConcorrentes'), concOrd.map(function(k){ return { label:k, titulo:'Perdas para ' + k, value:concorr[k], cls:'C', pred:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && String(r.concorrente || '').trim() === k; } }; }));
    if (!concOrd.length) $('dashConcorrentes').textContent = 'Sem concorrente registrado no período.';
    var porteOrdem = ['Pequeno','Médio','Grande','Não informado'];
    renderBars($('dashPorte'), porteOrdem.filter(function(k){ return porte[k]; }).map(function(k){ return { label:k, titulo:'Porte: ' + k, value:porte[k], pred:function(r){ return (classifyPorte(r.faturamento_faixa, r.num_usuarios) || 'Não informado') === k; } }; }));
    try { renderDashGestor(rows, { anterior: anterior }); renderResumoSemana(); } catch (e) { console.error(e); }
    if (isGestor) {
      renderBars($('dashVend'), Object.keys(vend).sort(function(a, b){ return vend[b] - vend[a]; })
        .map(function(k){ return { label:vn(k), titulo:'Vendedor: ' + vn(k), value:vend[k], pred:function(r){ return (r.vendedor || '—') === k; } }; }));
      var vendWin = Object.keys(vendFechadas).filter(function(v){ return vendFechadas[v].total > 0; })
        .map(function(v){ return { v:v, pct:Math.round(vendFechadas[v].ganhas / vendFechadas[v].total * 100), n:vendFechadas[v].total }; })
        .sort(function(a, b){ return b.pct - a.pct; });
      renderBars($('dashVendWin'), vendWin.map(function(x){ return { label:vn(x.v) + ' (' + x.n + ' fechadas)', titulo:'Fechadas · ' + vn(x.v), value:x.pct, cls:'A', pred:function(r){ return dgFech(r) && (r.vendedor || '—') === x.v; } }; }));
      if (!vendWin.length) $('dashVendWin').textContent = 'Sem leads fechados no período.';
    }
  }

  // Limite de dias sem atualização varia por porte: empresa pequena decide rápido (silêncio pesa mais cedo),
  // grande leva mais tempo naturalmente entre contatos.
  var LEADS_FRIOS_DIAS_POR_PORTE = { 'Pequeno':3, 'Médio':7, 'Grande':14 };
  var LEADS_FRIOS_DIAS_PADRAO = 7;
  async function loadLeadsFrios(){
    var cont = $('dashLeadsFrios');
    $('leadsFriosDiasLabel').textContent = 'Leads em aberto sem atualização há mais tempo que o limite do porte (Pequeno: ' +
      LEADS_FRIOS_DIAS_POR_PORTE['Pequeno'] + 'd · Médio: ' + LEADS_FRIOS_DIAS_POR_PORTE['Médio'] + 'd · Grande: ' + LEADS_FRIOS_DIAS_POR_PORTE['Grande'] + 'd). Clique para abrir.';
    cont.innerHTML = 'Carregando...';
    var res = await sb.from('leads').select('*').is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').order('updated_at', { ascending:true }).limit(300);
    if (res.error) { console.error(res.error); cont.textContent = 'Não foi possível carregar os leads frios agora.'; return; }
    var rows = (res.data || []).map(function(r){
      var ref = r.updated_at || r.created_at;
      var porte = classifyPorte(r.faturamento_faixa, r.num_usuarios);
      var limiteDias = LEADS_FRIOS_DIAS_POR_PORTE[porte] || LEADS_FRIOS_DIAS_PADRAO;
      var diasParado = ref ? Math.floor((Date.now() - new Date(ref).getTime()) / 86400000) : -1;
      return { row:r, porte:porte, diasParado:diasParado, limiteDias:limiteDias };
    }).filter(function(x){ return x.diasParado >= x.limiteDias; });
    cont.innerHTML = '';
    if (!rows.length) { cont.innerHTML = '<p class="side-note">Nenhum lead frio no momento.</p>'; return; }
    rows.forEach(function(x){
      var row = x.row;
      var sugestao = (row.status === 'Em andamento' && x.diasParado >= 15) ? ' · sugestão: mover para Em nutrição' : '';
      var item = document.createElement('div'); item.className = 'hist-item'; item.style.cursor = 'pointer';
      item.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
        '<div class="hist-meta atrasado">' + x.diasParado + ' dias sem atualização (limite ' + x.limiteDias + 'd' + (x.porte ? ', porte ' + x.porte : '') + ') · ' + escapeHtml(row.status || 'Rascunho') +
        (row.vendedor ? ' · ' + escapeHtml(vn(row.vendedor)) : '') + escapeHtml(sugestao) + '</div></div>';
      item.addEventListener('click', function(){ openLead(row); });
      cont.appendChild(item);
    });
  }
  $('dash-periodo').addEventListener('change', loadDash);

  var ETAPAS = ['Primeiro contato','Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura'];
  function isoDay(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function diasEtapa(r){ return Math.max(0, Math.floor((Date.now() - new Date(r.etapa_desde || r.updated_at || r.created_at)) / 86400000)); }
  var lastComAbertas = [];
  var PROB_PADRAO = { 'Primeiro contato':10, 'Diagnóstico':15, 'Demonstração':25, 'Negociação':50, 'Proposta enviada':70, 'Aguardando assinatura':90 };
  var probEtapa = Object.assign({}, PROB_PADRAO);
  async function loadProb(){
    var r = await sb.from('config_comercial').select('value').eq('key', 'prob_etapa').maybeSingle();
    if (!r.error && r.data && r.data.value) probEtapa = Object.assign({}, PROB_PADRAO, r.data.value);
  }
  function valorDe(r){ return Number(r.valor_oportunidade) || 0; }
  async function taxaHistorica(){
    var a = await sb.from('leads').select('id,status,etapa').is('deleted_at', null).limit(5000);
    var h = await sb.from('lead_etapa_hist').select('lead_id,etapa').limit(5000);
    var out = {};
    if (a.error) return out;
    var max = {};
    if (!h.error) (h.data || []).forEach(function(x){ var i = ETAPAS.indexOf(x.etapa); if (i >= 0 && !(max[x.lead_id] >= i)) max[x.lead_id] = i; });
    var tot = {}, gan = {};
    (a.data || []).forEach(function(l){
      var fechada = l.status === 'Ganha' || l.status === 'Perdida' || l.status === 'Descartada';
      if (!fechada) return;
      var i = ETAPAS.indexOf(l.etapa); if (l.status === 'Ganha') i = ETAPAS.length;
      if (max[l.id] != null && max[l.id] + 1 > i) i = max[l.id] + 1;
      for (var k = 0; k <= i && k < ETAPAS.length; k++) { var e = ETAPAS[k]; tot[e] = (tot[e] || 0) + 1; if (l.status === 'Ganha') gan[e] = (gan[e] || 0) + 1; }
    });
    ETAPAS.forEach(function(e){ if (tot[e]) out[e] = { n: tot[e], pct: Math.round((gan[e] || 0) / tot[e] * 100) }; });
    return out;
  }
  function renderPrevisao(abertas){
    var wrap = $('comPrevisao'); wrap.innerHTML = '';
    var tbl = document.createElement('table'); tbl.className = 'tbl';
    tbl.innerHTML = '<thead><tr><th>Etapa</th><th>Probabilidade</th><th>Histórico real</th><th>Valor em aberto</th><th>Ponderado</th></tr></thead>';
    var tb = document.createElement('tbody'), totV = 0, totP = 0;
    ETAPAS.forEach(function(et){
      var v = abertas.filter(function(r){ return r.etapa === et; }).reduce(function(a, r){ return a + valorDe(r); }, 0);
      var p = Number(probEtapa[et]) || 0; totV += v; totP += v * p / 100;
      var tr = document.createElement('tr');
      tr.innerHTML = '<td data-l="Etapa">' + escapeHtml(et) + '</td><td data-l="Probabilidade">' +
        (isGestor ? '<span class="pct-wrap"><input type="number" min="0" max="100" step="1" data-etapa="' + escapeHtml(et) + '" value="' + p + '" style="width:80px; margin:0; padding:5px 6px;" aria-label="Probabilidade de ' + escapeHtml(et) + ' em %"> %</span>' : p + '%') +
        '</td><td data-l="Histórico real" data-hist="' + escapeHtml(et) + '">…</td><td data-l="Valor em aberto">' + escapeHtml(brl(v)) + '</td><td data-l="Ponderado">' + escapeHtml(brl(v * p / 100)) + '</td>';
      tornaClicavel(tr.firstChild, 'Em aberto · ' + et, function(r){ return r.etapa === et; }, abertas);
      tb.appendChild(tr);
    });
    var f = document.createElement('tr'); f.className = 'grp';
    f.innerHTML = '<td colspan="3">Total</td><td>' + escapeHtml(brl(totV)) + '</td><td>' + escapeHtml(brl(totP)) + '</td>'; tb.appendChild(f);
    tbl.appendChild(tb); wrap.appendChild(tbl);
    taxaHistorica().then(function(t){
      ETAPAS.forEach(function(et){
        var td = tbl.querySelector('td[data-hist="' + et + '"]'); if (!td) return;
        var x = t[et];
        td.textContent = x && x.n >= 5 ? x.pct + '% (' + x.n + ' fechadas)' : 'sem base';
        td.title = 'Das leads que passaram por esta etapa e já fecharam, % que foi Ganha. Mínimo de 5 fechadas.';
        if (x && x.n >= 5) td.dataset.pct = x.pct;
      });
    });
    if (isGestor) {
      var bh = document.createElement('button'); bh.type = 'button'; bh.className = 'copy-btn'; bh.style.marginRight = '8px'; bh.textContent = 'Usar histórico real';
      bh.addEventListener('click', function(){
        wrap.querySelectorAll('td[data-pct]').forEach(function(td){
          var i = wrap.querySelector('input[data-etapa="' + td.dataset.hist + '"]'); if (i) i.value = td.dataset.pct;
        });
        $('comPrevisaoMsg').textContent = 'Valores preenchidos. Clique em "Salvar probabilidades" para aplicar.';
      });
      wrap.appendChild(bh);
    }
    if (isGestor) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.textContent = 'Salvar probabilidades';
      b.addEventListener('click', async function(){
        var obj = {};
        wrap.querySelectorAll('input[data-etapa]').forEach(function(i){ obj[i.dataset.etapa] = Math.min(100, Math.max(0, parseInt(i.value, 10) || 0)); });
        var r = await sb.from('config_comercial').upsert({ key:'prob_etapa', value:obj, updated_at:new Date().toISOString() });
        $('comPrevisaoMsg').textContent = r.error ? 'Não foi possível salvar (rode migration_metas_previsao.sql).' : 'Probabilidades salvas.';
        if (!r.error) { probEtapa = Object.assign({}, PROB_PADRAO, obj); loadCom(); }
      });
      wrap.appendChild(b);
    }
  }
  function diasUteisMes(){
    var d = new Date(), y = d.getFullYear(), m = d.getMonth(), hoje = d.getDate();
    var total = 0, passados = 0, restantes = 0, ult = new Date(y, m + 1, 0).getDate();
    for (var i = 1; i <= ult; i++) {
      var w = new Date(y, m, i).getDay(); if (w === 0 || w === 6) continue;
      total++; if (i < hoje) passados++; else restantes++;
    }
    return { total: total, passados: passados, restantes: restantes };
  }
  function ritmoMeta(g, m){
    if (!m) return '';
    var u = diasUteisMes(), falta = Math.max(0, m - g);
    if (falta === 0) return '<div class="side-note" style="margin:0 0 6px;">✅ Meta batida.</div>';
    var esperado = u.total ? m * u.passados / u.total : 0;
    var ok = g >= esperado, dif = Math.abs(g - esperado);
    var chip = '<span class="hist-pill ' + (ok ? 'A' : 'C') + '">' + (ok ? 'acima do ritmo' : 'abaixo do ritmo') + '</span>';
    var txt = u.restantes ? 'Faltam ' + escapeHtml(brl(falta)) + ' em ' + u.restantes + ' dia(s) útil(eis) (' + escapeHtml(brl(falta / u.restantes)) + '/dia).' : 'Faltaram ' + escapeHtml(brl(falta)) + ' no mês.';
    return '<div class="side-note" style="margin:0 0 6px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' + chip + '<span>' + txt + ' ' + (ok ? '+' : '−') + escapeHtml(brl(dif)) + ' vs. ritmo esperado.</span></div>';
  }
  function projecaoMeta(g, m){
    var u = diasUteisMes(); if (!u.passados || !g) return '';
    var proj = g / u.passados * u.total;
    return '<div class="side-note" style="margin:0 0 6px;">Projeção no ritmo atual: ' + escapeHtml(brl(proj)) + (m ? ' (' + Math.round(proj / m * 100) + '% da meta)' : '') + '.</div>';
  }
  async function renderMeta(allRaw){
    var box = $('comMeta'); box.innerHTML = '';
    var d = new Date(); var mesIni = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
    var ini = new Date(mesIni + 'T00:00:00');
    var res = await sb.from('metas').select('vendedor,valor').eq('mes', mesIni);
    var metas = {}; if (!res.error) (res.data || []).forEach(function(m){ metas[m.vendedor] = Number(m.valor) || 0; });
    var ganho = {}, nomes = {};
    allRaw.forEach(function(r){
      if (r.vendedor) nomes[r.vendedor] = 1;
      if (r.status === 'Ganha' && new Date(r.updated_at || r.created_at) >= ini) ganho[r.vendedor || '—'] = (ganho[r.vendedor || '—'] || 0) + valorDe(r);
    });
    Object.keys(metas).forEach(function(k){ nomes[k] = 1; });
    var lista = isGestor ? Object.keys(nomes).sort() : [firstNameFromEmail(currentLoginEmail)];
    if (!lista.length) { box.innerHTML = '<p class="side-note">Sem vendedores no período.</p>'; return; }
    if (isGestor && lista.length > 1) {
      var tg = lista.reduce(function(t, n){ return t + (ganho[n] || 0); }, 0), tm = lista.reduce(function(t, n){ return t + (metas[n] || 0); }, 0), tp = tm ? Math.min(100, Math.round(tg / tm * 100)) : 0;
      var tot = document.createElement('div'); tot.style.cssText = 'margin:6px 0 14px; padding-bottom:10px; border-bottom:1px solid var(--border,#e2e2ee);';
      tot.innerHTML = '<div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.92rem;"><b>Equipe</b><span>' + escapeHtml(brl(tg)) + (tm ? ' de ' + escapeHtml(brl(tm)) + ' (' + tp + '%)' : ' · sem meta definida') + '</span></div><div class="bar-track" style="margin:6px 0;"><div class="bar-fill A" style="width:' + tp + '%"></div></div>' + ritmoMeta(tg, tm) + projecaoMeta(tg, tm);
      tornaClicavel(tot.firstChild, 'Ganhas no mês · equipe', function(r){ return r.status === 'Ganha' && new Date(r.updated_at || r.created_at) >= ini; }, allRaw);
      box.appendChild(tot);
    }
    lista.forEach(function(nome){
      var g = ganho[nome] || 0, m = metas[nome] || 0, pct = m ? Math.min(100, Math.round(g / m * 100)) : 0;
      var row = document.createElement('div'); row.style.cssText = 'margin:10px 0;';
      row.innerHTML = '<div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.88rem;"><b>' + escapeHtml(vn(nome)) + '</b><span>' +
        escapeHtml(brl(g)) + (m ? ' de ' + escapeHtml(brl(m)) + ' (' + pct + '%)' : ' · sem meta definida') + '</span></div>' +
        '<div class="bar-track" style="margin:6px 0;"><div class="bar-fill A" style="width:' + pct + '%"></div></div>' + ritmoMeta(g, m) + projecaoMeta(g, m);
      tornaClicavel(row.firstChild, 'Ganhas no mês · ' + vn(nome), function(r){ return r.status === 'Ganha' && (r.vendedor || '—') === nome && new Date(r.updated_at || r.created_at) >= ini; }, allRaw);
      if (isGestor) {
        var inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1000'; inp.value = m || ''; inp.placeholder = 'Meta (R$)';
        inp.style.cssText = 'width:150px; margin:0; padding:5px 6px;'; inp.setAttribute('aria-label', 'Meta do mês de ' + nome);
        var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.style.cssText = 'margin:0 0 0 6px;'; b.textContent = 'Salvar meta';
        b.addEventListener('click', async function(){
          var v = Math.max(0, Number(inp.value) || 0);
          var r = await sb.from('metas').upsert({ vendedor:nome, mes:mesIni, valor:v, updated_at:new Date().toISOString() });
          $('comMetaMsg').textContent = r.error ? 'Não foi possível salvar (rode migration_metas_previsao.sql).' : 'Meta de ' + nome + ' salva.';
          if (!r.error) { renderMeta(allRaw); logAtividade('metas', 'alterou a meta de ' + vn(nome), ['Meta do mês: ' + (m ? brl(m) : 'sem meta') + ' → ' + brl(v)]); }
        });
        row.appendChild(inp); row.appendChild(b);
      }
      box.appendChild(row);
    });
  }
  function brl(n){ return Number(n || 0).toLocaleString('pt-BR', { style:'currency', currency:'BRL', maximumFractionDigits:0 }); }
  // ---------- DASHBOARD DO GESTOR: alertas, dinheiro, funil, evolução e disciplina ----------
  function dgAberta(r){ return r.status !== 'Ganha' && r.status !== 'Perdida' && r.status !== 'Descartada'; }
  function dgFech(r){ return r.status === 'Ganha' || r.status === 'Perdida'; }
  // Detalhamento: lista os leads que compõem um número do dashboard.
  var drillAtual = { titulo: '', lista: [] };
  function dashDrill(titulo, pred, fonte){
    var lista = (fonte || dashRows).filter(pred); drillAtual = { titulo: titulo, lista: lista };
    $('drillTitle').textContent = titulo; $('drillCount').textContent = lista.length + ' lead(s)';
    var box = $('drillList'); box.innerHTML = '';
    if (!lista.length) box.textContent = 'Nenhum lead.';
    lista.slice(0, 200).forEach(function(r){
      var d = document.createElement('div'); d.className = 'qld-it'; d.tabIndex = 0;
      d.innerHTML = '<div class="qld-h"><b>' + escapeHtml(r.empresa || 'Sem nome') + '</b><span>' + escapeHtml(vn(r.vendedor) || '') + ' · ' + escapeHtml(r.status || 'Rascunho') + (r.etapa ? ' · ' + escapeHtml(r.etapa) : '') + (r.classificacao ? ' · ' + escapeHtml(r.classificacao) : '') + '</span></div>' +
        '<div class="qld-ac">' + (r.contato ? escapeHtml(r.contato) + ' · ' : '') + (r.proxima_contato ? 'próx. contato ' + escapeHtml(r.proxima_contato) : 'sem próximo contato') + (dgVal(r) ? ' · ' + brl(dgVal(r)) : '') + '</div>';
      var abre = async function(){
        var f = await sb.from('leads').select('*').eq('id', r.id).maybeSingle();
        if (f.data) { hideModal($('drillModal')); openLead(f.data); }
      };
      d.addEventListener('click', abre); d.addEventListener('keydown', function(e){ if (e.key === 'Enter') abre(); });
      box.appendChild(d);
    });
    if (lista.length > 200) { var m = document.createElement('p'); m.className = 'side-note'; m.textContent = 'Mostrando 200 de ' + lista.length + '.'; box.appendChild(m); }
    showModal($('drillModal'));
  }
  $('drillCsvBtn').addEventListener('click', function(){
    var l = [['Empresa', 'Contato', 'Vendedor', 'Status', 'Etapa', 'Classificação', 'Próximo contato', 'Valor (R$)']];
    drillAtual.lista.forEach(function(r){ l.push([r.empresa, r.contato, vn(r.vendedor), r.status, r.etapa, r.classificacao, r.proxima_contato, dgVal(r) || '']); });
    baixaCsv('leads', l);
  });
  $('closeDrillBtn').addEventListener('click', function(){ hideModal($('drillModal')); });
  function dgVal(r){ return Number(r.valor_oportunidade) || 0; }
  function dgSemana(d){ var x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  // Adoção: uso por vendedor no período (criados, movimentados, disciplina de agenda e última atividade).
  function dgAdocao(rows){
    var card = $('dashAdocaoCard'); if (!card) return;
    card.classList.toggle('hidden', !isGestor); if (!isGestor) return;
    var m = {};
    rows.forEach(function(r){
      var v = r.vendedor || '—', o = m[v] = m[v] || { cri:0, mov:0, ab:0, comProx:0, ult:0 };
      o.cri++;
      var cr = new Date(r.created_at).getTime(), up = new Date(r.updated_at || r.created_at).getTime();
      if (up - cr > 60000) o.mov++;
      if (dgAberta(r)) { o.ab++; if (r.proxima_contato) o.comProx++; }
      if (up > o.ult) o.ult = up;
    });
    var tb = $('dashAdocao').querySelector('tbody'); tb.innerHTML = '';
    var nomes = Object.keys(m).sort(function(a, b){ return m[b].ult - m[a].ult; });
    nomes.forEach(function(v){
      var o = m[v], dias = o.ult ? Math.floor((Date.now() - o.ult) / 86400000) : null, tr = document.createElement('tr');
      var ult = dias == null ? '—' : (dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : 'há ' + dias + ' dias');
      var pct = o.ab ? Math.round(o.comProx / o.ab * 100) + '%' : '—';
      [vn(v), o.cri, o.mov, pct, ult].forEach(function(c, i){
        var td = document.createElement('td'); td.textContent = c;
        if (i === 4 && dias != null && dias > 7) { td.style.color = 'var(--bad)'; td.style.fontWeight = '700'; }
        if (i === 3 && o.ab && o.comProx / o.ab < 0.7) td.style.color = 'var(--bad)';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    if (!nomes.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 5; c0.textContent = 'Sem leads no período.'; t0.appendChild(c0); tb.appendChild(t0); }
  }
  function dgRotulos(id){
    var t = $(id); if (!t) return;
    var th = [].map.call(t.querySelectorAll('thead th'), function(x){ return x.textContent; });
    t.querySelectorAll('tbody tr').forEach(function(tr){ [].forEach.call(tr.children, function(td, i){ if (th[i] && !td.colSpan || td.colSpan === 1) td.setAttribute('data-l', th[i] || ''); }); });
  }
  function renderDashGestor(rows, ctx){
    try { renderDashGestor0(rows, ctx); } finally { dgRotulos('dashAdocao'); dgRotulos('dashDisc'); }
  }
  function renderDashGestor0(rows, ctx){
    try { dgAdocao(rows); } catch (e) { console.error(e); }
    var hoje = new Date(); hoje.setHours(0,0,0,0);
    var abertas = rows.filter(dgAberta);
    var ganhas = rows.filter(function(r){ return r.status === 'Ganha'; });
    var perdidas = rows.filter(function(r){ return r.status === 'Perdida'; });
    var soma = function(a){ return a.reduce(function(t, r){ return t + dgVal(r); }, 0); };
    var comValor = ganhas.filter(function(r){ return dgVal(r) > 0; });
    var kp = $('dashKpis');
    kp.appendChild(kpi(brl(soma(abertas)), 'pipeline aberto', null, false, 'Soma do valor das oportunidades em aberto', dgAberta));
    kp.appendChild(kpi(brl(soma(ganhas)), 'ganho no período', ctx && ctx.anterior ? pctDelta(soma(ganhas), ctx.anterior.ganhoValor) : null, false, null, function(r){ return r.status === 'Ganha'; }));
    kp.appendChild(kpi(comValor.length ? brl(soma(comValor) / comValor.length) : '—', 'ticket médio', null, false, 'Valor médio das oportunidades ganhas', function(r){ return r.status === 'Ganha' && dgVal(r) > 0; }));

    // Alertas
    var atrasadas = abertas.filter(function(r){ return r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; });
    var semContato = abertas.filter(function(r){ return !r.proxima_contato; });
    var aSemContato = semContato.filter(function(r){ return r.classificacao === 'A'; });
    var parados = abertas.filter(function(r){ return (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; });
    var al = [];
    if (aSemContato.length) al.push(['bad', aSemContato.length + ' lead(s) A (qualificados) em aberto sem próximo contato agendado. Priorize.', function(r){ return dgAberta(r) && !r.proxima_contato && r.classificacao === 'A'; }]);
    if (atrasadas.length) al.push(['bad', atrasadas.length + ' follow-up(s) atrasado(s). Veja a aba Hoje.', function(r){ return dgAberta(r) && r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; }]);
    if (semContato.length - aSemContato.length > 0) al.push(['warn', (semContato.length - aSemContato.length) + ' lead(s) aberto(s) sem próximo contato.', function(r){ return dgAberta(r) && !r.proxima_contato && r.classificacao !== 'A'; }]);
    if (parados.length) al.push(['warn', parados.length + ' lead(s) aberto(s) sem atualização há mais de 14 dias (' + brl(soma(parados)) + ' parados).', function(r){ return dgAberta(r) && (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; }]);
    var fech = ganhas.length + perdidas.length;
    if (fech >= 5) {
      var wr = Math.round(ganhas.length / fech * 100);
      al.push(['info', 'Taxa de ganho do período: ' + wr + '% (' + ganhas.length + ' ganhas de ' + fech + ' fechadas).', dgFech]);
    }
    var grp = function(chave){ var m = {}; rows.forEach(function(r){ if (r.status !== 'Ganha' && r.status !== 'Perdida') return; var k = r[chave]; if (!k) return; (m[k] = m[k] || { g:0, t:0 }).t++; if (r.status === 'Ganha') m[k].g++; }); return m; };
    [['canal', 'canal de origem'], ['segmento', 'segmento']].forEach(function(p){
      var m = grp(p[0]), ks = Object.keys(m).filter(function(k){ return m[k].t >= 3; });
      if (ks.length >= 2) {
        ks.sort(function(a, b){ return m[b].g / m[b].t - m[a].g / m[a].t; });
        var b = ks[0], w = ks[ks.length - 1];
        al.push(['info', 'Melhor ' + p[1] + ': ' + b + ' (' + Math.round(m[b].g / m[b].t * 100) + '% de ganho). Pior: ' + w + ' (' + Math.round(m[w].g / m[w].t * 100) + '%).', function(r){ return dgFech(r) && (r[p[0]] === b || r[p[0]] === w); }]);
      }
    });
    var perd = rows.filter(function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda; });
    if (perd.length >= 5) {
      var mt = {}; perd.forEach(function(r){ mt[r.motivo_perda] = (mt[r.motivo_perda] || 0) + 1; });
      var top = Object.keys(mt).sort(function(a, b){ return mt[b] - mt[a]; })[0];
      al.push(['info', 'Principal motivo de perda: ' + top + ' (' + Math.round(mt[top] / perd.length * 100) + '% das perdas).' + (top === 'Gap de produto' ? ' Leve ao produto.' : ''), function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && r.motivo_perda === top; }]);
    }
    var box = $('dashInsights');
    box.innerHTML = '';
    if (!al.length) { box.textContent = 'Sem alertas no período.'; }
    al.forEach(function(a){ var d = document.createElement('div'); d.className = 'dg-al ' + a[0]; d.textContent = a[1]; if (a[2]) { d.classList.add('clk'); d.tabIndex = 0; d.setAttribute('role', 'button'); d.title = 'Clique para ver os leads'; d.addEventListener('click', function(){ dashDrill(a[1], a[2]); }); d.addEventListener('keydown', function(e){ if (e.key === 'Enter') dashDrill(a[1], a[2]); }); } box.appendChild(d); });

    // Funil de oportunidades abertas por etapa
    var fun = ETAPAS.map(function(e){ var l = abertas.filter(function(r){ return r.etapa === e; }); return { e:e, n:l.length, v:soma(l) }; });
    var semEt = abertas.filter(function(r){ return ETAPAS.indexOf(r.etapa) < 0; });
    if (semEt.length) fun.unshift({ e:'Sem etapa', n:semEt.length, v:soma(semEt) });
    renderBars($('dashFunil'), fun.filter(function(x){ return x.n; }).map(function(x){ return { label:x.e + ' — ' + brl(x.v), titulo:'Etapa: ' + x.e, value:x.n, pred:function(r){ return dgAberta(r) && (x.e === 'Sem etapa' ? ETAPAS.indexOf(r.etapa) < 0 : r.etapa === x.e); } }; }));

    // Evolução semanal (12 semanas)
    var sem = [], ini = dgSemana(hoje); ini.setDate(ini.getDate() - 11 * 7);
    for (var i = 0; i < 12; i++) { var d0 = new Date(ini); d0.setDate(d0.getDate() + i * 7); sem.push({ t:d0.getTime(), novas:0, ganhas:0 }); }
    var pos = function(dt){ var w = dgSemana(dt).getTime(); for (var j = 0; j < sem.length; j++) if (sem[j].t === w) return sem[j]; return null; };
    rows.forEach(function(r){ var s = pos(r.created_at); if (s) s.novas++; if (r.status === 'Ganha') { var g = pos(r.updated_at); if (g) g.ganhas++; } });
    var fmt = function(t){ var d = new Date(t); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
    renderBars($('dashSemana'), sem.map(function(s){ return { label:fmt(s.t) + ' · ' + s.ganhas + ' ganha(s)', titulo:'Leads criados na semana de ' + fmt(s.t), value:s.novas, pred:function(r){ return dgSemana(r.created_at).getTime() === s.t; } }; }));
    (function(){
      var box = $('dashSemana'), rows = box.querySelectorAll('.bar-row'), old = $('dashSemanaMais'); if (old) old.remove();
      if (rows.length <= 4) return;
      var aberto = false, b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.id = 'dashSemanaMais'; b.style.marginTop = '8px';
      function ap(){ rows.forEach(function(r, i){ r.classList.toggle('hidden', !aberto && i < rows.length - 4); }); b.textContent = aberto ? 'Ver só as últimas 4' : 'Ver as ' + rows.length + ' semanas'; b.setAttribute('aria-expanded', String(aberto)); }
      b.addEventListener('click', function(){ aberto = !aberto; ap(); });
      ap(); box.appendChild(b);
    })();

    // Idade do pipeline aberto
    var faixas = [['0 a 7 dias', 0, 7], ['8 a 14 dias', 8, 14], ['15 a 30 dias', 15, 30], ['31 a 60 dias', 31, 60], ['Mais de 60 dias', 61, 99999]];
    var idade = function(r){ return Math.floor((Date.now() - new Date(r.created_at)) / 86400000); };
    renderBars($('dashAging'), faixas.map(function(f){
      var l = abertas.filter(function(r){ var d = idade(r); return d >= f[1] && d <= f[2]; });
      return { label: f[0] + ' — ' + brl(soma(l)), titulo: 'Abertas: ' + f[0], value: l.length, cls: f[1] > 30 ? 'C' : '', pred: function(r){ var d = idade(r); return dgAberta(r) && d >= f[1] && d <= f[2]; } };
    }).filter(function(x){ return x.value; }));
    // Perdas por segmento e por vendedor
    var perd2 = rows.filter(function(r){ return r.status === 'Perdida' || r.status === 'Descartada'; });
    var agrupa = function(chave, nome){
      var m = {}; perd2.forEach(function(r){ var k = r[chave] || 'Não informado'; (m[k] = m[k] || []).push(r); });
      return Object.keys(m).sort(function(a, b){ return m[b].length - m[a].length; }).map(function(k){
        return { label: nome(k) + ' — ' + brl(soma(m[k])), titulo: 'Perdas · ' + nome(k), value: m[k].length, cls: 'C', pred: function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && (r[chave] || 'Não informado') === k; } };
      });
    };
    renderBars($('dashPerdaSeg'), agrupa('segmento', function(k){ return k; }));
    var pv = $('dashPerdaVendCard'); if (pv) { pv.classList.toggle('hidden', !isGestor); if (isGestor) renderBars($('dashPerdaVend'), agrupa('vendedor', vn)); }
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
          var preds = [null,
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && !r.proxima_contato; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && r.proxima_contato && new Date(r.proxima_contato + 'T00:00:00') < hoje; },
            function(r){ return dgAberta(r) && (r.vendedor || '—') === v && (Date.now() - new Date(r.updated_at || r.created_at)) / 86400000 > 14; }];
          var nomes = ['', 'abertas', 'sem próximo contato', 'follow-up atrasado', 'paradas há +14 dias'];
          [vn(v), o.n, o.sem, o.atr, o.par, brl(o.val)].forEach(function(c, idx){
            var td = document.createElement('td'); td.textContent = c; if ((idx === 2 || idx === 3 || idx === 4) && c > 0) td.style.color = 'var(--bad)';
            if (preds[idx] && c > 0) { td.classList.add('clk'); td.title = 'Ver os leads'; td.addEventListener('click', function(){ dashDrill(vn(v) + ' · ' + nomes[idx], preds[idx]); }); }
            tr.appendChild(td);
          });
          tb.appendChild(tr);
        });
        if (!tb.children.length) { var t0 = document.createElement('tr'), c0 = document.createElement('td'); c0.colSpan = 6; c0.textContent = 'Sem leads abertos.'; t0.appendChild(c0); tb.appendChild(t0); }
      }
    }
  }
  // ---- Utilidades puras (testadas em tests/utils.test.mjs)
  function validaCnpj(v){
    var d = String(v || '').replace(/\D/g, '');
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    var calc = function(n){
      var soma = 0, pos = n - 7;
      for (var i = n; i >= 1; i--) { soma += parseInt(d.charAt(n - i), 10) * pos--; if (pos < 2) pos = 9; }
      var r = soma % 11; return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === parseInt(d.charAt(12), 10) && calc(13) === parseInt(d.charAt(13), 10);
  }
  function formataCnpj(v){
    var d = String(v || '').replace(/\D/g, '').slice(0, 14);
    return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d;
  }
  function normalizaTelefone(v){
    var d = String(v || '').replace(/\D/g, '');
    if (d.length === 10 || d.length === 11) d = '55' + d;
    return (d.length === 12 || d.length === 13) && d.indexOf('55') === 0 ? d : '';
  }
  var MODELOS_MSG = {
    'Primeiro contato': '{saudacao} Aqui é {vendedor}, da {marca}. Conversamos sobre o sistema de gestão para a {empresa}. Posso te ligar hoje para entender melhor a operação? Qual o melhor horário?',
    'Diagnóstico': '{saudacao} Aqui é {vendedor}, da {marca}. Gostaria de agendar uma conversa de cerca de 30 minutos para entender o cenário atual da {empresa}, as principais dificuldades e prioridades da operação. Qual o melhor dia e horário para você?',
    'Demonstração': '{saudacao} Tudo bem? Aqui é {vendedor}, da {marca}. Gostaria de agendar a demonstração do sistema para a {empresa}. Tenho horários nesta semana — qual funciona melhor para você e para quem participa da decisão?',
    'Negociação': '{saudacao} Passando para saber o que achou da demonstração e se ficou alguma dúvida para a {empresa}. Posso ajustar a proposta conforme o que for prioridade para vocês?',
    'Proposta enviada': '{saudacao} Enviei a proposta para a {empresa}. Conseguiu avaliar? Posso te ligar em 10 minutos para tirar dúvidas e alinhar os próximos passos?',
    'Aguardando assinatura': '{saudacao} Tudo certo para a assinatura do contrato da {empresa}? Se precisar de qualquer ajuste ou apoio com o fluxo de assinatura, me avise que resolvo hoje.',
    '': '{saudacao} Aqui é {vendedor}, da {marca}. Retomando nossa conversa sobre o sistema para a {empresa}. Podemos falar esta semana?'
  };
  function montaMensagem(etapa, row, vendedor){
    var nome = String((row && row.contato) || '').trim().split(/\s+/)[0];
    var modelo = MODELOS_MSG[etapa] != null ? MODELOS_MSG[etapa] : MODELOS_MSG[''];
    return modelo.replace('{saudacao}', nome ? 'Olá, ' + nome + '!' : 'Olá!')
      .replace('{marca}', typeof marcaDaEmpresa === 'function' ? marcaDaEmpresa() : 'Systêxtil').replace('{vendedor}', vendedor || 'seu consultor').replace('{empresa}', (row && row.empresa) || 'sua empresa');
  }

  var msgRow = null;
  function atualizaMsgLinks(){
    var txt = $('msgTexto').value, tel = normalizaTelefone(msgRow.contato_telefone), mail = (msgRow.contato_email || '').trim();
    var w = $('msgWhats'), e = $('msgEmail'), l = $('msgLigar');
    w.classList.toggle('hidden', !tel); l.classList.toggle('hidden', !tel); e.classList.toggle('hidden', !mail);
    if (tel) { w.href = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(txt); l.href = 'tel:+' + tel; }
    if (mail) e.href = 'mailto:' + encodeURIComponent(mail).replace(/%40/g, '@') + '?subject=' + encodeURIComponent('Systêxtil — ' + (msgRow.empresa || '')) + '&body=' + encodeURIComponent(txt);
    $('msgAviso').textContent = (!tel && !mail) ? 'Este lead não tem telefone válido nem e-mail; use Copiar.' : (!tel && msgRow.contato_telefone ? 'Telefone fora do padrão (DDD + número); WhatsApp e Ligar indisponíveis.' : '');
  }
  function openMensagem(row){
    msgRow = row;
    var sel = $('msgEtapa'); sel.innerHTML = '';
    Object.keys(MODELOS_MSG).forEach(function(k){ var o = document.createElement('option'); o.value = k; o.textContent = k || 'Geral (sem etapa)'; sel.appendChild(o); });
    sel.value = MODELOS_MSG[row.etapa || ''] != null ? (row.etapa || '') : '';
    $('msgContato').textContent = (row.empresa || 'Sem nome') + (row.contato ? ' · ' + row.contato : '');
    $('msgTexto').value = montaMensagem(sel.value, row, nomeApp());
    atualizaMsgLinks();
    showModal($('msgModal'));
  }
  $('msgEtapa').addEventListener('change', function(){ $('msgTexto').value = montaMensagem(this.value, msgRow, nomeApp()); atualizaMsgLinks(); });
  // Preenchimento automático por CNPJ (BrasilAPI) e CEP (ViaCEP): dados públicos; só preenche campos vazios.
  function setSeVazio(id, v){ var el = $(id); if (el && v && !String(el.value).trim()) { el.value = v; } }
  function titulo(s){ return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function(m){ return m.toUpperCase(); }); }
  function formataCep(v){ var d = String(v || '').replace(/\D/g, '').slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
  async function buscaCnpj(){
    var dig = $('f-cnpj').value.replace(/\D/g, ''), st = $('cnpjStatus');
    if (!validaCnpj(dig)) { st.textContent = 'Informe um CNPJ válido para buscar os dados.'; return; }
    st.textContent = 'Buscando dados do CNPJ...';
    try {
      var r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + dig);
      if (!r.ok) { st.textContent = r.status === 404 ? 'CNPJ não encontrado na base pública.' : 'Não foi possível consultar o CNPJ agora.'; return; }
      var d = await r.json();
      setSeVazio('f-empresa', titulo(d.nome_fantasia || d.razao_social));
      setSeVazio('f-cidade', titulo(d.municipio));
      if (d.uf && !$('f-uf').value) $('f-uf').value = d.uf;
      setSeVazio('f-cep', formataCep(d.cep));
      setSeVazio('f-endereco', [titulo([d.descricao_tipo_de_logradouro, d.logradouro].filter(Boolean).join(' ')), d.numero, titulo(d.bairro)].filter(Boolean).join(', '));
      setSeVazio('f-contato-telefone', (d.ddd_telefone_1 || '').trim());
      setSeVazio('f-contato-email', (d.email || '').toLowerCase());
      setSeVazio('f-segmento', normSegmento(d.cnae_fiscal_descricao || ''));
      st.textContent = 'Dados preenchidos pelo CNPJ' + (d.descricao_situacao_cadastral && d.descricao_situacao_cadastral !== 'ATIVA' ? ' — atenção: situação ' + d.descricao_situacao_cadastral : '') + '. Campos já preenchidos foram mantidos.';
      isDirty = true;
    } catch(e) { console.error(e); st.textContent = 'Não foi possível consultar o CNPJ agora.'; }
  }
  async function buscaCep(){
    var dig = $('f-cep').value.replace(/\D/g, ''), st = $('cnpjStatus');
    if (dig.length !== 8) return;
    st.textContent = 'Buscando endereço pelo CEP...';
    try {
      var r = await fetch('https://viacep.com.br/ws/' + dig + '/json/');
      var d = await r.json();
      if (!r.ok || d.erro) { st.textContent = 'CEP não encontrado.'; return; }
      var end = [d.logradouro, d.bairro].filter(Boolean).join(', ');
      if (end) $('f-endereco').value = end;
      if (d.localidade) $('f-cidade').value = d.localidade;
      if (d.uf) $('f-uf').value = d.uf;
      st.textContent = 'Endereço preenchido pelo CEP. Complete o número no campo Endereço.'; isDirty = true;
    } catch(e) { console.error(e); st.textContent = 'Não foi possível consultar o CEP agora.'; }
  }
  $('cnpjBuscaBtn').addEventListener('click', buscaCnpj);
  $('f-cnpj').addEventListener('blur', function(){ if (validaCnpj(this.value.replace(/\D/g, '')) && !$('f-empresa').value.trim()) buscaCnpj(); });
  $('f-cep').addEventListener('input', function(){ this.value = formataCep(this.value); if (this.value.replace(/\D/g, '').length === 8) buscaCep(); });

  $('f-cnpj').addEventListener('blur', function(){ this.value = formataCnpj(this.value); });
  function mascaraCnpj(v){
    var d = String(v || '').replace(/\D/g, '').slice(0, 14), o = '';
    for (var i = 0; i < d.length; i++) { if (i === 2 || i === 5) o += '.'; else if (i === 8) o += '/'; else if (i === 12) o += '-'; o += d[i]; }
    return o;
  }
  $('f-cnpj').addEventListener('input', function(){ var m = mascaraCnpj(this.value); if (m !== this.value) this.value = m; });
  $('msgTexto').addEventListener('input', atualizaMsgLinks);
  $('msgFechar').addEventListener('click', function(){ hideModal($('msgModal')); });
  $('msgModal').addEventListener('click', function(e){ if (e.target === this) hideModal(this); });
  $('msgCopiar').addEventListener('click', async function(){
    try { await navigator.clipboard.writeText($('msgTexto').value); $('msgAviso').textContent = 'Mensagem copiada.'; }
    catch (e) { $('msgTexto').select(); $('msgAviso').textContent = 'Selecione e copie manualmente (Ctrl+C).'; }
  });
  $('msgBtn').addEventListener('click', function(){ if (currentRow) openMensagem(currentRow); });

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
  var comRankRows = [];
  function tornaClicavel(el, titulo, pred, fonte){
    el.classList.add('clk'); el.tabIndex = 0; el.setAttribute('role', 'button'); el.title = 'Ver os leads';
    var abre = function(){ dashDrill(titulo, pred, fonte); };
    el.addEventListener('click', abre);
    el.addEventListener('keydown', function(ev){ if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abre(); } });
  }
  async function renderFunil(rows){
    var el = $('comFunil'); if (!el) return;
    var r = await sb.from('lead_etapa_hist').select('lead_id,etapa').limit(5000);
    el.innerHTML = '';
    var maxIdx = {};
    if (!r.error) (r.data || []).forEach(function(x){ var i = ETAPAS.indexOf(x.etapa); if (i >= 0 && !(maxIdx[x.lead_id] >= i)) maxIdx[x.lead_id] = i; });
    var etapas = ETAPAS.concat(['Ganha']), cont = etapas.map(function(){ return 0; }), grp = etapas.map(function(){ return []; });
    rows.forEach(function(l){
      var i = l.status === 'Ganha' ? etapas.length - 1 : ETAPAS.indexOf(l.etapa);
      if (maxIdx[l.id] != null && maxIdx[l.id] + 1 > i) i = maxIdx[l.id] + 1;
      if (i < 0) return;
      for (var k = 0; k <= i && k < etapas.length; k++) { cont[k]++; grp[k].push(l); }
    });
    if (!cont[0]) { el.innerHTML = '<p class="side-note">Sem dados no período.</p>'; return; }
    etapas.forEach(function(e, k){
      var row = document.createElement('div'); row.className = 'bar-row funil';
      row.innerHTML = '<span class="bar-label"></span><div class="bar-track"><div class="bar-fill"></div></div><span class="bar-val"></span>';
      row.children[0].textContent = e;
      row.children[1].firstChild.style.width = Math.max(2, cont[k] / cont[0] * 100) + '%';
      row.children[2].innerHTML = '<b>' + cont[k] + '</b>' + (k ? '<small>' + (cont[k - 1] ? Math.round(cont[k] / cont[k - 1] * 100) : 0) + '%</small>' : '');
      if (cont[k]) { row.classList.add('clk'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Ver os leads'; var abre = function(){ dashDrill('Chegaram a ' + e, function(){ return true; }, grp[k]); }; row.addEventListener('click', abre); row.addEventListener('keydown', function(ev){ if (ev.key === 'Enter') abre(); }); }
      el.appendChild(row);
    });
  }
  async function renderTempoEtapa(fonte){
    var ids = fonte.map(function(r){ return r.id; });
    var el = $('comTempoEtapa'); if (!el) return;
    var r = await sb.from('lead_etapa_hist').select('lead_id,etapa,dias').limit(5000);
    el.innerHTML = '';
    if (r.error) { el.innerHTML = '<p class="side-note">Disponível após rodar migration_etapa_hist.sql.</p>'; return; }
    var set = {}; ids.forEach(function(i){ set[i] = 1; });
    var soma = {}, n = {}, quem = {};
    (r.data || []).forEach(function(x){ if (!set[x.lead_id]) return; (quem[x.etapa] = quem[x.etapa] || {})[x.lead_id] = 1; soma[x.etapa] = (soma[x.etapa] || 0) + Number(x.dias); n[x.etapa] = (n[x.etapa] || 0) + 1; });
    var itens = ETAPAS.filter(function(e){ return n[e]; }).map(function(e){ return { label: e, value: Math.round(soma[e] / n[e] * 10) / 10, suffix: ' d', n: n[e] }; });
    if (!itens.length) { el.innerHTML = '<p class="side-note">Ainda sem dados: aparecem conforme os leads avançam de etapa.</p>'; return; }
    var max = Math.max.apply(null, itens.map(function(i){ return i.value; })) || 1;
    itens.forEach(function(i){
      var row = document.createElement('div'); row.className = 'bar-row';
      row.innerHTML = '<span class="bar-label"></span><div class="bar-track"><div class="bar-fill"></div></div><span class="bar-val"></span>';
      row.children[0].textContent = i.label;
      row.children[1].firstChild.style.width = Math.max(2, i.value / max * 100) + '%';
      row.children[2].textContent = i.value + ' d';
      tornaClicavel(row, 'Passaram por ' + i.label, function(l){ return quem[i.label] && quem[i.label][l.id]; }, fonte); row.title = i.n + ' passagem(ns) · clique para ver os leads';
      el.appendChild(row);
    });
  }
  function renderRanking(rows){
    var card = $('comRankCard'); card.classList.toggle('hidden', !isGestor); if (!isGestor) return;
    var por = {};
    rows.forEach(function(r){
      var v = r.vendedor || '—'; var o = por[v] = por[v] || { n:0, abertas:0, valorAberto:0, ganhas:0, perdidas:0, valorGanho:0, ciclos:[] };
      o.n++;
      if (r.status === 'Ganha') { o.ganhas++; o.valorGanho += valorDe(r); o.ciclos.push((new Date(r.updated_at || r.created_at) - new Date(r.created_at)) / 86400000); }
      else if (r.status === 'Perdida') o.perdidas++;
      else if (r.status !== 'Descartada') { o.abertas++; o.valorAberto += valorDe(r); }
    });
    var lista = Object.keys(por).map(function(k){
      var o = por[k]; o.nome = k; var f = o.ganhas + o.perdidas;
      o.taxa = f ? Math.round(o.ganhas / f * 100) : null;
      o.ciclo = o.ciclos.length ? Math.round(o.ciclos.reduce(function(a, b){ return a + b; }, 0) / o.ciclos.length) : null;
      return o;
    }).sort(function(a, b){ return b.valorGanho - a.valorGanho || b.n - a.n; });
    var wrap = $('comRanking');
    if (!lista.length) { wrap.innerHTML = '<p class="side-note">Sem leads no período.</p>'; return; }
    var t = '<table class="tbl"><thead><tr><th>#</th><th>Vendedor</th><th>Leads</th><th>Em aberto</th><th>Valor em aberto</th><th>Ganhas</th><th>Valor ganho</th><th>Taxa de ganho</th><th>Ciclo médio</th></tr></thead><tbody>';
    lista.forEach(function(o, i){
      t += '<tr><td data-l="#">' + (i + 1) + '</td><td data-l="Vendedor"><b>' + escapeHtml(vn(o.nome)) + '</b></td><td data-l="Leads">' + o.n + '</td><td data-l="Em aberto">' + o.abertas +
        '</td><td data-l="Valor em aberto">' + escapeHtml(brl(o.valorAberto)) + '</td><td data-l="Ganhas">' + o.ganhas + '</td><td data-l="Valor ganho">' + escapeHtml(brl(o.valorGanho)) +
        '</td><td data-l="Taxa de ganho">' + (o.taxa == null ? '—' : o.taxa + '%') + '</td><td data-l="Ciclo médio">' + (o.ciclo == null ? '—' : o.ciclo + ' d') + '</td></tr>';
    });
    wrap.innerHTML = t + '</tbody></table>';
    comRankRows = rows;
    wrap.querySelectorAll('tbody tr').forEach(function(tr, i){ var o = lista[i]; tr.classList.add('clk'); tr.title = 'Ver os leads de ' + vn(o.nome); tr.addEventListener('click', function(){ dashDrill('Leads de ' + vn(o.nome), function(l){ return (l.vendedor || '—') === o.nome; }, comRankRows); }); });
  }
  async function loadCom(){
    var st = $('comStatus'); st.textContent = 'Carregando...';
    var probP = loadProb();
    var res = await sb.from('leads').select('*').is('deleted_at', null).order('created_at', { ascending:false }).limit(5000);
    await probP;
    if (res.error) { console.error(res.error); st.textContent = 'Não foi possível carregar o dashboard agora.'; return; }
    st.textContent = '';
    var all = res.data || [], allRaw = all;
    if (isGestor) {
      var vs = $('com-vendedor'), cur = vs.value;
      var nomes = Array.from(new Set(all.map(function(r){ return r.vendedor; }).filter(Boolean))).sort();
      vs.innerHTML = '<option value="">Todos</option>';
      nomes.forEach(function(n){ var o = document.createElement('option'); o.value = n; o.textContent = vn(n); vs.appendChild(o); });
      vs.value = nomes.indexOf(cur) >= 0 ? cur : '';
    }
    $('comVendWrap').classList.toggle('hidden', !isGestor);
    var fv = isGestor ? $('com-vendedor').value : '', fe = $('com-etapa').value;
    all = all.filter(function(r){ return (!fv || r.vendedor === fv) && (!fe || r.etapa === fe); });
    var dias = parseInt($('com-periodo').value, 10);
    var hojeD = new Date(); hojeD.setHours(0,0,0,0);
    var hoje = isoDay(hojeD);
    var corte = isNaN(dias) ? null : new Date(hojeD.getTime() - dias * 86400000);
    var noPeriodo = all.filter(function(r){ return !corte || new Date(r.created_at) >= corte; });
    renderRanking(noPeriodo);
    renderFunil(noPeriodo);
    var FECHADOS = ['Ganha','Perdida','Descartada'];
    var abertas = all.filter(function(r){ return FECHADOS.indexOf(r.status) < 0; });
    lastComAbertas = abertas;
    renderPrevisao(abertas);
    renderMeta(allRaw);
    renderTempoEtapa(all);
    var diasSem = function(r){ return Math.max(0, Math.floor((hojeD - new Date(r.updated_at || r.created_at)) / 86400000)); };
    var atrasada = function(r){ return r.proxima_contato && r.proxima_contato < hoje; };
    var riscos = abertas.filter(function(r){ return r.risco_motivo || atrasada(r); });
    var follow = abertas.filter(function(r){ return atrasada(r) || r.proxima_contato === hoje || r.status === 'Aguardando retorno cliente'; })
      .sort(function(a, b){ return diasSem(b) - diasSem(a); });

    var qual = noPeriodo.filter(function(r){ return r.classificacao === 'A'; }).length;
    var ganhas = noPeriodo.filter(function(r){ return r.status === 'Ganha'; }).length;
    var perdidas = noPeriodo.filter(function(r){ return r.status === 'Perdida'; }).length;
    var pct = function(n, d){ return d ? Math.round(n / d * 100) + '%' : '—'; };
    var kpis = [
      [noPeriodo.length, 'Leads no período', function(){ return true; }, noPeriodo],
      [pct(qual, noPeriodo.length), '% qualificadas (A)', function(r){ return r.classificacao === 'A'; }, noPeriodo],
      [pct(ganhas, ganhas + perdidas), 'Taxa de ganho (Ganha/Perdida)', function(r){ return r.status === 'Ganha' || r.status === 'Perdida'; }, noPeriodo],
      [riscos.length, 'Follow-ups em risco', function(){ return true; }, riscos],
      [brl(abertas.reduce(function(a, r){ return a + (Number(r.valor_oportunidade) || 0); }, 0)), 'Valor em aberto (pipeline)', function(){ return true; }, abertas],
      [brl(abertas.reduce(function(a, r){ return a + valorDe(r) * (Number(probEtapa[r.etapa]) || 0) / 100; }, 0)), 'Previsão ponderada', function(r){ return valorDe(r) * (Number(probEtapa[r.etapa]) || 0) > 0; }, abertas]
    ];
    var kEl = $('comKpis'); kEl.innerHTML = '';
    kpis.forEach(function(k){
      var d = document.createElement('div'); d.className = 'kpi';
      d.innerHTML = '<b>' + escapeHtml(String(k[0])) + '</b><span>' + escapeHtml(k[1]) + '</span>';
      if (k[2]) tornaClicavel(d, k[1], k[2], k[3]);
      kEl.appendChild(d);
    });

    // pipeline
    var pw = $('comPipeline'); pw.innerHTML = '';
    var tbl = document.createElement('table'); tbl.className = 'tbl';
    tbl.innerHTML = '<thead><tr><th>Empresa</th><th>Vendedor</th><th>Próximo passo</th><th>Próx. contato</th><th>Valor</th><th>Na etapa</th></tr></thead>';
    var tb = document.createElement('tbody'), vazias = [];
    ETAPAS.concat(['']).forEach(function(et){
      var items = abertas.filter(function(r){ return (r.etapa || '') === et; });
      if (!items.length && et === '') return;
      if (!items.length) { vazias.push(et); return; }
      var g = document.createElement('tr'); g.className = 'grp';
      var soma = items.reduce(function(a, r){ return a + (Number(r.valor_oportunidade) || 0); }, 0);
      g.innerHTML = '<td colspan="6">' + escapeHtml(et || 'Sem etapa definida') + ' (' + items.length + ')' + (soma ? ' · ' + escapeHtml(brl(soma)) : '') + '</td>';
      tb.appendChild(g);
      items.forEach(function(r){
        var tr = document.createElement('tr'); tr.className = 'row-click'; tr.tabIndex = 0;
        tr.innerHTML = '<td data-l="Empresa">' + escapeHtml(r.empresa || 'Sem nome') + '</td><td data-l="Vendedor">' + escapeHtml(vn(r.vendedor) || '—') + '</td><td data-l="Próximo passo">' +
          escapeHtml(r.proximo_passo || '—') + '</td><td data-l="Próx. contato">' + escapeHtml(r.proxima_contato ? fmtDay(r.proxima_contato) : '—') + '</td><td data-l="Valor">' + escapeHtml(r.valor_oportunidade ? brl(r.valor_oportunidade) : '—') + '</td><td data-l="Na etapa">' + (r.etapa ? escapeHtml((diasEtapa(r) >= 14 ? '⚠ ' : '') + diasEtapa(r) + ' d') : '—') + '</td>';
        tr.addEventListener('click', function(){ openLead(r); });
        tr.addEventListener('keydown', function(e){ if (e.key === 'Enter') openLead(r); });
        tb.appendChild(tr);
      });
    });
    if (vazias.length) { var gv = document.createElement('tr'); gv.className = 'grp vazio'; gv.innerHTML = '<td colspan="6">Sem leads em: ' + escapeHtml(vazias.join(', ')) + '</td>'; tb.appendChild(gv); }
    tbl.appendChild(tb); pw.appendChild(tbl);
    if (!abertas.length) pw.innerHTML = '<p class="side-note">Nenhum lead em aberto.</p>';

    comList($('comRiscos'), riscos, function(r){
      return { meta: r.risco_motivo || ('Contato atrasado desde ' + fmtDay(r.proxima_contato)), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhum risco registrado.');
    comList($('comFollow'), follow, function(r){
      return { alerta: diasSem(r) >= 7, meta: (diasSem(r) >= 7 ? '⚠ ' : '') + diasSem(r) + (diasSem(r) === 1 ? ' dia' : ' dias') + ' sem retorno' + (r.proxima_contato ? ' · próx. contato ' + fmtDay(r.proxima_contato) : '') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.status || 'Rascunho' };
    }, 'Nenhum follow-up pendente.', true);
    comList($('comPend'), abertas.filter(function(r){ return r.pendencia_interna; }), function(r){
      return { meta: r.pendencia_interna + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nenhuma pendência interna.');
    var fim = isoDay(new Date(hojeD.getTime() + 14 * 86400000));
    comList($('comAgenda'), abertas.filter(function(r){ return r.proxima_contato && r.proxima_contato >= hoje && r.proxima_contato <= fim; })
      .sort(function(a, b){ return a.proxima_contato < b.proxima_contato ? -1 : 1; }), function(r){
      return { meta: fmtDay(r.proxima_contato) + (r.proximo_passo ? ' · ' + r.proximo_passo : '') + (r.vendedor ? ' · ' + r.vendedor : ''), tag: r.etapa || r.status || 'Rascunho' };
    }, 'Nada agendado nos próximos 14 dias.');
  }
  $('com-periodo').addEventListener('change', loadCom);
  $('comExportBtn').addEventListener('click', function(){
    var cols = [['Empresa', function(r){ return r.empresa; }], ['Vendedor', function(r){ return r.vendedor; }], ['Etapa', function(r){ return r.etapa; }],
      ['Próximo passo', function(r){ return r.proximo_passo; }], ['Próximo contato', function(r){ return fmtDay(r.proxima_contato); }],
      ['Valor (R$)', function(r){ return r.valor_oportunidade != null ? Number(r.valor_oportunidade) : ''; }], ['Dias na etapa', function(r){ return r.etapa ? diasEtapa(r) : ''; }],
      ['Risco', function(r){ return r.risco_motivo; }], ['Pendência interna', function(r){ return r.pendencia_interna; }],
      ['Status', function(r){ return r.status; }], ['Classificação', function(r){ return r.classificacao_label; }]];
    var lines = [cols.map(function(c){ return csvCell(c[0]); }).join(';')];
    lastComAbertas.forEach(function(r){ lines.push(cols.map(function(c){ return csvCell(c[1](r)); }).join(';')); });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'pipeline-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });
  $('com-vendedor').addEventListener('change', loadCom);
  $('com-etapa').addEventListener('change', loadCom);

  var KANBAN_STATUSES = ['Rascunho','Em andamento','Aguardando retorno cliente','Em nutrição'];
  async function loadKanban(){
    var col = $('dashKanban');
    col.innerHTML = 'Carregando...';
    var res = await sb.from('leads').select('*').is('deleted_at', null).in('status', KANBAN_STATUSES)
      .order('created_at', { ascending:false }).limit(300);
    if (res.error) { console.error(res.error); col.textContent = 'Não foi possível carregar o funil agora.'; return; }
    var rows = res.data || [];
    col.innerHTML = '';
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    KANBAN_STATUSES.forEach(function(st){
      var colEl = document.createElement('div'); colEl.className = 'kanban-col';
      var h = document.createElement('h3'); h.textContent = st; colEl.appendChild(h);
      var items = rows.filter(function(r){ return (r.status || 'Rascunho') === st; });
      if (!items.length) {
        var vazio = document.createElement('div'); vazio.className = 'side-note'; vazio.style.margin = '0';
        vazio.textContent = 'Vazio'; colEl.appendChild(vazio);
      }
      items.forEach(function(row){
        var atrasado = false;
        if (row.proxima_contato) { atrasado = new Date(row.proxima_contato + 'T00:00:00') < hoje; }
        var card = document.createElement('div'); card.className = 'kanban-card' + (atrasado ? ' atrasado' : '');
        card.innerHTML =
          '<div class="kc-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div>' +
          '<div class="kc-meta' + (atrasado ? ' atrasado' : '') + '">' +
          escapeHtml(row.proxima_contato ? (atrasado ? 'Atrasado: ' : 'Contato: ') + fmtDay(row.proxima_contato) : (vn(row.vendedor) || '')) +
          '</div>';
        card.addEventListener('click', function(){ openLead(row); });
        colEl.appendChild(card);
      });
      col.appendChild(colEl);
    });
  }

  crits.forEach(function(c){
    document.querySelector('.crit[data-crit="'+c+'"]').addEventListener('change', computeAndRender);
  });
  $('flag-financeiro').addEventListener('change', computeAndRender);
  $('flag-aderencia').addEventListener('change', computeAndRender);

  $('newBtn').addEventListener('click', function(){ if (!confirmDiscard()) return; clearForm(); showView('cad'); setSaveStatus('Lead em branco pronto para um novo lead.'); });

  // Modo offline: leads novos ficam numa fila local e são enviadas quando o sinal volta.
  var FILA_KEY = 'filaOffline';
  function lerFila(){ try { return JSON.parse(localStorage.getItem(FILA_KEY) || '[]'); } catch(e) { return []; } }
  function gravaFila(f){ try { localStorage.setItem(FILA_KEY, JSON.stringify(f)); } catch(e) {} }
  function enfileira(rec){ var f = lerFila(); f.push(rec); gravaFila(f); }
  // Edição de lead existente feita sem conexão: mantém só a última por lead e guarda a data-base para detectar conflito.
  function enfileiraEdicao(id, record, base){
    var f = lerFila(), ant = null;
    f = f.filter(function(x){ if (x.tipo === 'update' && x.id === id) { ant = x; return false; } return true; });
    f.push({ tipo: 'update', id: id, record: record, base: ant ? ant.base : base });
    gravaFila(f);
    if (currentRow && currentRow.id === id) Object.keys(record).forEach(function(k){ currentRow[k] = record[k]; });
  }
  function ehErroRede(err){ return !err.code && !err.status && /fetch|network|failed|load/i.test(String(err.message || '')) || err.status === 0; }
  function atualizaOffline(){
    var bar = $('offlineBar'); if (!bar) return;
    var n = lerFila().length, off = navigator.onLine === false;
    bar.classList.toggle('hidden', !off && !n);
    bar.textContent = (off ? 'Sem conexão. ' : '') + (n ? n + ' alteração(ões) aguardando envio.' : 'Você pode preencher novos leads; eles serão enviados quando o sinal voltar.');
  }
  var enviando = false, filaRetry = null;
  async function enviaFila(){
    if (enviando || navigator.onLine === false) return;
    var f = lerFila(); if (!f.length) { atualizaOffline(); return; }
    enviando = true;
    if (!(await garanteSessao())) { enviando = false; return; }
    var restantes = [], enviadas = 0;
    for (var i = 0; i < f.length; i++) {
      var it = f[i], r;
      if (it.tipo === 'update') {
        var cur = await sb.from('leads').select('updated_at').eq('id', it.id).maybeSingle();
        if (cur.error) { restantes.push(it); continue; }
        if (cur.data && it.base && cur.data.updated_at && new Date(cur.data.updated_at) > new Date(it.base) &&
            !window.confirm('O lead "' + (it.record.empresa || '') + '" foi alterada por outra pessoa enquanto você estava offline. Sobrescrever com a sua edição?')) continue;
        r = await sb.from('leads').update(it.record).eq('id', it.id);
      } else {
        r = await sb.from('leads').insert(it);
      }
      if (r.error) restantes.push(it); else enviadas++;
    }
    gravaFila(restantes); enviando = false; atualizaOffline();
    if (restantes.length && !filaRetry) { filaRetry = setTimeout(function(){ filaRetry = null; enviaFila(); }, 30000); }
    if (enviadas) { setSaveStatus(enviadas + ' alteração(ões) guardada(s) offline foram enviadas.'); try { loadAgenda(); } catch(e) {} }
  }
  window.addEventListener('online', function(){ atualizaOffline(); enviaFila(); });
  window.addEventListener('offline', atualizaOffline);
  if ('serviceWorker' in navigator) { window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js').catch(function(){}); }); }

  // Campos obrigatórios por situação do lead (Rascunho exige só o nome da empresa).
  function camposFaltando(){
    var v = function(id){ return String($(id).value || '').trim(); };
    var st = $('f-status').value || 'Rascunho', f = [];
    if (st !== 'Rascunho') {
      if (!v('f-contato')) f.push(['f-contato', 'Contato']);
      if (!v('f-contato-telefone') && !v('f-contato-email')) f.push(['f-contato-telefone', 'Telefone ou e-mail']);
      if (!v('f-canal')) f.push(['f-canal', 'Canal de origem']);
    }
    if (st === 'Em andamento' || st === 'Aguardando retorno cliente') {
      if (!v('f-etapa')) f.push(['f-etapa', 'Etapa']);
      if (!v('f-proxima-contato')) f.push(['f-proxima-contato', 'Próximo contato (data)']);
      if (!v('f-proximo-passo')) f.push(['f-proximo-passo', 'Próximo passo']);
    }
    if (st === 'Em nutrição' && !v('f-proxima-contato')) f.push(['f-proxima-contato', 'Próximo contato (data)']);
    if (st === 'Ganha' && !(Number(v('f-valor')) > 0)) f.push(['f-valor', 'Valor da oportunidade']);
    return f;
  }
  async function saveLead(){
    if(!$('f-empresa').value.trim()){ setSaveStatus('Informe ao menos o nome da empresa antes de salvar.', true); return false; }
    var stSave = $('f-status').value;
    if ((stSave === 'Perdida' || stSave === 'Descartada') && !$('f-motivo-perda').value) {
      setSaveStatus('Informe o motivo da perda/descarte antes de salvar.', true);
      focaCampo('f-motivo-perda');
      return false;
    }
    var cnpjDig = $('f-cnpj').value.replace(/\D/g, '');
    if (cnpjDig) {
      if (!validaCnpj(cnpjDig)) { setSaveStatus('CNPJ inválido. Confira os 14 dígitos.', true); focaCampo('f-cnpj'); return false; }
      var dupC = sb.from('leads').select('id,empresa').is('deleted_at', null).eq('cnpj', cnpjDig).limit(1);
      if (currentEditId) dupC = dupC.neq('id', currentEditId);
      var rc = await dupC;
      if (rc.data && rc.data.length && !window.confirm('Já existe um lead com este CNPJ (' + (rc.data[0].empresa || 'sem nome') + '). Salvar mesmo assim?')) {
        setSaveStatus('Salvamento cancelado: CNPJ já cadastrado.', true);
        return false;
      }
    }
    if (navigator.onLine !== false) await garanteSessao();
    var falta = camposFaltando();
    if (falta.length) {
      var lista = falta.map(function(x){ return x[1]; }).join(', ');
      if (!currentEditId || (currentRow && currentRow.status === 'Rascunho' && stSave !== 'Rascunho')) { setSaveStatus('Preencha os campos obrigatórios: ' + lista + '.', true); focaCampo(falta[0][0]); return false; }
      if (!window.confirm('Faltam campos recomendados nesta ficha: ' + lista + '. Salvar mesmo assim?')) { setSaveStatus('Faltam: ' + lista + '.', true); focaCampo(falta[0][0]); return false; }
    }
    if (!currentEditId) {
      var nomeExato = $('f-empresa').value.trim().replace(/[\\%_]/g, '\\$&');
      var dup = await sb.from('leads').select('id').is('deleted_at', null).ilike('empresa', nomeExato).limit(1);
      if (dup.data && dup.data.length && !window.confirm('Já existe um lead para "' + $('f-empresa').value.trim() + '". Salvar mesmo assim?')) {
        setSaveStatus('Salvamento cancelado: empresa já cadastrada.', true);
        return false;
      }
    }
    var btn = $('saveBtn');
    btn.disabled = true;
    var original = btn.textContent;
    btn.textContent = 'Salvando...';
    var ok = false;
    try{
      var d = collectFormData();
      var record = {
        vendedor: d['f-vendedor'], empresa: d['f-empresa'], contato: d['f-contato'],
        contato_email: d['f-contato-email'] || null, contato_telefone: d['f-contato-telefone'] || null,
        canal: d['f-canal'] || null, cargo: d['f-cargo'], perfil_contato: d['f-perfil-contato'] || null,
        cidade: d['f-cidade'], uf: d['f-uf'] || null, segmento: d['f-segmento'], erp: d['f-erp'],
        produto: d['f-produto'], timeline: d['f-timeline'], concorrencia: d['f-concorrencia'],
        faturamento_faixa: d['f-faturamento'], num_usuarios: toIntOrNull(d['f-num-usuarios']),
        sazonalidade: d['f-sazonalidade'], stack_atual: d['f-stack'],
        obs: d['f-obs'], obs_sucessao: d['f-obs-sucessao'], status: d['f-status'] || 'Rascunho',
        proxima_contato: d['f-proxima-contato'] || null, tentativas: toIntOrNull(d['f-tentativas']),
        motivo_perda: d['f-motivo-perda'] || null,
        etapa: d['f-etapa'] || null, proximo_passo: (d['f-proximo-passo'] || '').trim() || null,
        valor_oportunidade: d['f-valor'] === '' || d['f-valor'] == null ? null : Math.max(0, Number(d['f-valor']) || 0),
        risco_motivo: (d['f-risco-motivo'] || '').trim() || null, pendencia_interna: (d['f-pendencia-interna'] || '').trim() || null,
        flag_financeiro: d.flag_financeiro, flag_aderencia: d.flag_aderencia,
        apresentacao_enviada_em: materiaisEnviados.apresentacao, proposta_enviada_em: materiaisEnviados.proposta,
        roteiro_respostas: roteiroRespostas,
        total: d.total, classificacao: d.classificacao, classificacao_label: d.classificacao_label
      };
      crits.forEach(function(c){ record['crit_'+c] = d['crit_'+c]; });
      var concNome = (d['f-concorrente'] || '').trim();
      if (currentEditId) record.updated_at = new Date().toISOString();
      if (concNome || currentEditId) record.concorrente = concNome || null;
      var doresArr = getDores();
      if (doresArr.length || (currentRow && currentRow.dores && currentRow.dores.length)) record.dores = doresArr;
      var tagsTxt = normTags(d['f-tags']);
      if (tagsTxt || currentEditId) record.tags = tagsTxt || null;
      var linksTxt = (d['f-links'] || '').trim();
      if (linksTxt || currentEditId) record.links = linksTxt || null;
      var cepNum = (d['f-cep'] || '').replace(/\D/g, '');
      if (cepNum || currentEditId) record.cep = cepNum || null;
      var endTxt = (d['f-endereco'] || '').trim();
      if (endTxt || currentEditId) record.endereco = endTxt || null;
      [['f-proxima-tipo','proxima_tipo'],['f-proxima-hora','proxima_hora'],['f-fluxo','fluxo'],['f-gatilho','gatilho'],['f-consent','consentimento'],['f-consent-em','consentimento_em'],['f-consent-origem','consentimento_origem']].forEach(function(p){
        var val = d[p[0]] || null;
        if (val || (currentRow && currentRow[p[1]])) record[p[1]] = val;
      });
      var cnpjNum = (d['f-cnpj'] || '').replace(/\D/g, '');
      if (cnpjNum || currentEditId) record.cnpj = cnpjNum || null;

      var query;
      if (currentEditId) {
        if (navigator.onLine === false) { enfileiraEdicao(currentEditId, record, currentRow && currentRow.updated_at); isDirty = false; setSaveStatus('Sem conexão: alterações de "' + d['f-empresa'] + '" guardadas no aparelho e serão enviadas quando o sinal voltar.'); atualizaOffline(); return true; }
        query = sb.from('leads').update(record).eq('id', currentEditId).select().single();
      } else {
        if (navigator.onLine === false) { enfileira(record); isDirty = false; setSaveStatus('Sem conexão: lead de "' + d['f-empresa'] + '" guardada no aparelho e será enviada quando o sinal voltar.'); atualizaOffline(); return true; }
        query = sb.from('leads').insert(record).select().single();
      }
      var { data, error } = await query;
      if (error && currentEditId && ehErroRede(error)) { enfileiraEdicao(currentEditId, record, currentRow && currentRow.updated_at); isDirty = false; setSaveStatus('Sem conexão: alterações de "' + d['f-empresa'] + '" guardadas no aparelho e serão enviadas quando o sinal voltar.'); atualizaOffline(); return true; }
      if (error && !currentEditId && ehErroRede(error)) { enfileira(record); isDirty = false; setSaveStatus('Sem conexão: lead de "' + d['f-empresa'] + '" guardada no aparelho e será enviada quando o sinal voltar.'); atualizaOffline(); return true; }
      if (error) throw error;
      currentEditId = data.id; if (data && data.id) currentRow = data; atualizaTelaFicha();
      refreshAuditBtn(); atualizaUltAtu();
      isDirty = false;
      loadAgenda();
      var avisoQ = ($('qldChip') && /falta:/.test($('qldChip').textContent)) ? ' ' + $('qldChip').textContent : '';
      setSaveStatus('Lead de "' + d['f-empresa'] + '" salvo no histórico.' + avisoQ);
      ok = true;
    }catch(e){
      console.error(e);
      if (e && (e.status === 401 || /jwt/i.test(e.message || ''))) { setSaveStatus('Sessão expirada. Entre novamente.', true); handleSignedOut(); return false; }
      var detalhe = e && (e.message || e.details || e.hint) ? ' (' + [e.message, e.details, e.hint].filter(Boolean).join(' — ') + ')' : '';
      setSaveStatus(e && e.code === '42501' ? 'Sem permissão para salvar este lead.' : 'Não foi possível salvar agora. Tente novamente.' + detalhe, true);
      ok = false;
    }finally{
      btn.disabled = false;
      btn.textContent = original;
    }
    return ok;
  }

  // Salvar: grava e volta ao Histórico de Leads (lista atualizada, mais recentes primeiro).
  async function salvarEVoltar(){
    var id0 = currentEditId;
    var ok = await saveLead();
    if (!ok) return;
    histDestaque = currentEditId || id0 || null;
    histAviso = navigator.onLine === false || (typeof filaOffline !== 'undefined' && filaOffline && filaOffline.length) ? 'Há alterações aguardando sincronização; elas aparecem aqui quando o sinal voltar.' : '';
    location.hash = '#/' + ROTAS.hist;
    if (currentView === 'hist') loadHistory(true);
    window.scrollTo({ top:0 });
  }
  $('saveBtn').addEventListener('click', salvarEVoltar);

  $('copyBtn').addEventListener('click', function(){
    var d = collectFormData();
    var lines = [
      'QUALIFICAÇÃO COMERCIAL — LEAD',
      'Vendedor: ' + d['f-vendedor'],
      'Canal de origem: ' + d['f-canal'],
      'Empresa: ' + d['f-empresa'],
      'Contato: ' + d['f-contato'],
      'E-mail do contato: ' + d['f-contato-email'],
      'Telefone do contato: ' + d['f-contato-telefone'],
      'Cargo: ' + d['f-cargo'],
      'Cidade/UF: ' + d['f-cidade'] + (d['f-uf'] ? ' / ' + d['f-uf'] : ''),
      'Produto de interesse: ' + d['f-produto'],
      'Segmento: ' + d['f-segmento'],
      'ERP atual: ' + d['f-erp'],
      'Prazo de decisão: ' + d['f-timeline'],
      'Avaliando outra solução: ' + d['f-concorrencia'],
      'Faturamento (faixa): ' + d['f-faturamento'],
      'Nº de usuários previstos: ' + d['f-num-usuarios'],
      'Fase da coleção: ' + d['f-sazonalidade'],
      'Sistemas complementares: ' + d['f-stack'],
      'Score: ' + d.total + ' / ' + maxScore,
      'Classificação: ' + d.classificacao_label,
      'Status da ficha: ' + d['f-status'],
      'Próximo contato: ' + d['f-proxima-contato'],
      'Motivo (se perdida/descartada): ' + d['f-motivo-perda'],
      'Tentativas de contato: ' + d['f-tentativas'],
      'Observações: ' + d['f-obs'],
      'Risco de sucessão/família: ' + d['f-obs-sucessao']
    ];
    var text = lines.join('\n');
    navigator.clipboard.writeText(text).then(function(){
      var btn = $('copyBtn');
      var original = btn.textContent;
      btn.textContent = 'Copiado!';
      setTimeout(function(){ btn.textContent = original; }, 1500);
    }).catch(function(){});
  });

  $('scoreMax').textContent = ' / ' + maxScore;
  $('cutNote').textContent = 'A: ' + CUT_A + '+ · B: ' + CUT_B + ' a ' + (CUT_A - 1) + ' · C: abaixo de ' + CUT_B + ' · máximo ' + maxScore + '.';
  $('critInvestHint').textContent = 'Compatibilidade com ' + PRECO.implantacao + ' + ' + PRECO.mensal + '/mês';
  $('refPreco').textContent = PRECO.implantacao + ' + mensalidade de ' + PRECO.mensal + ' (' + PRECO.acessos + ' acessos)';
  computeAndRender();
  updatePorteEPersona();
  checkSession();

  // ---------- FICHA EM 3 TELAS ----------
  // Cadastro de Leads (1), Qualificação (2) e Acompanhamento Comercial (3) são telas separadas (rotas próprias)
  // sobre o mesmo formulário; todos os campos continuam no DOM, então coleta e validação não mudam.
  var stepAtual = 1;
  var ROTA_PASSO = [null, 'cad', 'qual', 'acom'];
  function mostraPasso(n){
    stepAtual = n;
    atualizaTelaFicha();
  }
 function perdaVisivel(){
    var st = $('f-status').value, perdeu = st === 'Perdida' || st === 'Descartada';
    var mostra = perdeu || !!$('f-motivo-perda').value || !!$('f-concorrente').value;
    $('rowMotivo').classList.toggle('hidden', !mostra); $('boxConcorrente').classList.toggle('hidden', !mostra);
  }
  $('f-status').addEventListener('change', perdaVisivel);
  // Lead única em abas (Cadastro · Qualificação · Acompanhamento), sem bloqueio (Cadastro, Qualificação e Acompanhamento).
  function atualizaTelaFicha(){
    perdaVisivel();
    if ($('dicaCad')) $('dicaCad').classList.toggle('dica-off', !!currentEditId);
    ['cadMais', 'acomMais'].forEach(function(id){
      var cm = $(id); if (!cm) return;
      if (!cm._ini) { cm._ini = true; cm.open = window.matchMedia('(min-width:901px)').matches; }
      if (currentEditId && !cm._edit) { cm._edit = true; if (id === 'cadMais' || window.matchMedia('(min-width:901px)').matches) cm.open = true; }
      if (!currentEditId) cm._edit = false;
    });
    var tem = !!currentEditId;
    document.querySelectorAll('#fichaView [data-step]').forEach(function(el){ el.classList.toggle('step-hidden', el.dataset.step.split(' ').indexOf(String(stepAtual)) < 0); });
    document.querySelectorAll('#fichaTabs [data-ftab]').forEach(function(b){ var on = Number(b.dataset.ftab) === stepAtual; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var tabOn = document.querySelector('#fichaTabs [data-ftab].on'), tabBox = $('fichaTabs');
    if (tabOn && tabBox && tabBox.scrollWidth > tabBox.clientWidth) tabBox.scrollTo({ left: tabOn.offsetLeft - (tabBox.clientWidth - tabOn.offsetWidth) / 2, behavior: 'smooth' });
    $('semCliente').classList.add('hidden');
    $('agendaCard').classList.add('step-hidden');
    $('timelineCard').classList.toggle('step-hidden', !tem || stepAtual !== 3);
    $('stepActions').classList.remove('step-hidden');
    var emp = ($('f-empresa').value || '').trim(), cnpj = ($('f-cnpj').value || '').trim();
    $('cbAtual').textContent = tem ? ('Lead: ' + (emp || 'sem nome') + (cnpj ? ' · ' + cnpj : '')) : 'Novo lead (ainda não salvo)';
    $('cbAtual').classList.toggle('on', tem);
    $('stepPrev').classList.add('hidden');
    $('stepNext').classList.add('hidden');
    $('stepScore').classList.toggle('hidden', !tem);
    $('cbNovo').classList.toggle('hidden', !currentEditId);
    aplicaRoteiro();
    atualizaAcoesRapidas();
    atualizaRascunho();
    dupReset();
  }
  document.querySelectorAll('#fichaTabs [data-ftab]').forEach(function(b){ b.addEventListener('click', function(){ location.hash = '#/' + ROTAS[ROTA_PASSO[Number(b.dataset.ftab)]]; window.scrollTo({ top:0 }); }); });
  ['f-empresa', 'f-cnpj'].forEach(function(id){ $(id).addEventListener('input', atualizaTelaFicha); });
  function focaCampo(id){
    var el = $(id); if (!el) return;
    var st = el.closest('[data-step]'); if (st) showView(ROTA_PASSO[Number(st.dataset.step.split(' ')[0])]);
    el.focus();
  }
  $('stepPrev').addEventListener('click', function(){ location.hash = '#/' + ROTAS[ROTA_PASSO[Math.max(1, stepAtual - 1)]]; window.scrollTo({ top:0, behavior:'smooth' }); });
  $('stepNext').addEventListener('click', async function(){
    if ((!currentEditId && stepAtual === 1) || isDirty) { var ok = await saveLead(); if (!ok || !currentEditId) return; }
    location.hash = '#/' + ROTAS[ROTA_PASSO[Math.min(3, stepAtual + 1)]]; window.scrollTo({ top:0, behavior:'smooth' });
  });
  $('semClienteCad').addEventListener('click', function(){ location.hash = '#/' + ROTAS.cad; });

  // Script do SDR e Roteiro de apoio: só na tela de Qualificação e opcionais (preferência lembrada).
  var roteiroPref = false;
  try { roteiroPref = localStorage.getItem('roteiroAberto') === '1'; } catch(e) {}
  function aplicaRoteiro(){
    var tela = !!currentEditId, aberto = tela && roteiroPref;
    $('roteiroToggle').classList.toggle('hidden', !tela);
    $('fichaSide').classList.toggle('hidden', !aberto);
    $('fichaGrid').classList.toggle('no-side', !aberto);
    $('roteiroToggle').setAttribute('aria-expanded', aberto ? 'true' : 'false');
    $('roteiroToggle').textContent = aberto ? '📖 Ocultar roteiro de apoio' : '📖 Mostrar roteiro de apoio';
  }
  $('roteiroToggle').addEventListener('click', function(){
    roteiroPref = !roteiroPref;
    try { localStorage.setItem('roteiroAberto', roteiroPref ? '1' : '0'); } catch(e) {}
    aplicaRoteiro();
  });

  // Busca do lead (chave principal): CNPJ ou nome.
  var cbTimer = null, cbSeq = 0;
  function cbFecha(){ $('cbRes').classList.add('hidden'); }
  function novoComTexto(q){
    if (!confirmDiscard()) return;
    clearForm(); showView('cad'); cbFecha(); $('cbInput').value = '';
    var dig = q.replace(/\D/g, '');
    if (dig.length >= 11 && !/[A-Za-zÀ-ú]/.test(q)) $('f-cnpj').value = formataCnpj(dig); else $('f-empresa').value = q;
    isDirty = true; atualizaTelaFicha(); $('f-empresa').focus();
  }
  async function cbBusca(){
    var q = $('cbInput').value.trim(), box = $('cbRes'), seq = ++cbSeq, dig = q.replace(/\D/g, '');
    if (q.length < 2 && dig.length < 4) { cbFecha(); return; }
    var r = await buscaLeads(q, 8);
    if (seq !== cbSeq) return;
    box.innerHTML = ''; box.classList.remove('hidden');
    if (r.error) { box.innerHTML = '<p class="side-note" style="margin:8px;">Não foi possível buscar agora.</p>'; return; }
    (r.data || []).forEach(function(row){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'option'); it.tabIndex = 0;
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div><div class="hist-meta">' +
        escapeHtml([row.cnpj ? formataCnpj(row.cnpj) : 'sem CNPJ', row.contato, vn(row.vendedor)].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div class="hist-right"><span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(row.etapa || row.status || 'Rascunho') + '</span></div>';
      var go = function(){ cbFecha(); $('cbInput').value = ''; openLead(row); };
      it.addEventListener('click', go); it.addEventListener('keydown', function(e){ if (e.key === 'Enter') go(); });
      box.appendChild(it);
    });
    var novo = document.createElement('div'); novo.className = 'hist-item'; novo.setAttribute('role', 'option'); novo.tabIndex = 0;
    novo.innerHTML = '<div class="hist-main"><div class="hist-empresa">+ Cadastrar novo lead com "' + escapeHtml(q) + '"</div><div class="hist-meta">' + ((r.data || []).length ? 'Não é nenhum destes?' : 'Nenhum lead encontrado.') + '</div></div>';
    var goNovo = function(){ novoComTexto(q); };
    novo.addEventListener('click', goNovo); novo.addEventListener('keydown', function(e){ if (e.key === 'Enter') goNovo(); });
    box.appendChild(novo);
  }
  $('cbInput').addEventListener('input', function(){ clearTimeout(cbTimer); cbTimer = setTimeout(cbBusca, 300); });
  $('cbInput').addEventListener('keydown', function(e){ if (e.key === 'Escape') { cbFecha(); this.blur(); } });
  document.addEventListener('click', function(e){ if (!$('clienteBar').contains(e.target)) cbFecha(); });
  $('cbNovo').addEventListener('click', function(){ if (!confirmDiscard()) return; clearForm(); showView('cad'); $('cbInput').value = ''; $('f-empresa').focus(); });
  atualizaTelaFicha();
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
  // Segmento padronizado + roteiro por segmento (Playbook Comercial).
  var SEGMENTOS = ['Confecção','Tecelagem plana','Tecelagem circular','Beneficiamento','Fiação','Verticalizada','Outro'];
  var REGRAS_SEG = [
    [/verticaliz/, 'Verticalizada'], [/circular|malha/, 'Tecelagem circular'],
    [/beneficiament|tinturar|tingiment|estamparia|acabament|lavanderia/, 'Beneficiamento'],
    [/tecelagem|tecido|\btear|\bplana/, 'Tecelagem plana'], [/fiac|\bfios?\b/, 'Fiação'],
    [/confec|vestuar|\bmoda\b|roupa|private label|camis/, 'Confecção']
  ];
  function normSegmento(txt){
    var t = semAcento(txt || '').trim(); if (!t) return '';
    for (var i = 0; i < SEGMENTOS.length; i++) if (semAcento(SEGMENTOS[i]) === t) return SEGMENTOS[i];
    for (var j = 0; j < REGRAS_SEG.length; j++) if (REGRAS_SEG[j][0].test(t)) return REGRAS_SEG[j][1];
    return '';
  }
  var POSICIONAMENTO = 'A indústria têxtil possui particularidades que exigem muito mais do que um sistema de gestão genérico. A Systêxtil entende essa realidade e desenvolve tecnologia especializada para conectar os processos da indústria.';
  var ROTEIRO_SEG = {
    'Confecção': { tema:'Produtividade, PCP e rentabilidade por produto', dores:['Planejamento e controle da produção (PCP)','Baixa produtividade por operador, célula ou setor','Gargalos e custo real por produto','Desperdício de tecidos/aviamentos e controle de facções','Atrasos nas entregas e falta de informação confiável'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil e de moda, sobretudo confecção. Tenho percebido que o desafio está em conectar planejamento, produção, custos e resultado financeiro. Como funciona essa gestão hoje na {empresa}?',
      perguntas:['Como é feito o planejamento e acompanhamento da produção?','Conseguem identificar quais produtos/linhas dão mais rentabilidade?','Qual é o maior desafio hoje: produtividade, custos, planejamento ou prazos?'],
      gancho:'Você sabe exatamente quais produtos estão contribuindo mais para a margem da sua confecção e quais estão consumindo mais recursos do que deveriam?' },
    'Tecelagem plana': { tema:'Eficiência dos teares e custo por metro', dores:['Eficiência dos teares e programação da produção','Paradas e motivos de improdutividade','Consumo e desperdício de fios','Rendimento por artigo, máquina e ordem de produção','Custo real por metro e qualidade do tecido'],
      abertura:'Atuamos com tecnologia especializada para a indústria têxtil. Um dos grandes desafios do setor é transformar os dados da produção em informações que melhorem a eficiência dos teares e a rentabilidade industrial. Como vocês trabalham essa gestão hoje na {empresa}?',
      perguntas:['Como vocês acompanham a eficiência e produtividade dos teares?','Identificam quais máquinas ou artigos têm maior perda de produtividade?','Têm informações integradas entre programação, produção, qualidade e custos?'],
      gancho:'Vocês conseguem identificar, de forma rápida, quanto cada tear está deixando de produzir em função das paradas e das perdas de eficiência?' },
    'Tecelagem circular': { tema:'Rendimento, eficiência e custo por quilo', dores:['Eficiência e disponibilidade dos teares circulares','Paradas e motivos de interrupção','Consumo de fios e rendimento por artigo','Planejamento e troca de artigos','Custo por quilo e comparação entre máquinas/turnos'],
      abertura:'Trabalhamos com soluções de gestão especializadas na indústria têxtil. Um ponto importante nesse segmento é acompanhar o desempenho dos teares, controlar custos e identificar oportunidades de ganho de eficiência. Como vocês fazem esse acompanhamento hoje na {empresa}?',
      perguntas:['Como acompanham a produtividade e eficiência dos teares circulares?','Identificam quais máquinas/artigos têm maior índice de perdas?','Como controlam o consumo de fios e o custo por quilo produzido?'],
      gancho:'Hoje, vocês conseguem enxergar quais teares e artigos realmente entregam o melhor resultado, considerando produtividade, consumo de fios, perdas e custo de produção?' },
    'Beneficiamento': { tema:'Consumo de recursos, receitas e custo por quilo', dores:['Padronização de receitas e reprodutibilidade de cores','Controle de lotes e rastreabilidade','Consumo de água, energia e produtos químicos','Retrabalho, refugos e perdas','Custo por quilo beneficiado e qualidade/conformidade'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil, incluindo empresas de beneficiamento. Esse segmento exige controle detalhado de receitas, insumos, custos, qualidade e rastreabilidade dos lotes. Como vocês estruturam essa gestão hoje na {empresa}?',
      perguntas:['Como controlam receitas e rastreabilidade dos processos?','Apuram o custo por quilo beneficiado (químicos, água, energia)?','Como acompanham retrabalho, perdas e não conformidades?'],
      gancho:'Vocês conseguem identificar com precisão o custo real de cada processo de beneficiamento, considerando consumo de produtos químicos, água, energia e eventuais retrabalhos?' },
    'Fiação': { tema:'Rendimento da matéria-prima e custo por quilo', dores:['Rendimento da matéria-prima e perdas no processo','Eficiência dos equipamentos','Consumo energético por quilo produzido','Qualidade e uniformidade dos fios','Custo real por título/tipo de fio e gestão de lotes'],
      abertura:'Trabalhamos com tecnologia especializada para a indústria têxtil, com foco em fiação. É uma operação onde rendimento da matéria-prima, eficiência dos equipamentos, consumo energético e custo por quilo têm impacto direto na competitividade. Como vocês trabalham essas informações hoje na {empresa}?',
      perguntas:['Como acompanham o rendimento da matéria-prima no processo?','Identificam quais máquinas/etapas têm maior perda ou menor eficiência?','Conseguem visualizar o custo real por tipo/título de fio?'],
      gancho:'Vocês conseguem identificar quanto as perdas de matéria-prima, as variações de eficiência e o consumo energético representam no custo final de cada quilo de fio produzido?' }
  };
  var ROTEIRO_GERAL = { tema:'Dor → Impacto → Prioridade', dores:[],
    abertura: POSICIONAMENTO + ' Como funciona a gestão dos processos industriais hoje na {empresa}?',
    perguntas:['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?','Como isso afeta produtividade, custos, prazos ou rentabilidade?','Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
    gancho:'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' };

  function copiaTexto(txt, btn){
    var ok = function(){ if (!btn) return; var o = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(function(){ btn.textContent = o; }, 1500); };
    try { navigator.clipboard.writeText(txt).then(ok, function(){}); } catch (e) {}
  }
  var OBJECOES = [
    ['Já tenho ERP / sistema que atende', 'Entendo. O que ele hoje resolve bem e o que ainda é feito em planilha ou fora dele? Se o gargalo for só uma área, podemos começar por ela.'],
    ['Está caro / sem orçamento agora', 'Faz sentido olhar o custo. Quanto hoje se perde em retrabalho, estoque parado ou prazo? Posso montar um comparativo com o seu cenário antes de falar de valor.'],
    ['Agora não é o momento', 'Combinado. O que precisaria acontecer para virar prioridade? Posso retomar em uma data que faça sentido e deixar um diagnóstico rápido pronto.'],
    ['Migração dá muito trabalho / risco', 'É a preocupação mais comum. Mostro como é feita a implantação por etapas, sem parar a operação, e como outros clientes do seu segmento passaram por isso.'],
    ['Preciso falar com o sócio / diretoria', 'Ótimo. Posso participar de uma conversa curta com ele? Levo um resumo de uma página com as dores que você mencionou.']
  ];
  var BATTLE = {
    'totvs':   'TOTVS',
    'senior':  'Senior',
    'erp próprio': 'ERP próprio', 'sistema próprio': 'ERP próprio',
    'planilha': 'Planilhas'
  };
  var BATTLE_PERG = {
    'TOTVS': ['O que o sistema atual cobre da produção têxtil (grade, tecelagem, beneficiamento)?', 'Quanto da operação ainda roda em planilhas ou customizações?', 'Como é o suporte e o prazo para ajustes específicos do segmento?'],
    'Senior': ['O que o sistema atual cobre da produção têxtil?', 'Há processos do chão de fábrica fora do sistema?', 'Como é o tempo de resposta para ajustes específicos do segmento?'],
    'ERP próprio': ['Quem mantém o sistema hoje e o que acontece se essa pessoa sair?', 'Quanto tempo leva uma mudança fiscal ou de processo?', 'O que gostariam de ter e hoje não conseguem?'],
    'Planilhas': ['Quantas pessoas mexem nas planilhas e quanto tempo gastam por semana?', 'Já houve erro de custo, estoque ou prazo por causa delas?', 'Como consolidam a visão da operação para a diretoria?']
  };
  function battleKey(){
    var c = (($('f-concorrente') && $('f-concorrente').value) || '').toLowerCase();
    if (!c) return '';
    for (var k in BATTLE) if (c.indexOf(k) >= 0) return BATTLE[k];
    return '';
  }
  function extrasRoteiro(){
    var h = '<details class="ref"><summary>Objeções comuns e respostas</summary><div class="ref-body"><ul class="seg-list">' +
      OBJECOES.map(function(o){ return '<li><b>' + escapeHtml(o[0]) + '</b><br>' + escapeHtml(o[1]) + '</li>'; }).join('') + '</ul></div></details>';
    var b = battleKey();
    if (b) h += '<details class="ref" open><summary>Concorrente: ' + escapeHtml(b) + ' (perguntas para descobrir)</summary><div class="ref-body"><ul class="seg-list">' +
      BATTLE_PERG[b].map(function(q){ return '<li>' + escapeHtml(q) + '</li>'; }).join('') + '</ul><span class="tag">Pergunte; não afirme nada sobre o concorrente sem confirmar.</span></div></details>';
    return h;
  }
  function renderSegRoteiro(){
    var box = $('segRoteiro'); if (!box) return;
    var seg = $('f-segmento').value;
    box.innerHTML = '';
    if (!seg) { box.innerHTML = '<p class="side-note">Escolha o <b>Segmento</b> no Cadastro para ver o roteiro de abordagem específico.</p>'; return; }
    var r = ROTEIRO_SEG[seg] || ROTEIRO_GERAL;
    var emp = ($('f-empresa').value || '').trim() || '[Empresa]';
    var sub = function(t){ return t.replace(/\{empresa\}/g, emp); };
    var h = '<p><span class="seg-chip">' + escapeHtml(seg) + '</span> <span class="side-note" style="margin:0;">Abre a conversa por: <b>' + escapeHtml(r.tema) + '</b></span></p>';
    h += '<p><strong>Abertura</strong><br><span id="segAbertura">' + escapeHtml(sub(r.abertura)) + '</span></p>';
    h += '<p><strong>Perguntas estratégicas</strong></p><ol class="seg-list">' + r.perguntas.map(function(q){ return '<li>' + escapeHtml(q) + '</li>'; }).join('') + '</ol>';
    h += '<p><strong>Gancho comercial</strong><br><span id="segGancho">' + escapeHtml(sub(r.gancho)) + '</span></p>';
    if (r.dores.length) h += '<details class="ref"><summary>Dores comuns do segmento (hipóteses para investigar)</summary><div class="ref-body"><ul class="seg-list">' + r.dores.map(function(d){ return '<li>' + escapeHtml(d) + '</li>'; }).join('') + '</ul><span class="tag">Não presuma: deixe o lead confirmar as prioridades.</span></div></details>';
    h += '<div class="seg-btns"><button type="button" class="copy-btn" id="segCopyAb">Copiar abertura</button><button type="button" class="copy-btn" id="segCopyGa">Copiar gancho</button></div>';
    h += extrasRoteiro();
    box.innerHTML = h;
    $('segCopyAb').addEventListener('click', function(){ copiaTexto($('segAbertura').textContent, this); });
    $('segCopyGa').addEventListener('click', function(){ copiaTexto($('segGancho').textContent, this); });
  }
  $('f-segmento').addEventListener('change', renderSegRoteiro);
  $('f-empresa').addEventListener('input', renderSegRoteiro);
  $('f-concorrente').addEventListener('input', renderSegRoteiro);
  // ---------- ERP atual / Concorrente: lista compartilhada + "Outro" ----------
  var LISTAS = {
    erp: { campo: 'f-erp', base: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'], itens: [] },
    concorrente: { campo: 'f-concorrente', base: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'], itens: [] }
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
  // ---------- Atalhos de cadência para o "Próximo contato" ----------
  function addUteis(n){
    var d = new Date(); d.setHours(0,0,0,0);
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d);
  }
  function addCorridos(n){ var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + n); return isoDay(d); }
  function atalhosCadencia(inputId, etapaFn){
    var inp = $(inputId); if (!inp) return;
    var box = document.createElement('div'); box.className = 'seg-btns cad-btns';
    var defs = [
      ['Cadência da etapa', function(){ return cadenciaData(etapaFn()); }],
      ['Amanhã', function(){ return addUteis(1); }],
      ['+3 dias úteis', function(){ return addUteis(3); }],
      ['+1 semana', function(){ return addUteis(5); }],
      ['+15 dias', function(){ return addCorridos(15); }]
    ];
    defs.forEach(function(d){
      var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.textContent = d[0];
      b.addEventListener('click', function(){ inp.value = d[1](); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); });
      box.appendChild(b);
    });
    inp.parentNode.appendChild(box);
  }
  atalhosCadencia('f-proxima-contato', function(){ return $('f-etapa').value; });
  atalhosCadencia('contatoProx', function(){ return contatoRow && contatoRow.etapa; });
  // ---------- Multiempresa: empresa ativa, isolamento no cliente e identidade (nome/logo) ----------
  var EMP = null; // { id, codigo, nome, logo_url, papel } — null = banco ainda sem multiempresa
  var TENANT_TABELAS = { leads:1, lead_contatos:1, lead_etapa_hist:1, lead_audit:1, lead_arquivos:1, lista_opcoes:1, metas:1, config_comercial:1, log_atividade:1 };
  function lsGet(k){ try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
  var forcaEscolha = false; // true logo após digitar e-mail/senha: com várias empresas, sempre pergunta
  var MEUS_VINCULOS = [];

  function instalaFiltroEmpresa(){
    if (sb.__tenant) return; sb.__tenant = true;
    var orig = sb.from.bind(sb);
    sb.from = function(t){
      var q = orig(t);
      if (!EMP || !TENANT_TABELAS[t]) return q;
      var id = EMP.id;
      var add = function(r){ return Array.isArray(r) ? r.map(function(x){ return Object.assign({ empresa_id: id }, x); }) : Object.assign({ empresa_id: id }, r); };
      return {
        select: function(){ return q.select.apply(q, arguments).eq('empresa_id', id); },
        update: function(p){ return q.update(p).eq('empresa_id', id); },
        delete: function(){ return q.delete().eq('empresa_id', id); },
        insert: function(r, o){ return q.insert(add(r), o); },
        upsert: function(r, o){ return q.upsert(add(r), o); }
      };
    };
  }
  function escolheEmpresa(lista){
    return new Promise(function(resolve){
      var box = $('empresaPickList'); box.innerHTML = '';
      lista.forEach(function(v){
        var b = document.createElement('button'); b.type = 'button'; b.className = 'pick-btn';
        b.innerHTML = '<strong></strong><span></span>'; b.firstChild.textContent = v.nome; b.lastChild.textContent = v.papel === 'gestor' ? 'Gestor' : 'Vendedor'; b.addEventListener('click', function(){ $('empresaPick').classList.add('hidden'); resolve(v); });
        box.appendChild(b);
      });
      $('loginScreen').classList.add('hidden'); $('empresaPick').classList.remove('hidden');
    });
  }
  // Resolve a empresa do usuário logado pelo e-mail. false = sem acesso (volta ao login).
  async function resolveEmpresa(){
    var ses = await sb.auth.getSession(), uid = ses.data && ses.data.session && ses.data.session.user && ses.data.session.user.id;
    var m = await sb.from('empresa_membros').select('empresa_id,papel,empresas(codigo,nome,vertical)').eq('user_id', uid);
    if (m.error) { EMP = null; return true; } // banco sem multiempresa: segue como antes
    var lista = (m.data || []).filter(function(x){ return x.empresas; }).map(function(x){ return { id: x.empresa_id, papel: x.papel, codigo: x.empresas.codigo, nome: x.empresas.nome, vertical: x.empresas.vertical }; })
      .sort(function(a, b){ return a.nome.localeCompare(b.nome, 'pt-BR'); });
    MEUS_VINCULOS = lista;
    if (!lista.length) {
      manualLogout = true; await sb.auth.signOut(); lsSet('empresaCodigo', '');
      $('loginScreen').classList.remove('hidden'); $('appScreen').classList.add('hidden');
      $('loginError').textContent = 'Seu e-mail não está vinculado a nenhuma empresa ativa.';
      manualLogout = false; return false;
    }
    var esc = null;
    if (lista.length === 1) esc = lista[0];
    else {
      var salvo = lsGet('empresaCodigo');
      if (!forcaEscolha) esc = lista.filter(function(v){ return v.codigo === salvo; })[0] || null;
      if (!esc) esc = await escolheEmpresa(lista);
    }
    forcaEscolha = false;
    var r = await sb.rpc('entrar_empresa', { p_codigo: esc.codigo });
    var d = r.data && r.data[0];
    if (r.error || !d) { EMP = { id: esc.id, codigo: esc.codigo, nome: esc.nome, logo_url: null, papel: esc.papel, vertical: esc.vertical }; }
    else EMP = d;
    try { var sg = await sb.from('empresas').select('segmentos').eq('id', EMP.id).maybeSingle(); SEG_EMP = sg.data && Array.isArray(sg.data.segmentos) ? sg.data.segmentos : null; } catch(e){ SEG_EMP = null; }
    lsSet('empresaCodigo', EMP.codigo); instalaFiltroEmpresa(); await carregaVerticais(); aplicaPacote(EMP.vertical);
    return await abrirSessaoEmpresa();
  }
  // Acessos simultâneos: cada navegador ocupa 1 assento enquanto está aberto (renovado a cada minuto).
  var deviceId = lsGet('deviceId') || (function(){ var d = Math.random().toString(36).slice(2) + Date.now().toString(36); lsSet('deviceId', d); return d; })();
  var hbTimer = null;
  async function barraPorLimite(){
    if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
    manualLogout = true; try { await sb.auth.signOut(); } catch (e) {}
    $('appScreen').classList.add('hidden'); $('empresaPick').classList.add('hidden'); $('loginScreen').classList.remove('hidden');
    $('loginError').textContent = 'Limite de acessos simultâneos da empresa atingido. Peça para alguém sair ou fale com o administrador.';
    manualLogout = false;
  }
  async function abrirSessaoEmpresa(){
    var r = await sb.rpc('abrir_sessao', { p_empresa: EMP.id, p_device: deviceId });
    if (r.error && /limite_simultaneos/.test(r.error.message)) { await barraPorLimite(); return false; }
    if (!hbTimer && !r.error) hbTimer = setInterval(async function(){
      var h = await sb.rpc('abrir_sessao', { p_empresa: EMP.id, p_device: deviceId });
      if (h.error && /limite_simultaneos/.test(h.error.message)) barraPorLimite();
    }, 60000);
    return true;
  }
  function retomaSessao(){ if (EMP && hbTimer && !document.hidden) sb.rpc('abrir_sessao', { p_empresa: EMP.id, p_device: deviceId }).then(function(h){ if (h.error && /limite_simultaneos/.test(h.error.message)) barraPorLimite(); }); }
  document.addEventListener('visibilitychange', retomaSessao); window.addEventListener('online', retomaSessao);
  // Renova a vaga antes de operações que dependem de sessão ativa (envio da fila offline, salvar).
  async function garanteSessao(){
    if (!EMP) return true;
    var r = await sb.rpc('abrir_sessao', { p_empresa: EMP.id, p_device: deviceId });
    if (r.error && /limite_simultaneos/.test(r.error.message)) { barraPorLimite(); return false; }
    return true;
  }
  async function fechaSessaoEmpresa(){ if (EMP) { try { await sb.rpc('fechar_sessao', { p_empresa: EMP.id, p_device: deviceId }); } catch (e) {} } }
  function renderEmpresa(){
    var box = $('empresaBox'); if (!box) return;
    box.classList.toggle('hidden', !EMP);
    if (!EMP) return;
    $('empresaNome').textContent = EMP.nome; $('empresaNome').classList.toggle('hidden', !!EMP.logo_url);
    var img = $('empresaLogo'); img.classList.toggle('hidden', !EMP.logo_url);
    if (EMP.logo_url) img.src = EMP.logo_url;
    $('empresaCfgBtn').classList.toggle('hidden', EMP.papel !== 'gestor');
    $('empresaTrocaBtn').classList.toggle('hidden', MEUS_VINCULOS.length < 2);
  }
  $('empresaCfgBtn').addEventListener('click', function(){ $('userMenuDropdown').classList.add('hidden'); $('empresaLogoFile').click(); });
  $('empresaLogoFile').addEventListener('change', async function(){
    var f = this.files && this.files[0]; this.value = '';
    if (!f || !EMP) return;
    if (f.size > 400 * 1024) { window.alert('Use uma imagem de até 400 KB.'); return; }
    var ext = (f.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    var blob = f, tipo = f.type;
    if (f.type !== 'image/svg+xml') { // fundo branco vira transparente
      try {
        var bmp = await createImageBitmap(f), cv = document.createElement('canvas');
        cv.width = bmp.width; cv.height = bmp.height;
        var cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
        var im = cx.getImageData(0, 0, cv.width, cv.height), px = im.data;
        for (var i = 0; i < px.length; i += 4) {
          var m = Math.min(px[i], px[i + 1], px[i + 2]);
          if (m >= 250) px[i + 3] = 0; else if (m > 225) px[i + 3] = Math.round(px[i + 3] * (250 - m) / 25);
        }
        cx.putImageData(im, 0, 0);
        blob = await new Promise(function(r){ cv.toBlob(r, 'image/png'); }); tipo = 'image/png'; ext = 'png';
      } catch (e) { blob = f; }
    }
    var path = EMP.id + '/logo-' + Date.now() + '.' + ext;
    var up = await sb.storage.from('logos').upload(path, blob, { upsert: false, contentType: tipo });
    if (up.error) { window.alert('Não foi possível enviar o logo: ' + (up.error.message || 'erro desconhecido')); return; }
    var url = sb.storage.from('logos').getPublicUrl(path).data.publicUrl;
    var u = await sb.from('empresas').update({ logo_url: url }).eq('id', EMP.id);
    if (u.error) { window.alert('Não foi possível salvar o logo: ' + (u.error.message || 'erro desconhecido')); return; }
    EMP.logo_url = url; renderEmpresa();
  });
  $('empresaTrocaBtn').addEventListener('click', function(){ $('userMenuDropdown').classList.add('hidden'); if (!confirmDiscard()) return; lsSet('empresaCodigo', ''); fechaSessaoEmpresa().then(function(){ location.reload(); }); });
  $('apelidoBtn').addEventListener('click', async function(){
    $('userMenuDropdown').classList.add('hidden');
    var novo = window.prompt('Como você quer ser chamado(a) no app? (o login continua sendo o seu e-mail)', apelido || firstNameFromEmail(currentLoginEmail));
    if (novo === null) return;
    novo = novo.replace(/\s+/g, ' ').trim().slice(0, 40);
    var r = await sb.auth.updateUser({ data: { apelido: novo } });
    if (r.error) { window.alert('Não foi possível salvar o nome agora.'); return; }
    apelido = novo; mostraNomeApp(); atualizaApelidos();
  });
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
    $('admv-desc').value = v ? v.descricao : ''; $('admv-segs').value = v ? (v.segmentos || []).join('\n') : ''; $('admv-ativo').checked = v ? v.ativo : true;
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
    $('admDadosToggle').textContent = 'Recolher'; $('admMembrosToggle').textContent = 'Recolher';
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
      this.textContent = oculto ? 'Expandir' : 'Recolher'; this.setAttribute('aria-expanded', String(!oculto));
    });
  }
  ligaToggle('admDadosToggle', 'admDadosBox'); ligaToggle('admMembrosToggle', 'admMembrosCorpo');
  // ---------- Pacotes de conteúdo por tipo de negócio (vertical) ----------
  // Cada empresa usa um pacote: segmentos, roteiros, ERPs/concorrentes e textos. O têxtil é o pacote original.
  var PERG_GENERICAS_ERP = ['O que o sistema atual cobre da operação e o que ainda roda fora dele?', 'Quanto da operação ainda depende de planilhas ou customizações?', 'Como é o suporte e o prazo para ajustes específicos do negócio?'];
  var PACOTES = {};
  PACOTES.textil = {
    nome: 'Indústria têxtil', segmentos: SEGMENTOS, regras: REGRAS_SEG, roteiros: ROTEIRO_SEG, geral: ROTEIRO_GERAL, posic: POSICIONAMENTO,
    erp: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'],
    concorrente: ['TOTVS Moda', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'],
    battle: BATTLE_PERG, usaColecao: true, produtos: ['Systêxtil ERP', 'Syssa Axion', 'Ambos'],
    stack: ['Sistemas complementares (CAD, WMS, etc.)', 'Ex: Audaces, WMS próprio...'],
    apresentacao: 'Somos um ERP especializado na gestão de empresas da cadeia têxtil e da moda, com 35 anos de mercado.',
    autoridade: 'Autoridade: marcas como Lunelli, LIVE!, Karsten e Capricórnio usam a solução.',
    setor: 'Qual setor você atua? Qual o segmento dentro da cadeia têxtil/moda?',
    atuacao: 'Atuação na cadeia têxtil — confecção, atacado, varejo ou mais de uma?'
  };
  PACOTES.distribuicao = {
    nome: 'Distribuição e comércio', segmentos: ['Atacado', 'Varejo', 'E-commerce', 'Indústria / fabricante', 'Distribuidor regional', 'Importador', 'Outro'],
    regras: [[/atacad/, 'Atacado'], [/e-?commerce|comercio eletronico|loja virtual|internet/, 'E-commerce'], [/varejo|varejist/, 'Varejo'],
             [/importa/, 'Importador'], [/distribuid|representa/, 'Distribuidor regional'], [/fabrica|industri/, 'Indústria / fabricante']],
    roteiros: {
      'Atacado': { tema: 'Giro de estoque, margem e prazo de entrega', dores: ['Ruptura ou excesso de estoque', 'Margem por cliente e por produto pouco visível', 'Pedidos e separação com muito retrabalho', 'Inadimplência e limite de crédito'],
        abertura: 'Trabalhamos com tecnologia de gestão para empresas de distribuição. Em atacado, o desafio costuma estar em conectar estoque, preço, crédito e entrega. Como a {empresa} controla isso hoje?',
        perguntas: ['Como vocês acompanham estoque e reposição dos itens de maior giro?', 'Conseguem ver a margem real por cliente e por produto?', 'Qual o maior gargalo hoje: separação, faturamento, crédito ou entrega?'],
        gancho: 'Você sabe hoje quais clientes e produtos mais contribuem para a margem da {empresa}, e quais estão consumindo mais do que retornam?' },
      'Varejo': { tema: 'Estoque por loja, ruptura e ticket médio', dores: ['Estoque desbalanceado entre lojas', 'Falta de visão consolidada de vendas', 'Reposição manual e ruptura', 'Promoções sem controle de margem'],
        abertura: 'Atuamos com sistemas de gestão para operações de varejo e distribuição. Quem opera várias lojas ou canais costuma sofrer para ter uma visão única de estoque e vendas. Como é na {empresa}?',
        perguntas: ['Como é feita a reposição entre lojas e centro de distribuição?', 'Vocês têm uma visão única de vendas e estoque por canal?', 'Como medem a margem das promoções?'],
        gancho: 'Hoje, se eu perguntar qual a ruptura da semana na {empresa}, você consegue responder em minutos?' },
      'E-commerce': { tema: 'Integração de canais e estoque em tempo real', dores: ['Venda de item sem estoque', 'Pedidos de marketplaces fora do ERP', 'Conciliação financeira manual', 'Logística e devoluções sem controle'],
        abertura: 'Ajudamos operações de e-commerce a integrar canais, estoque e financeiro. O ponto crítico costuma ser vender no site o que não está disponível. Como a {empresa} resolve isso hoje?',
        perguntas: ['Quantos canais de venda vocês operam e como o estoque é sincronizado?', 'Como conciliam recebimentos de marketplaces e gateways?', 'Qual o impacto de devoluções e cancelamentos na margem?'],
        gancho: 'Com quantos pedidos por dia a operação da {empresa} começa a depender de planilha para fechar o estoque?' },
      'Indústria / fabricante': { tema: 'Custo, produção e abastecimento', dores: ['Custo do produto pouco confiável', 'Planejamento de compras e produção desconectado', 'Prazo de entrega sem previsibilidade'],
        abertura: 'Trabalhamos com gestão para indústria e distribuição. O desafio comum é ligar custo, produção, compras e entrega numa única visão. Como isso funciona na {empresa}?',
        perguntas: ['Como é calculado o custo real dos produtos?', 'Como vocês planejam compras e produção?', 'O que mais atrasa uma entrega hoje?'],
        gancho: 'Vocês confiam no custo que o sistema mostra hoje para precificar e negociar?' },
      'Distribuidor regional': { tema: 'Roteirização, estoque e relacionamento', dores: ['Rotas e entregas sem otimização', 'Estoque pulverizado', 'Vendedores externos sem acesso a dados'],
        abertura: 'Apoiamos distribuidores com tecnologia que une força de vendas, estoque e entrega. Como a equipe externa da {empresa} acessa preço e disponibilidade hoje?',
        perguntas: ['Como os vendedores externos lançam pedidos?', 'Como é planejada a rota de entrega?', 'Qual o custo logístico em relação ao faturamento?'],
        gancho: 'Quanto tempo leva entre o pedido do cliente e a entrega na {empresa}, e quanto disso poderia ser eliminado?' },
      'Importador': { tema: 'Custo de importação e giro', dores: ['Custo de importação (nacionalização) difícil de ratear', 'Planejamento de compra longo e incerto', 'Câmbio e prazo impactando margem'],
        abertura: 'Atuamos com gestão para importadores e distribuidores. O custo nacionalizado e o planejamento de compra costumam ser os pontos mais sensíveis. Como a {empresa} calcula isso?',
        perguntas: ['Como é rateado o custo de importação por item?', 'Como decidem quanto e quando comprar?', 'Quanto o câmbio impacta a margem no fechamento do mês?'],
        gancho: 'Você sabe o custo real por item, já com todas as despesas de importação, ao precificar?' }
    },
    geral: { tema: 'Dor → Impacto → Prioridade', dores: [],
      abertura: 'Trabalhamos com tecnologia de gestão para empresas de distribuição e comércio. Como funciona a gestão de estoque, vendas e financeiro hoje na {empresa}?',
      perguntas: ['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?', 'Como isso afeta estoque, margem, prazo ou caixa?', 'Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
      gancho: 'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' },
    posic: 'Empresas de distribuição e comércio precisam de controle fino de estoque, margem e entrega. Ajudamos a conectar essas áreas em uma única gestão.',
    erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'Bling', 'Tiny', 'Omie', 'ERP próprio', 'Planilhas', 'Nenhum'],
    concorrente: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Bling', 'Tiny', 'Omie', 'ERP próprio', 'Planilhas'],
    battle: { 'TOTVS': PERG_GENERICAS_ERP, 'Senior': PERG_GENERICAS_ERP }, usaColecao: false, produtos: ['Solução completa', 'Módulo específico'],
    stack: ['Sistemas complementares (CRM, WMS, BI, etc.)', 'Ex: Power BI, WMS próprio...'],
    apresentacao: 'Somos uma empresa de tecnologia de gestão para distribuição e comércio.', autoridade: '',
    setor: 'Qual setor você atua? Qual o segmento dentro da distribuição e comércio?',
    atuacao: 'Atuação — atacado, varejo, e-commerce ou mais de uma?'
  };
  PACOTES.generico = {
    nome: 'Genérico', segmentos: ['Indústria', 'Comércio', 'Serviços', 'Tecnologia', 'Outro'],
    regras: [[/industri|fabric/, 'Indústria'], [/comerc|varej|atacad/, 'Comércio'], [/software|tecnolog|informatic/, 'Tecnologia'], [/servic|consultor/, 'Serviços']],
    roteiros: {}, posic: 'Ajudamos empresas a conectar processos, custos e indicadores numa gestão única.',
    geral: { tema: 'Dor → Impacto → Prioridade', dores: [], abertura: 'Ajudamos empresas a conectar processos, custos e indicadores numa gestão única. Como funciona a gestão dos processos hoje na {empresa}?',
      perguntas: ['Qual problema ou dificuldade a empresa enfrenta hoje na gestão?', 'Como isso afeta custos, prazos ou rentabilidade?', 'Esse problema é relevante o suficiente para justificar avaliar uma solução?'],
      gancho: 'Hoje vocês estão plenamente satisfeitos com a capacidade do sistema em atender às necessidades da operação e da gestão?' },
    erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'], concorrente: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas'],
    battle: { 'TOTVS': PERG_GENERICAS_ERP, 'Senior': PERG_GENERICAS_ERP }, usaColecao: false, produtos: ['Solução completa', 'Módulo específico'],
    stack: ['Sistemas complementares (CRM, BI, etc.)', 'Ex: Power BI, CRM atual...'],
    apresentacao: 'Somos uma empresa de tecnologia de gestão.', autoridade: '',
    setor: 'Qual setor você atua e qual o segmento dentro dele?', atuacao: 'Como a empresa atua hoje — indústria, comércio, serviços ou mais de uma?'
  };
  var PACOTE_ATUAL = PACOTES.textil;
  function marcaDaEmpresa(){ return (typeof EMP !== 'undefined' && EMP && EMP.nome) || 'Systêxtil'; }
  // Catálogo de verticais (tabela "verticais"): segmentos e descrição mantidos pelo administrador da plataforma.
  var VERT_DB = {};
  async function carregaVerticais(){
    try {
      var r = await sb.from('verticais').select('codigo,nome,descricao,segmentos,ativo,ordem').order('ordem');
      if (!r.error) { VERT_DB = {}; (r.data || []).forEach(function(v){ VERT_DB[v.codigo] = v; }); }
    } catch (e) {}
  }
  function autoRegras(segs){
    var out = [];
    segs.forEach(function(sg){
      if (/^outro/i.test(sg)) return;
      var ws = semAcento(sg).split(/[^a-z0-9]+/).filter(function(w){ return w.length >= 5; });
      if (ws.length) out.push([new RegExp(ws.map(function(w){ return w.slice(0, 6); }).join('|')), sg]);
    });
    return out;
  }
  var SEG_EMP = null; // segmentos próprios da empresa (null = padrão do tipo de negócio)
  function packDe(vertical){
    var db = VERT_DB[vertical], base = PACOTES[vertical];
    if (!base) { // vertical nova: pacote neutro com os segmentos do catálogo
      var g = PACOTES.generico, desc = db && db.descricao ? db.descricao + ' ' : '';
      base = Object.assign({}, g, { nome: db ? db.nome : vertical, posic: desc || g.posic, regras: [],
        geral: Object.assign({}, g.geral, { abertura: desc + 'Como funciona a gestão dos processos hoje na {empresa}?' }) });
    }
    var custom = SEG_EMP && SEG_EMP.length;
    var segs = custom ? SEG_EMP : (vertical !== 'textil' && db && db.segmentos && db.segmentos.length) ? db.segmentos : base.segmentos;
    return Object.assign({}, base, { segmentos: segs, regras: !custom && base.regras && base.regras.length ? base.regras : autoRegras(segs) });
  }
  function aplicaPacote(vertical){
    var pk = packDe(vertical || 'textil'); PACOTE_ATUAL = pk;
    SEGMENTOS = pk.segmentos; REGRAS_SEG = pk.regras; ROTEIRO_SEG = pk.roteiros; ROTEIRO_GERAL = pk.geral; POSICIONAMENTO = pk.posic;
    BATTLE_PERG = Object.assign({}, (vertical || 'textil') === 'textil' ? {} : { 'ERP próprio': PACOTES.textil.battle['ERP próprio'], 'Planilhas': PACOTES.textil.battle['Planilhas'] }, pk.battle);
    LISTAS.erp.base = pk.erp.slice(); LISTAS.concorrente.base = pk.concorrente.slice();
    // segmento
    var sel = $('f-segmento'), v = sel.value;
    sel.innerHTML = '<option value="">—</option>' + pk.segmentos.map(function(x){ return '<option>' + escapeHtml(x) + '</option>'; }).join('');
    sel.value = v; if (v && sel.value !== v) sel.value = '';
    // textos e campos específicos
    var marca = marcaDaEmpresa();
    document.querySelectorAll('.emp-nome').forEach(function(e){ e.textContent = marca; });
    var set = function(id, t){ var e = $(id); if (e) { e.textContent = t; e.classList.toggle('hidden', !t); } };
    set('pkApresentacao', pk.apresentacao); set('pkAutoridade', pk.autoridade); set('pkSetor', pk.setor); set('pkAtuacao', pk.atuacao);
    $('f-sazonalidade').parentNode.classList.toggle('hidden', !pk.usaColecao);
    var prod = $('f-produto'), pv = prod.value;
    prod.innerHTML = '<option value="">—</option>' + pk.produtos.map(function(x){ return '<option>' + escapeHtml(x) + '</option>'; }).join('');
    prod.value = pv; if (pv && prod.value !== pv) prod.value = '';
    var lb = document.querySelector('label[for="f-stack"]'); if (lb) lb.textContent = pk.stack[0];
    $('f-stack').placeholder = pk.stack[1];
    renderSegRoteiro();
  }
  // Roteiros por tipo de negócio (rascunhos para validação). Formato compacto:
  // seg: [tema, [dores], abertura, [perguntas], gancho]. {empresa} é substituído na tela.
  (function(){
    function monta(spec){
      var roteiros = {};
      Object.keys(spec.segs).forEach(function(k){
        var s = spec.segs[k];
        roteiros[k] = { tema: s[0], dores: s[1], abertura: s[2], perguntas: s[3], gancho: s[4] };
      });
      var geral = { tema: 'Dor → Impacto → Prioridade', dores: [], abertura: spec.geral[0], perguntas: spec.geral[1], gancho: spec.geral[2] };
      return {
        nome: spec.nome, segmentos: Object.keys(spec.segs).concat(['Outro']), regras: [], roteiros: roteiros, geral: geral, posic: spec.posic,
        erp: spec.erp, concorrente: spec.erp.filter(function(x){ return x !== 'Nenhum' && x !== 'Oracle'; }),
        battle: { 'TOTVS': PERG_GENERICAS_ERP, 'Senior': PERG_GENERICAS_ERP }, usaColecao: false, produtos: ['Solução completa', 'Módulo específico'],
        stack: ['Sistemas complementares', spec.stack], apresentacao: 'Somos uma empresa de tecnologia de gestão para ' + spec.para + '.', autoridade: '',
        setor: 'Qual setor você atua? Qual o segmento dentro de ' + spec.para + '?', atuacao: spec.atuacao
      };
    }
    var ERP_BASE = ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'];
    var G3 = function(a, b, c){ return [a, b, c]; };

    PACOTES.agro = monta({ nome: 'Agro', para: 'o agronegócio', posic: 'No agro, margem depende de custo por safra, controle de insumos e rastreabilidade. Ajudamos a conectar campo, estoque e financeiro.',
      erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Siagri', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: telemetria, agricultura de precisão...', atuacao: 'Atuação — lavoura, pecuária, agroindústria, insumos ou mais de uma?',
      geral: G3('Trabalhamos com tecnologia de gestão para o agronegócio. Como a {empresa} acompanha custos, estoque de insumos e resultado por safra hoje?', ['Qual o maior desafio hoje: custo por safra, estoque, financeiro ou rastreabilidade?', 'Como isso afeta margem e planejamento?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe o custo real por hectare ou por animal na {empresa}, fechado por safra?'),
      segs: {
        'Agricultura': ['Custo por safra, insumos e rastreabilidade', ['Custo por talhão/safra pouco confiável', 'Estoque de insumos sem controle', 'Planejamento de safra em planilha', 'Rastreabilidade para exigências de compradores'], 'Ajudamos produtores a conectar campo, estoque de insumos e financeiro. O ponto crítico costuma ser fechar o custo real por safra. Como a {empresa} faz isso hoje?', ['Como vocês apuram o custo por talhão ou por safra?', 'Como controlam compra e consumo de insumos?', 'Como é feito o planejamento e o acompanhamento da safra?'], 'Ao fim da safra, você confia no custo por hectare que aparece hoje na {empresa}?'],
        'Pecuária': ['Controle de rebanho, custo de produção e ganho de peso', ['Controle de rebanho e manejo em caderno ou planilha', 'Custo de produção por animal/lote desconhecido', 'Sanidade e rastreabilidade manuais'], 'Atuamos com gestão para a pecuária, ligando rebanho, custo e financeiro. Como a {empresa} acompanha custo e desempenho por lote?', ['Como é controlado o rebanho e o manejo?', 'Vocês sabem o custo por arroba ou por litro produzido?', 'Como registram sanidade e movimentação?'], 'Você sabe qual lote ou categoria dá mais margem na {empresa}?'],
        'Agroindústria': ['Produção, rendimento e rastreabilidade do lote', ['Rendimento e perdas pouco visíveis', 'Rastreabilidade de lote incompleta', 'Custo industrial por produto impreciso', 'Compra de matéria-prima desconectada da produção'], 'Trabalhamos com gestão para agroindústrias, da matéria-prima ao produto acabado. Como a {empresa} controla rendimento e rastreabilidade hoje?', ['Como medem rendimento e perdas por lote?', 'Conseguem rastrear um produto até a origem?', 'Como planejam a compra de matéria-prima?'], 'Se um cliente pedir a origem de um lote hoje, em quanto tempo a {empresa} responde?'],
        'Cooperativa': ['Cooperados, entregas e rateio', ['Controle de cooperados e produção recebida manual', 'Rateio e prestação de contas demorados', 'Gestão de armazéns e recebimento sem integração'], 'Apoiamos cooperativas a organizar cooperados, recebimento e financeiro numa gestão só. Como a {empresa} controla isso?', ['Como registram a entrega de cada cooperado?', 'Quanto tempo leva o fechamento e o rateio?', 'Como é a gestão de armazéns e logística?'], 'Quanto tempo a {empresa} leva para prestar contas ao cooperado após o fechamento?'],
        'Insumos e revenda': ['Estoque, crédito ao produtor e sazonalidade', ['Estoque com picos de safra sem previsão', 'Crédito e inadimplência do produtor', 'Receituário e controle fiscal complexos'], 'Ajudamos revendas agrícolas a controlar estoque sazonal, crédito e fiscal. Como a {empresa} lida com a safra hoje?', ['Como planejam estoque para a safra?', 'Como analisam e acompanham o crédito do produtor?', 'Como controlam receituário e obrigações fiscais?'], 'Na alta da safra, o estoque da {empresa} acompanha a demanda ou sobra e falta?']
      } });

    PACOTES.logistica = monta({ nome: 'Logística', para: 'logística e transporte', posic: 'Na logística, margem está em ocupação, prazo e custo por entrega. Ajudamos a conectar operação, frota e financeiro.',
      erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: TMS, WMS, rastreamento...', atuacao: 'Atuação — transporte, armazenagem, frota, last mile ou mais de uma?',
      geral: G3('Atuamos com tecnologia de gestão para logística. Como a {empresa} controla custo por entrega, ocupação e prazo hoje?', ['Qual o maior gargalo: roteirização, custo, prazo ou faturamento?', 'Como isso afeta margem e nível de serviço?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe o custo real por entrega ou por viagem na {empresa}?'),
      segs: {
        'Transportadora': ['Custo por viagem, frete e faturamento', ['Custo por viagem e margem por cliente desconhecidos', 'CT-e, MDF-e e faturamento manuais', 'Ocupação e retorno vazio altos', 'Cobrança de frete e conciliação demorada'], 'Trabalhamos com gestão para transportadoras. O ponto crítico costuma ser saber a margem real por viagem e por cliente. Como a {empresa} apura isso?', ['Como calculam custo e margem por viagem?', 'Como é a emissão fiscal e o faturamento do frete?', 'Qual a taxa de ocupação e de retorno vazio?'], 'Qual cliente ou rota deixa mais margem na {empresa}, e qual consome mais do que retorna?'],
        'Operador logístico': ['Contratos, SLAs e armazenagem multi-cliente', ['Cobrança por serviço prestado manual', 'Controle de estoque de vários clientes', 'SLA e indicadores sem visão única'], 'Apoiamos operadores logísticos a faturar corretamente cada serviço e controlar estoque de múltiplos clientes. Como a {empresa} faz isso?', ['Como apuram e cobram cada serviço por cliente?', 'Como separam o estoque de cada cliente?', 'Como medem SLA e produtividade?'], 'Você tem certeza de que está cobrando tudo o que a {empresa} executa para cada cliente?'],
        'Armazenagem / WMS': ['Endereçamento, acuracidade e produtividade', ['Acuracidade de inventário baixa', 'Separação e conferência com retrabalho', 'Endereçamento sem otimização', 'Prazo de expedição acima do desejado'], 'Atuamos com gestão de armazéns. Acuracidade e produtividade da separação são os pontos mais sensíveis. Como é o armazém da {empresa} hoje?', ['Qual a acuracidade do estoque e como inventariam?', 'Como é feita a separação e a conferência?', 'Qual o tempo médio entre pedido e expedição?'], 'Se eu pedir a posição exata de um item agora, em quanto tempo a {empresa} responde?'],
        'Gestão de frotas': ['Manutenção, consumo e custo por km', ['Manutenção corretiva em excesso', 'Consumo e custo por km sem controle', 'Documentação e multas dispersas'], 'Ajudamos a controlar custo e disponibilidade da frota. Como a {empresa} gerencia manutenção e consumo hoje?', ['Como planejam manutenção preventiva?', 'Sabem o custo por km de cada veículo?', 'Como controlam documentação e multas?'], 'Quanto da frota da {empresa} está parada por manutenção que poderia ser prevista?'],
        'Courier / last mile': ['Roteirização, comprovação e custo por entrega', ['Rotas sem otimização', 'Comprovação de entrega e ocorrências manuais', 'Custo por entrega e por entregador pouco claro'], 'Apoiamos operações de last mile a roteirizar, comprovar e medir custo por entrega. Como a {empresa} faz isso hoje?', ['Como é feita a roteirização diária?', 'Como registram comprovação e ocorrências?', 'Conhecem o custo por entrega?'], 'Quantas entregas a mais por dia a {empresa} faria com uma rota realmente otimizada?']
      } });

    PACOTES.manufatura = monta({ nome: 'Manufatura', para: 'a indústria e a manufatura', posic: 'Na manufatura, resultado depende de custo real, planejamento de produção e prazo. Ajudamos a ligar compras, chão de fábrica e financeiro.',
      erp: ERP_BASE, stack: 'Ex: MES, CAD, PCP, BI...', atuacao: 'Atuação — o que a empresa fabrica e para quais mercados?',
      geral: G3('Trabalhamos com gestão para a indústria. Como a {empresa} integra compras, produção, custo e entrega hoje?', ['Qual o maior desafio: custo, planejamento, qualidade ou prazo?', 'Como isso afeta margem e entrega?', 'É relevante o bastante para avaliar uma solução?'], 'Vocês confiam no custo que o sistema mostra hoje para precificar e negociar?'),
      segs: {
        'Metalmecânico': ['Roteiros, PCP e custo por ordem', ['Programação de produção em planilha', 'Custo por ordem de produção impreciso', 'Retrabalho e refugo sem rastreio', 'Prazo de entrega incerto'], 'Atuamos com gestão para metalmecânica. O desafio comum é planejar capacidade e apurar o custo real por ordem. Como a {empresa} faz isso?', ['Como programam a produção e a capacidade das máquinas?', 'Como apuram custo por ordem ou por peça?', 'Como controlam refugo e retrabalho?'], 'Você sabe o custo real de cada ordem fechada, com tudo o que entrou nela, na {empresa}?'],
        'Plásticos e embalagens': ['Ferramentas, lotes e perdas', ['Perda de material por setup e troca de ferramenta', 'Rastreabilidade por lote incompleta', 'Custo por produto distorcido pelo rateio', 'Pedidos urgentes quebrando o plano'], 'Trabalhamos com gestão para plásticos e embalagens. Perdas e setup costumam esconder margem. Como a {empresa} mede isso hoje?', ['Como controlam perdas e setup por máquina?', 'Como é a rastreabilidade por lote?', 'Como o custo por produto é apurado?'], 'Quanto da margem da {empresa} se perde em setup e refugo que o sistema não mostra?'],
        'Alimentos e bebidas': ['Lote, validade e rastreabilidade', ['Rastreabilidade de lote para recall', 'Controle de validade e perdas', 'Custo por receita/fórmula impreciso', 'Exigências sanitárias e fiscais'], 'Ajudamos indústrias de alimentos e bebidas com lote, validade e custo por fórmula. Como a {empresa} garante rastreabilidade hoje?', ['Em quanto tempo rastreiam um lote até o cliente?', 'Como controlam validade e perdas?', 'Como calculam custo por receita?'], 'Se houver um recall hoje, em quanto tempo a {empresa} localiza todos os lotes afetados?'],
        'Químico': ['Formulação, lote e conformidade', ['Controle de fórmulas e versões', 'Conformidade e documentação regulatória', 'Rastreabilidade de lote e validade', 'Custo de matéria-prima volátil'], 'Atuamos com gestão para indústria química: fórmula, lote e conformidade. Como a {empresa} controla isso?', ['Como gerenciam fórmulas e alterações?', 'Como garantem a conformidade e a documentação?', 'Como reagem à variação do custo de matéria-prima?'], 'A {empresa} consegue reprecificar rápido quando a matéria-prima muda?'],
        'Eletroeletrônico': ['Componentes, estrutura de produto e prazo', ['Estrutura de produto (BOM) desatualizada', 'Falta de componente parando a linha', 'Rastreabilidade por número de série', 'Assistência e garantia sem histórico'], 'Trabalhamos com gestão para eletroeletrônicos: componentes, estrutura de produto e rastreabilidade. Como a {empresa} planeja a compra de componentes?', ['Como mantêm a estrutura de produto atualizada?', 'Com que frequência a falta de componente para a linha?', 'Como rastreiam número de série e garantia?'], 'Quantas vezes por mês a linha da {empresa} para por falta de um componente?'],
        'Móveis': ['Pedidos sob medida, acabamentos e prazo', ['Variações de produto e acabamento complexas', 'Orçamento e custo de projeto sob medida', 'Prazo prometido x entregue', 'Estoque de chapas e ferragens'], 'Apoiamos indústrias moveleiras com variações de produto, custo e prazo. Como a {empresa} lida com pedidos sob medida?', ['Como orçam e apuram o custo de um projeto?', 'Como controlam o prazo prometido ao cliente?', 'Como gerenciam chapas, ferragens e sobras?'], 'O prazo que a {empresa} promete ao cliente é o que realmente cumpre?']
      } });

    PACOTES.varejo = monta({ nome: 'Varejo', para: 'o varejo', posic: 'No varejo, o resultado vem de ruptura baixa, margem por categoria e experiência omnichannel. Ajudamos a unir loja, estoque e financeiro.',
      erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Linx', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: PDV, e-commerce, fidelidade...', atuacao: 'Atuação — loja física, e-commerce, franquia ou mais de uma?',
      geral: G3('Atuamos com gestão para o varejo. Como a {empresa} acompanha estoque, vendas e margem por loja e por canal hoje?', ['Qual o maior desafio: ruptura, margem, reposição ou visão consolidada?', 'Como isso afeta venda e margem?', 'É relevante o bastante para avaliar uma solução?'], 'Se eu perguntar a ruptura da semana na {empresa}, você consegue responder em minutos?'),
      segs: {
        'Supermercado': ['Ruptura, perdas e margem por categoria', ['Ruptura de itens de alto giro', 'Perdas e quebras sem apuração', 'Precificação e promoções sem margem', 'Fiscal e tributação complexos'], 'Trabalhamos com gestão para supermercados. Ruptura e perdas corroem a margem sem aparecer no relatório. Como a {empresa} mede isso?', ['Como controlam ruptura nos itens principais?', 'Como apuram perdas e quebras por seção?', 'Como acompanham a margem das promoções?'], 'Quanto a {empresa} perde por mês em ruptura e quebra que não aparece nos números?'],
        'Moda e vestuário': ['Grade, coleção e giro por loja', ['Grade (tamanho e cor) desbalanceada entre lojas', 'Liquidação de fim de coleção sem planejamento', 'Reposição manual', 'Visão única de loja física e e-commerce'], 'Atuamos com gestão para moda: grade, coleção e giro por loja. Como a {empresa} distribui e repõe os produtos entre lojas?', ['Como decidem a distribuição de grade por loja?', 'Como planejam liquidação e fim de coleção?', 'O estoque do e-commerce e das lojas é único?'], 'Qual a porcentagem de peças da {empresa} que acabam em liquidação por estarem na loja errada?'],
        'Home center / materiais': ['Mix grande, orçamento e entrega', ['Mix de milhares de itens difícil de controlar', 'Orçamento e conversão de obras', 'Entrega e logística de itens volumosos', 'Crédito a clientes e construtoras'], 'Ajudamos home centers e lojas de materiais com mix, orçamento e entrega. Como a {empresa} controla o estoque e converte orçamentos?', ['Como controlam o estoque de um mix tão grande?', 'Quanto dos orçamentos viram venda e como acompanham?', 'Como organizam as entregas?'], 'Quantos orçamentos da {empresa} se perdem por falta de acompanhamento ou prazo?'],
        'Rede / franquia': ['Padronização, repasses e visão consolidada', ['Visão consolidada de lojas e franqueados', 'Royalties e repasses manuais', 'Padronização de preço e processo', 'Abastecimento da rede'], 'Trabalhamos com gestão para redes e franquias: visão única e repasses automáticos. Como a {empresa} consolida a operação das unidades?', ['Como consolidam resultados de lojas e franqueados?', 'Como calculam royalties e repasses?', 'Como padronizam preço e abastecimento?'], 'Em quanto tempo a {empresa} fecha o consolidado da rede após o mês?'],
        'Posto de combustível': ['Conveniência, abastecimento e conciliação', ['Conciliação de abastecimento e caixa', 'Controle de tanque e perdas', 'Conveniência e loja sem gestão de estoque', 'Fiscal de combustíveis'], 'Atuamos com gestão para postos: combustível, conveniência e financeiro. Como a {empresa} concilia abastecimento, tanque e caixa?', ['Como conciliam bomba, tanque e caixa?', 'Como controlam a conveniência?', 'Como acompanham a margem por produto?'], 'A {empresa} sabe hoje a diferença real entre o que entrou no tanque e o que foi vendido?'],
        'Automotivo': ['Peças, oficina e giro', ['Estoque de peças com giro lento', 'Ordens de serviço e comissões manuais', 'Garantia e histórico do veículo', 'Compras emergenciais com custo alto'], 'Apoiamos o setor automotivo com peças, oficina e vendas numa gestão só. Como a {empresa} controla estoque de peças e ordens de serviço?', ['Como controlam o giro e a falta de peças?', 'Como funciona a ordem de serviço até o faturamento?', 'Como registram garantia e histórico?'], 'Quanto capital da {empresa} está parado em peças que quase não giram?']
      } });

    PACOTES.servicos = monta({ nome: 'Prestadores de serviços', para: 'prestadores de serviços', posic: 'Em serviços, margem depende de horas bem alocadas, contratos e faturamento correto. Ajudamos a ligar projeto, tempo e financeiro.',
      erp: ['TOTVS', 'Senior', 'Sankhya', 'SAP', 'Omie', 'Conta Azul', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: CRM, gestão de projetos, BI...', atuacao: 'Atuação — tipo de serviço e perfil de cliente?',
      geral: G3('Atuamos com gestão para empresas de serviços. Como a {empresa} controla contratos, horas e faturamento hoje?', ['Qual o maior desafio: rentabilidade por contrato, alocação, faturamento ou caixa?', 'Como isso afeta margem?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe a rentabilidade real de cada contrato ou projeto da {empresa}?'),
      segs: {
        'Consultoria': ['Horas, projetos e rentabilidade', ['Horas lançadas tarde ou incompletas', 'Rentabilidade por projeto desconhecida', 'Propostas e escopo desalinhados', 'Faturamento atrasado'], 'Trabalhamos com gestão para consultorias: horas, projeto e faturamento. Como a {empresa} apura a rentabilidade de cada projeto?', ['Como registram horas e custo por projeto?', 'Como acompanham escopo contra o contratado?', 'Quanto tempo entre entregar e faturar?'], 'Qual projeto deu mais margem na {empresa} no último ano, e qual consumiu mais do que retornou?'],
        'TI e software': ['Contratos recorrentes, projetos e suporte', ['Receita recorrente e renovações sem controle', 'Horas de projeto e suporte misturadas', 'Faturamento de contratos manual', 'Churn sem visibilidade'], 'Ajudamos empresas de TI e software com contratos recorrentes e projetos num só lugar. Como a {empresa} controla renovações e rentabilidade?', ['Como acompanham renovação e reajuste de contratos?', 'Como separam horas de projeto e de suporte?', 'Como medem churn e margem por cliente?'], 'Quanto da receita recorrente da {empresa} está em contratos que vencem sem ninguém acompanhar?'],
        'Manutenção e assistência': ['Ordens de serviço, equipes em campo e peças', ['Ordens de serviço em papel', 'Peças e ferramentas sem controle por equipe', 'Retrabalho e visitas repetidas', 'Faturamento atrasado do serviço executado'], 'Apoiamos empresas de manutenção e assistência com ordens de serviço, equipes em campo e peças. Como a {empresa} controla isso?', ['Como as ordens de serviço chegam e voltam do campo?', 'Como controlam peças por equipe?', 'Qual a taxa de retorno ao mesmo cliente?'], 'Quantas visitas repetidas por mês a {empresa} faz por falta de peça ou informação?'],
        'Facilities': ['Contratos, postos e escalas', ['Escalas e postos de trabalho em planilha', 'Medição e faturamento por contrato', 'Rentabilidade por posto desconhecida', 'Folha e encargos desalinhados do contrato'], 'Trabalhamos com gestão para facilities: contratos, postos e escalas. Como a {empresa} apura a rentabilidade por contrato?', ['Como controlam postos e escalas?', 'Como fazem a medição e o faturamento?', 'Sabem a margem por contrato?'], 'A {empresa} sabe quais contratos dão prejuízo depois de contar a folha e os encargos?'],
        'Contabilidade / BPO': ['Carteira de clientes, rotinas e produtividade', ['Rotinas e prazos fiscais por cliente', 'Produtividade da equipe sem medição', 'Cobrança de honorários e reajustes', 'Documentos dos clientes dispersos'], 'Atuamos com gestão para contabilidade e BPO: rotinas, prazos e honorários. Como a {empresa} controla a carga por cliente?', ['Como acompanham prazos e entregas por cliente?', 'Como medem a produtividade da equipe?', 'Como reajustam e cobram honorários?'], 'Quanto tempo a equipe da {empresa} gasta por cliente e esse tempo está coberto pelo honorário?']
      } });

    PACOTES.educacional = monta({ nome: 'Educacional', para: 'instituições de ensino', posic: 'Em educação, o resultado depende de matrícula, retenção e inadimplência sob controle. Ajudamos a unir acadêmico, financeiro e secretaria.',
      erp: ['TOTVS', 'Senior', 'SAP', 'Lyceum', 'Sophia', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: LMS, portal do aluno, CRM...', atuacao: 'Atuação — nível de ensino e porte da instituição?',
      geral: G3('Atuamos com gestão para instituições de ensino. Como a {empresa} integra matrícula, financeiro e acadêmico hoje?', ['Qual o maior desafio: captação, retenção, inadimplência ou rotina da secretaria?', 'Como isso afeta receita?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe quanto a {empresa} perde por evasão e inadimplência a cada período?'),
      segs: {
        'Escola básica': ['Matrícula, mensalidades e comunicação com famílias', ['Mensalidades e inadimplência manuais', 'Rematrícula sem acompanhamento', 'Comunicação com famílias dispersa', 'Documentação acadêmica em papel'], 'Trabalhamos com gestão para escolas: matrícula, mensalidade e acadêmico. Como a {empresa} acompanha rematrícula e inadimplência?', ['Como controlam rematrícula e evasão?', 'Como é a cobrança de mensalidades?', 'Como se comunicam com as famílias?'], 'Quantos alunos a {empresa} perdeu no último ano por falta de acompanhamento?'],
        'Ensino superior': ['Processos acadêmicos, FIES/bolsas e regulação', ['Processos acadêmicos complexos e burocráticos', 'Bolsas, FIES e convênios no financeiro', 'Evasão e inadimplência altas', 'Indicadores para MEC e regulação'], 'Atuamos com gestão para ensino superior: acadêmico, financeiro e regulação num fluxo só. Como a {empresa} lida com bolsas e evasão?', ['Como controlam bolsas, convênios e financiamentos?', 'Como acompanham evasão por curso?', 'Como geram os dados para regulação?'], 'Se eu perguntar a evasão por curso hoje, a {empresa} consegue responder na hora?'],
        'Curso técnico / idiomas': ['Turmas, horários e captação', ['Montagem de turmas e horários manual', 'Captação e matrícula sem funil', 'Frequência e desempenho dispersos', 'Cobrança recorrente'], 'Apoiamos cursos técnicos e de idiomas a organizar turmas, captação e cobrança. Como a {empresa} monta e acompanha as turmas?', ['Como organizam turmas e horários?', 'Como acompanham o funil de matrícula?', 'Como controlam frequência e inadimplência?'], 'Quantas turmas da {empresa} fecham abaixo da capacidade por falha de captação?'],
        'EAD': ['Plataforma, engajamento e certificação', ['Engajamento e evasão sem medição', 'Integração entre plataforma e financeiro', 'Emissão de certificados manual', 'Suporte ao aluno escalável'], 'Trabalhamos com gestão para EAD: matrícula, plataforma e financeiro integrados. Como a {empresa} mede engajamento e evasão?', ['Como medem engajamento e conclusão?', 'A plataforma conversa com o financeiro?', 'Como emitem certificados e atendem os alunos?'], 'Qual a taxa de conclusão dos cursos da {empresa} e o que mais impacta nela?']
      } });

    PACOTES.hospitalidade = monta({ nome: 'Hospitalidade', para: 'hotelaria e hospitalidade', posic: 'Na hospitalidade, receita vem de ocupação, diária média e eficiência da operação. Ajudamos a unir reservas, governança e financeiro.',
      erp: ['TOTVS', 'Senior', 'SAP', 'Opera (Oracle)', 'Hits', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: channel manager, PMS, motor de reservas...', atuacao: 'Atuação — tipo de meio de hospedagem e nº de unidades?',
      geral: G3('Atuamos com gestão para hospedagem. Como a {empresa} integra reservas, hóspedes, consumo e financeiro hoje?', ['Qual o maior desafio: ocupação, canais de venda, custos ou conciliação?', 'Como isso afeta receita por quarto?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe a diária média e a receita por quarto disponível da {empresa} por canal?'),
      segs: {
        'Hotel': ['Reservas, canais e receita por quarto', ['Canais de venda e tarifas desalinhados', 'Overbooking e inconsistência de reservas', 'Consumo de hóspedes lançado manualmente', 'Conciliação com operadoras de cartão e OTAs'], 'Trabalhamos com gestão hoteleira: reservas, consumo e financeiro. Como a {empresa} sincroniza canais e fecha a conta do hóspede?', ['Como sincronizam reservas entre canais?', 'Como lançam e fecham o consumo?', 'Como conciliam recebimentos de OTAs?'], 'Quantas reservas por mês a {empresa} perde por inconsistência entre canais?'],
        'Resort': ['Múltiplos pontos de venda e all-inclusive', ['Consumo em vários pontos de venda sem integração', 'Estoque de alimentos e bebidas', 'Eventos e pacotes complexos', 'Custo por hóspede desconhecido'], 'Atuamos com gestão para resorts: vários pontos de venda, estoque e pacotes. Como a {empresa} integra os pontos de consumo?', ['Como integram bares, restaurantes e atividades ao hóspede?', 'Como controlam estoque de alimentos e bebidas?', 'Sabem o custo por hóspede?'], 'Você sabe o custo real de um hóspede all-inclusive na {empresa}?'],
        'Pousada': ['Reservas diretas e rotina enxuta', ['Reservas por WhatsApp e planilha', 'Dependência de OTAs e comissões', 'Controle de caixa e consumo informal'], 'Apoiamos pousadas a organizar reservas e caixa sem complicar a rotina. Como a {empresa} controla reservas e recebimentos?', ['Como registram as reservas?', 'Qual parte vem de OTAs e quanto pagam de comissão?', 'Como fecham o caixa e o consumo?'], 'Quanto a {empresa} paga de comissão que reservas diretas evitariam?'],
        'Hostel / alojamento': ['Camas, rotatividade e eventos', ['Disponibilidade por cama e quarto compartilhado', 'Alta rotatividade e check-in manual', 'Consumo e eventos sem controle'], 'Atuamos com gestão para hostels e alojamentos, com alta rotatividade de hóspedes. Como a {empresa} controla ocupação por cama?', ['Como controlam disponibilidade por cama?', 'Como fazem check-in e check-out?', 'Como registram consumo e eventos?'], 'Quanto tempo a recepção da {empresa} gasta por check-in e quanto poderia ser automático?']
      } });

    PACOTES.construcao = monta({ nome: 'Construção', para: 'construção e incorporação', posic: 'Na construção, margem depende de orçamento fiel à obra, compras no prazo e medição correta. Ajudamos a ligar obra, suprimentos e financeiro.',
      erp: ['TOTVS', 'Senior', 'Sienge', 'SAP', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: BIM, orçamento, gestão de obras...', atuacao: 'Atuação — tipo de obra e quantidade de obras simultâneas?',
      geral: G3('Atuamos com gestão para construção. Como a {empresa} controla orçamento, compras e medição de obra hoje?', ['Qual o maior desafio: estouro de custo, prazo, compras ou fluxo de caixa?', 'Como isso afeta margem da obra?', 'É relevante o bastante para avaliar uma solução?'], 'Você sabe, hoje, o custo realizado contra o orçado de cada obra da {empresa}?'),
      segs: {
        'Construtora': ['Orçamento x realizado e suprimentos', ['Custo realizado x orçado só no fim da obra', 'Compras fora do prazo e sem cotação', 'Medição de empreiteiros manual', 'Fluxo de caixa por obra desconhecido'], 'Trabalhamos com gestão para construtoras: orçamento, compras e medição. Como a {empresa} acompanha o custo realizado durante a obra?', ['Quando veem o custo real contra o orçado?', 'Como fazem cotação e compra de materiais?', 'Como medem e pagam empreiteiros?'], 'Quando a {empresa} descobre que uma obra estourou o orçamento: durante ou depois?'],
        'Incorporadora': ['Vendas, financiamento e fluxo do empreendimento', ['Fluxo de caixa do empreendimento incerto', 'Vendas, contratos e repasses em sistemas distintos', 'Distratos e inadimplência de compradores', 'Prestação de contas a investidores'], 'Atuamos com incorporadoras: vendas, contratos e fluxo de caixa do empreendimento. Como a {empresa} acompanha a saúde financeira de cada projeto?', ['Como projetam o fluxo de caixa de cada empreendimento?', 'Como controlam contratos, parcelas e distratos?', 'Como prestam contas a sócios e investidores?'], 'A {empresa} enxerga hoje o fluxo de cada empreendimento em tempo real?'],
        'Empreiteira': ['Contratos, medições e margem por obra', ['Contratos e aditivos dispersos', 'Medição e faturamento atrasados', 'Mão de obra e custo por obra', 'Retenções e garantias controladas à mão'], 'Apoiamos empreiteiras com contratos, medição e margem por obra. Como a {empresa} controla medição e faturamento?', ['Como acompanham contratos e aditivos?', 'Quanto tempo entre medir e faturar?', 'Sabem a margem por obra?'], 'Quanto de medição a {empresa} deixa de faturar no mês por atraso de processo?'],
        'Engenharia / obras': ['Projetos, cronograma e custo', ['Cronograma e custo desconectados', 'Orçamentos de várias versões', 'Controle de horas e equipamentos', 'Diário de obra manual'], 'Atuamos com gestão para engenharia e obras, ligando cronograma, custo e equipe. Como a {empresa} integra isso?', ['Como acompanham cronograma e custo juntos?', 'Como controlam horas e equipamentos?', 'Como registram o diário de obra?'], 'Se uma etapa atrasa, a {empresa} enxerga logo o impacto no custo?']
      } });

    PACOTES.saude = monta({ nome: 'Saúde', para: 'o setor de saúde', posic: 'Na saúde, o resultado depende de faturamento sem glosa, ocupação e rastreabilidade. Ajudamos a ligar assistência, faturamento e suprimentos.',
      erp: ['TOTVS', 'Senior', 'SAP', 'Tasy', 'MV', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: prontuário, PACS, faturamento de convênios...', atuacao: 'Atuação — tipo de unidade e convênios atendidos?',
      geral: G3('Atuamos com gestão para o setor de saúde. Como a {empresa} integra atendimento, faturamento e suprimentos hoje?', ['Qual o maior desafio: glosas, ocupação, suprimentos ou fechamento financeiro?', 'Como isso afeta o resultado?', 'É relevante o bastante para avaliar uma solução?'], 'Quanto a {empresa} perde por mês em glosas e faturamento que poderia ser evitado?'),
      segs: {
        'Hospital': ['Faturamento hospitalar, glosas e suprimentos', ['Glosas e faturamento de contas hospitalares', 'Estoque de materiais e medicamentos', 'Custo por procedimento e por paciente', 'Integração entre áreas assistenciais e financeiro'], 'Trabalhamos com gestão hospitalar: faturamento, suprimentos e custos. Como a {empresa} controla glosas e consumo de materiais?', ['Qual o índice de glosa e como tratam?', 'Como controlam materiais e medicamentos por paciente?', 'Sabem o custo por procedimento?'], 'Quanto do faturamento da {empresa} volta como glosa que se evitaria com processo?'],
        'Clínica': ['Agenda, faturamento de convênios e recebimento', ['Agenda com faltas e encaixes manuais', 'Faturamento de convênios demorado', 'Particular e convênio sem controle unificado', 'Repasse a profissionais manual'], 'Atuamos com gestão de clínicas: agenda, convênios e repasse médico. Como a {empresa} controla agenda e faturamento?', ['Qual a taxa de falta e como reduzem?', 'Quanto tempo para faturar e receber convênios?', 'Como fazem repasse aos profissionais?'], 'Quantas consultas por mês a {empresa} perde por falta ou agenda mal aproveitada?'],
        'Laboratório': ['Amostras, rastreabilidade e faturamento', ['Rastreabilidade de amostra e lote', 'Integração com equipamentos', 'Faturamento de convênios e glosas', 'Prazos de laudo'], 'Apoiamos laboratórios com amostras, laudos e faturamento. Como a {empresa} rastreia amostra e controla prazo de laudo?', ['Como rastreiam cada amostra da coleta ao laudo?', 'Como integram os equipamentos ao sistema?', 'Como controlam o faturamento e glosas?'], 'A {empresa} cumpre o prazo de laudo prometido e sabe medir isso?'],
        'Operadora de saúde': ['Beneficiários, sinistralidade e autorizações', ['Sinistralidade e custo médico sem visão ágil', 'Autorizações e contas médicas manuais', 'Cadastro de beneficiários e cobrança', 'Reajuste e regulação (ANS)'], 'Trabalhamos com gestão para operadoras: beneficiários, sinistralidade e contas médicas. Como a {empresa} acompanha a sinistralidade?', ['Com que frequência medem a sinistralidade?', 'Como tratam autorizações e contas médicas?', 'Como atendem as obrigações com a ANS?'], 'Em quanto tempo a {empresa} enxerga o impacto de um aumento de sinistros no resultado?'],
        'Odontologia': ['Agenda, orçamento e recebimento', ['Orçamentos de tratamento sem acompanhamento', 'Agenda e faltas', 'Repasse e comissão a dentistas', 'Estoque de materiais'], 'Atuamos com gestão para clínicas odontológicas: agenda, orçamentos e repasses. Como a {empresa} acompanha orçamentos aprovados?', ['Quantos orçamentos viram tratamento e como acompanham?', 'Como controlam agenda e faltas?', 'Como calculam repasse a dentistas?'], 'Quantos orçamentos aprovados a {empresa} deixa de iniciar por falta de acompanhamento?']
      } });

    PACOTES.juridico = monta({ nome: 'Jurídico', para: 'o setor jurídico', posic: 'No jurídico, valor está em prazos cumpridos, processos organizados e honorários bem cobrados. Ajudamos a ligar processo, prazo e financeiro.',
      erp: ['TOTVS', 'Senior', 'Projuris', 'Legal One', 'Astrea', 'ADVBOX', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: controle de processos, GED, CRM jurídico...', atuacao: 'Atuação — áreas do direito e porte da equipe?',
      geral: G3('Atuamos com gestão para o setor jurídico. Como a {empresa} controla prazos, processos e honorários hoje?', ['Qual o maior desafio: prazos, volume de processos, honorários ou relatórios?', 'Como isso afeta risco e receita?', 'É relevante o bastante para avaliar uma solução?'], 'Você consegue garantir que nenhum prazo processual da {empresa} dependa de planilha ou da memória de alguém?'),
      segs: {
        'Escritório de advocacia': ['Prazos, honorários e rentabilidade por caso', ['Prazos e audiências em agenda dispersa', 'Honorários e timesheet manuais', 'Rentabilidade por cliente e área desconhecida', 'Documentos e petições sem controle de versão'], 'Trabalhamos com gestão para escritórios de advocacia: prazos, honorários e documentos. Como a {empresa} controla prazos e cobrança?', ['Como garantem o controle de prazos e audiências?', 'Como apuram horas e honorários por cliente?', 'Sabem a rentabilidade por área e por cliente?'], 'Quanto de honorário a {empresa} deixa de cobrar por falta de registro de horas ou êxito?'],
        'Departamento jurídico': ['Contencioso, contratos e provisões', ['Volume de processos e prazos sem painel', 'Contratos e vencimentos dispersos', 'Provisão e risco sem visão consolidada', 'Dependência de escritórios externos sem indicadores'], 'Atuamos com departamentos jurídicos: contencioso, contratos e risco. Como a {empresa} consolida processos e provisões?', ['Como acompanham o volume e o risco do contencioso?', 'Como controlam vencimentos de contratos?', 'Como medem o desempenho de escritórios externos?'], 'Em quanto tempo a {empresa} sabe o valor total provisionado e o risco por tipo de ação?'],
        'Cartório': ['Atos, prazos e conformidade', ['Atos, selos e prazos normativos', 'Fluxo de atendimento e protocolo', 'Livros e guarda de documentos', 'Conformidade e prestação de contas'], 'Apoiamos cartórios com atos, prazos e conformidade. Como a {empresa} controla protocolo e prazos hoje?', ['Como controlam o fluxo de protocolo e prazo dos atos?', 'Como guardam e consultam livros e documentos?', 'Como cumprem prestações de contas exigidas?'], 'Quanto tempo a equipe da {empresa} gasta procurando documentos e acompanhando prazos manualmente?']
      } });

    PACOTES.financeiro = monta({ nome: 'Financial Services', para: 'serviços financeiros', posic: 'Em serviços financeiros, resultado depende de risco controlado, conformidade e eficiência operacional. Ajudamos a ligar contratos, risco e contabilidade.',
      erp: ['TOTVS', 'Senior', 'SAP', 'Oracle', 'ERP próprio', 'Planilhas', 'Nenhum'], stack: 'Ex: core bancário, motor de crédito, BI...', atuacao: 'Atuação — tipo de instituição e produtos oferecidos?',
      geral: G3('Atuamos com gestão para serviços financeiros. Como a {empresa} integra contratos, risco, conformidade e contabilidade hoje?', ['Qual o maior desafio: risco, conformidade, operação ou relatórios regulatórios?', 'Como isso afeta resultado e exposição?', 'É relevante o bastante para avaliar uma solução?'], 'Em quanto tempo a {empresa} consolida a exposição de risco e gera os relatórios regulatórios?'),
      segs: {
        'Banco / cooperativa de crédito': ['Carteira, risco e prestação de contas', ['Carteira de crédito e inadimplência sem visão ágil', 'Relatórios regulatórios trabalhosos', 'Cooperados e produtos em sistemas separados', 'Conciliação contábil'], 'Trabalhamos com gestão para bancos e cooperativas: carteira, risco e contabilidade. Como a {empresa} acompanha inadimplência e gera relatórios regulatórios?', ['Como monitoram a carteira e a inadimplência?', 'Quanto esforço leva o fechamento regulatório?', 'Os produtos conversam com a contabilidade?'], 'Quanto tempo a {empresa} leva para consolidar a carteira após o fechamento do dia?'],
        'Financeira / fintech': ['Originação, escalabilidade e conformidade', ['Originação e análise de crédito manuais', 'Escalar sem aumentar a equipe operacional', 'Conciliação e cobrança', 'Conformidade e prevenção a fraudes'], 'Apoiamos financeiras e fintechs a escalar a operação com conformidade. Como a {empresa} lida com originação, cobrança e conciliação?', ['Como é o fluxo de originação até o desembolso?', 'Como automatizam cobrança e conciliação?', 'Como garantem conformidade e prevenção a fraude?'], 'A operação da {empresa} aguenta o dobro de volume sem dobrar a equipe?'],
        'Seguradora': ['Apólices, sinistros e comissões', ['Gestão de apólices e renovações', 'Sinistros e regulação lentos', 'Comissões e repasses manuais', 'Provisões técnicas e solvência'], 'Atuamos com seguradoras: apólice, sinistro e comissão. Como a {empresa} controla renovações e tempo de regulação de sinistros?', ['Como acompanham renovações de apólices?', 'Qual o prazo médio de regulação de um sinistro?', 'Como calculam e repassam comissões?'], 'Quantas apólices a {empresa} deixa de renovar por falta de acompanhamento?'],
        'Corretora': ['Carteira de clientes, comissões e conciliação', ['Carteira e renovações dispersas', 'Comissões de várias seguradoras conciliadas à mão', 'Cotações e propostas sem funil', 'Atendimento de sinistros do cliente'], 'Apoiamos corretoras com carteira, cotação e conciliação de comissões. Como a {empresa} concilia o que recebe de cada seguradora?', ['Como acompanham renovações da carteira?', 'Como conciliam comissões de várias seguradoras?', 'Como acompanham cotações até a emissão?'], 'A {empresa} sabe se recebeu todas as comissões a que tem direito neste mês?'],
        'Factoring / securitizadora': ['Operações, lastro e risco de sacado', ['Controle de títulos, lastro e vencimentos', 'Análise de risco do sacado e do cedente', 'Cobrança e liquidação', 'Conciliação e contabilidade'], 'Trabalhamos com factoring e securitizadoras: títulos, risco e liquidação. Como a {empresa} controla lastro e vencimentos?', ['Como controlam títulos, lastro e vencimentos?', 'Como analisam risco de cedente e sacado?', 'Como conciliam liquidações?'], 'Em quanto tempo a {empresa} identifica um título vencido e aciona a cobrança?']
      } });
  })();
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
  // ---------- PERFIL IDEAL (ICP) ----------
  // Critérios de referência (rascunho para validação): segmento do núcleo, faturamento e porte de usuários.
  var CRIT_CFG; // critérios da empresa (config_comercial, chave 'criterios'): { icp:{fatMin,usuarios}, qld_off:[ids] }
  function faixasFat(){ return ['Até R$5 milhões', 'R$5-20 milhões', 'R$20-50 milhões', 'R$50-80 milhões', 'R$80-150 milhões', 'R$150-250 milhões', 'Acima de R$250 milhões']; }
  function fatIdx(f){ if (f === 'Acima de R$50 milhões') return 3; return faixasFat().indexOf(f); } // faixa antiga conta como "a partir de R$50 mi"
  function ehSystextil(){ return !!(EMP && /syst[êe]xtil/i.test(EMP.nome || '')); }
  var GATILHO_NENHUM = 'Nenhum por enquanto';
  // Padrão Systêxtil: R$80 mi+, SC/PR/RS e gatilho de compra; demais empresas: R$20 mi+, sem UF/gatilho. Tudo editável em Equipe.
  function icpCfg(){
    var c = (CRIT_CFG && CRIT_CFG.icp) || {}, sys = ehSystextil();
    return { fatMin: c.fatMin != null ? Number(c.fatMin) : (sys ? 4 : 2), usuarios: c.usuarios != null ? Number(c.usuarios) : 10,
      ufs: Array.isArray(c.ufs) ? c.ufs : (sys ? ['SC', 'PR', 'RS'] : []), gatilho: c.gatilho != null ? !!c.gatilho : sys };
  }
  function icpTotal(){ var cfg = icpCfg(); return 3 + (cfg.ufs.length ? 1 : 0) + (cfg.gatilho ? 1 : 0); }
  async function carregaCriterios(){
    try { var r = await sb.from('config_comercial').select('value').eq('key', 'criterios').maybeSingle(); CRIT_CFG = (r.data && r.data.value) || {}; } catch (e) { CRIT_CFG = {}; }
    computeAndRender();
  }
  // d: { seg, fat, us, uf, gat, compl }. Faturamento fora da faixa conta se a complexidade operacional é alta (até 2 faixas abaixo).
  function icpItens(d){
    var cfg = icpCfg(), idx = fatIdx(d.fat), us = parseInt(d.us, 10);
    var fatOk = d.fat !== '' && idx >= 0 && (idx >= cfg.fatMin || (cfg.fatMin >= 3 && idx >= cfg.fatMin - 2 && Number(d.compl) === 2));
    var itens = [
      { k:'seg', nome: 'Segmento do núcleo', ok: !!d.seg && d.seg !== 'Outro', vazio: !d.seg },
      { k:'fat', nome: cfg.fatMin === 0 ? 'Faturamento informado' : 'Faturamento a partir de ' + faixasFat()[cfg.fatMin] + (cfg.fatMin >= 3 ? ' (ou complexidade alta)' : ''), ok: fatOk, vazio: !d.fat },
      { k:'us', nome: cfg.usuarios + '+ usuários previstos', ok: us >= cfg.usuarios, vazio: isNaN(us) }
    ];
    if (cfg.ufs.length) itens.push({ k:'uf', nome: 'UF: ' + cfg.ufs.join(', '), ok: cfg.ufs.indexOf(d.uf) >= 0, vazio: !d.uf });
    if (cfg.gatilho) itens.push({ k:'gat', nome: 'Gatilho de compra', ok: !!d.gat && d.gat !== GATILHO_NENHUM, vazio: !d.gat });
    return itens;
  }
  function icpAvalia(){
    var itens = icpItens({ seg: $('f-segmento').value, fat: $('f-faturamento').value, us: $('f-num-usuarios').value, uf: $('f-uf').value, gat: $('f-gatilho').value, compl: critValue('complexidade') });
    return { itens: itens, ok: itens.filter(function(i){ return i.ok; }).length, vazios: itens.filter(function(i){ return i.vazio; }).length };
  }
  function icpPontos(r){
    return icpItens({ seg: r.segmento, fat: r.faturamento_faixa || '', us: r.num_usuarios, uf: r.uf, gat: r.gatilho, compl: r.crit_complexidade }).filter(function(i){ return i.ok; }).length;
  }
  function renderIcp(r){
    var box = $('icpBox'); if (!box) return;
    var a = icpAvalia(), n = a.itens.length;
    if (a.vazios === n) { box.classList.add('hidden'); return; }
    var ideal = a.ok === n, msg = '';
    if (ideal && r.cls === 'A') msg = 'Perfil ideal e qualificado: prioridade máxima.';
    else if (ideal && r.cls !== 'I') msg = 'Perfil ideal com pontuação baixa: revise a qualificação, pode valer mais esforço.';
    else if (a.ok === n - 1 && a.itens.some(function(i){ return i.k === 'gat' && !i.ok && !i.vazio; })) msg = 'Perfil ideal, mas sem motivo para conversar agora: mantenha em nutrição e monitore expansão, troca de ERP ou sucessão.';
    else if (r.cls === 'A' && a.vazios === 0) msg = 'Qualificado, mas fora do perfil ideal: confirme o potencial antes de investir tempo.';
    box.className = 'icp-box ' + (ideal ? 'ok' : 'no');
    box.innerHTML = '<strong>Perfil ideal: ' + a.ok + '/' + n + '</strong> ' + a.itens.map(function(i){
      return '<span class="icp-it ' + (i.ok ? 'y' : (i.vazio ? 'v' : 'n')) + '">' + (i.ok ? '✓ ' : (i.vazio ? '… ' : '✗ ')) + escapeHtml(i.nome) + '</span>';
    }).join('') + (msg ? '<div class="icp-msg">' + escapeHtml(msg) + '</div>' : '');
  }
  ['f-segmento', 'f-faturamento', 'f-num-usuarios', 'f-uf', 'f-gatilho'].forEach(function(id){
    var e = $(id); if (e) { e.addEventListener('change', computeAndRender); e.addEventListener('input', computeAndRender); }
  });
  // ---------- RELATÓRIO DE QUALIDADE DOS DADOS ----------
  // sev: 1 crítico (bloqueia o processo), 2 importante (validar com o lead), 3 recomendado.
  var QLD_SEV = { 1: 'Crítico', 2: 'Importante', 3: 'Recomendado' };
  function qldVazio(v){ return v == null || String(v).trim() === ''; }
  var QLD_REGRAS = [
    { id:'cnpj', sev:1, nome:'CNPJ ausente ou inválido', abertas:true, lead:false, acao:'Use "Preencher pelo CNPJ" no cadastro para validar e completar os dados da empresa.', falha:function(r){ return String(r.cnpj || '').replace(/\D/g, '').length !== 14; } },
    { id:'contato', sev:1, nome:'Sem nome do contato', abertas:true, lead:true, acao:'Pergunte com quem você está falando e registre nome e cargo.', falha:function(r){ return qldVazio(r.contato); } },
    { id:'meio', sev:1, nome:'Sem e-mail e sem telefone', abertas:true, lead:true, acao:'Peça um e-mail ou telefone direto para manter o contato.', falha:function(r){ return qldVazio(r.contato_email) && qldVazio(r.contato_telefone); } },
    { id:'proximo', sev:1, nome:'Sem próximo contato agendado', abertas:true, lead:false, acao:'Agende a data do próximo contato no lead (use os atalhos de cadência).', falha:function(r){ return qldVazio(r.proxima_contato); } },
    { id:'atrasado', sev:1, nome:'Follow-up atrasado', abertas:true, lead:false, acao:'Faça o contato, registre a conversa e agende o próximo.', falha:function(r){ var h = new Date(); h.setHours(0,0,0,0); return !qldVazio(r.proxima_contato) && new Date(r.proxima_contato + 'T00:00:00') < h; } },
    { id:'motivo', sev:1, nome:'Perdida/descartada sem motivo', fechadas:true, lead:false, acao:'Registre o motivo da perda: alimenta o Painel e a decisão sobre produto e preço.', falha:function(r){ return (r.status === 'Perdida' || r.status === 'Descartada') && qldVazio(r.motivo_perda); } },
    { id:'concorrente', sev:2, nome:'Perdeu para concorrente sem informar qual', fechadas:true, lead:false, acao:'Informe o concorrente no lead.', falha:function(r){ return r.motivo_perda === 'Fechou com concorrente' && qldVazio(r.concorrente); } },
    { id:'cargo', sev:2, nome:'Cargo do contato não informado', abertas:true, lead:true, acao:'Confirme o cargo e se a pessoa decide ou influencia a compra.', falha:function(r){ return qldVazio(r.cargo); } },
    { id:'segmento', sev:2, nome:'Segmento não informado', abertas:true, lead:false, acao:'Defina o segmento: define o roteiro e o perfil ideal.', falha:function(r){ return qldVazio(r.segmento); } },
    { id:'erp', sev:2, nome:'ERP atual não informado', abertas:true, lead:true, acao:'Pergunte qual sistema usa hoje e o que falta nele.', falha:function(r){ return qldVazio(r.erp); } },
    { id:'fat', sev:2, nome:'Faturamento (faixa) não informado', abertas:true, lead:true, acao:'Valide a faixa de faturamento anual: define porte e prioridade.', falha:function(r){ return qldVazio(r.faturamento_faixa); } },
    { id:'usuarios', sev:2, nome:'Nº de usuários previstos não informado', abertas:true, lead:true, acao:'Pergunte quantas pessoas usariam o sistema.', falha:function(r){ return r.num_usuarios == null || r.num_usuarios === ''; } },
    { id:'produto', sev:3, nome:'Produto de interesse não informado', abertas:true, lead:true, acao:'Confirme o que o lead quer resolver e o produto de interesse.', falha:function(r){ return qldVazio(r.produto); } },
    { id:'prazo', sev:3, nome:'Prazo de decisão não informado', abertas:true, lead:true, acao:'Pergunte até quando pretende decidir e o que o motiva.', falha:function(r){ return qldVazio(r.timeline); } },
    { id:'incompleta', sev:3, nome:'Qualificação incompleta (critérios sem nota)', abertas:true, lead:true, acao:'Complete os critérios de pontuação na aba Qualificação.', falha:function(r){ return r.classificacao === 'I'; } },
    { id:'dores', sev:2, nome:'Dores do lead não registradas', abertas:true, lead:true, acao:'Pergunte quais dores o lead tem, o impacto e a prioridade (campo Dores no lead).', falha:function(r){ return ['Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura'].indexOf(r.etapa) >= 0 && !(Array.isArray(r.dores) && r.dores.length); } },
    { id:'fatlegado', sev:3, nome:'Faixa de faturamento antiga (Acima de R$50 milhões)', abertas:true, lead:true, acao:'Revalide o faturamento do lead nas novas faixas (R$50-80, 80-150, 150-250 ou acima de R$250 milhões).', falha:function(r){ return r.faturamento_faixa === 'Acima de R$50 milhões'; } },
    { id:'gatilho', sev:3, nome:'Gatilho de compra não informado', abertas:true, lead:true, acao:'Descubra o motivo concreto para conversar agora: expansão, troca de ERP, sucessão, dificuldade operacional ou fim de contrato.', falha:function(r){ return qldVazio(r.gatilho); } },
    { id:'visitadata', sev:1, nome:'Visita/qualificação sem data agendada', abertas:true, lead:false, acao:'Defina a data do compromisso no lead (campo Próximo contato) ou limpe o tipo.', falha:function(r){ return !qldVazio(r.proxima_tipo) && qldVazio(r.proxima_contato); } },
    { id:'visitahora', sev:2, nome:'Visita/demonstração/reunião sem horário', abertas:true, lead:false, acao:'Informe o horário combinado com o lead no campo Horário do lead.', falha:function(r){ return ['Visita','Demonstração','Reunião online'].indexOf(r.proxima_tipo) >= 0 && !qldVazio(r.proxima_contato) && qldVazio(r.proxima_hora); } },
    { id:'passo', sev:2, nome:'Sem próximo passo definido', abertas:true, lead:false, acao:'Descreva o próximo passo combinado com o lead.', falha:function(r){ return qldVazio(r.proximo_passo); } },
    { id:'valor', sev:2, nome:'Oportunidade avançada sem valor estimado', abertas:true, lead:true, acao:'Estime o valor da oportunidade: alimenta pipeline e previsão.', falha:function(r){ return ['Demonstração','Negociação','Proposta enviada','Aguardando assinatura'].indexOf(r.etapa) >= 0 && !(Number(r.valor_oportunidade) > 0); } },
    { id:'ganhavalor', sev:2, nome:'Ganha sem valor registrado', ganhas:true, lead:false, acao:'Registre o valor fechado para o ticket médio e as metas.', falha:function(r){ return r.status === 'Ganha' && !(Number(r.valor_oportunidade) > 0); } },
    { id:'canal', sev:3, nome:'Canal de origem não informado', abertas:true, lead:false, acao:'Informe a origem: mede quais canais trazem receita.', falha:function(r){ return qldVazio(r.canal); } },
    { id:'local', sev:3, nome:'Cidade/UF não informadas', abertas:true, lead:false, acao:'Complete a localização (o CNPJ preenche automaticamente).', falha:function(r){ return qldVazio(r.cidade) || qldVazio(r.uf); } },
    { id:'rascunho', sev:3, nome:'Rascunho parado há mais de 7 dias', abertas:true, lead:false, acao:'Avance o lead ou descarte com motivo.', falha:function(r){ return r.status === 'Rascunho' && (Date.now() - new Date(r.created_at)) / 86400000 > 7; } }
  ];
  function qldAplica(g, r){
    if (CRIT_CFG && CRIT_CFG.qld_off && CRIT_CFG.qld_off.indexOf(g.id) >= 0) return false;
    var st = r.status || 'Rascunho', aberta = st !== 'Ganha' && st !== 'Perdida' && st !== 'Descartada';
    return (g.abertas && aberta) || (g.fechadas && (st === 'Perdida' || st === 'Descartada')) || (g.ganhas && st === 'Ganha');
  }
  function qldAvalia(r){
    var lista = [];
    QLD_REGRAS.forEach(function(g){ if (qldAplica(g, r) && g.falha(r)) lista.push(g); });
    return lista;
  }
  var qldLinhas = {}, qldCsv = [];
  async function loadQualidade(){
    var st = $('qldStatus'); st.textContent = 'Analisando leads…';
    var res = await sb.from('leads').select('*').is('deleted_at', null).order('updated_at', { ascending: false }).limit(2000);
    if (res.error) { st.textContent = 'Não foi possível carregar agora.'; return; }
    var rows = res.data || [], filtro = $('qld-filtro').value, vendF = $('qld-vendedor').value;
    var vends = {}; rows.forEach(function(r){ vends[r.vendedor || '—'] = 1; });
    var selV = $('qld-vendedor'); if (selV.options.length <= 1 || selV.dataset.n !== String(Object.keys(vends).length)) {
      selV.innerHTML = '<option value="">Todos os vendedores</option>' + Object.keys(vends).sort().map(function(v){ return '<option value="' + escapeHtml(v) + '">' + escapeHtml(vn(v)) + '</option>'; }).join('');
      selV.value = vendF; selV.dataset.n = String(Object.keys(vends).length);
    }
    if (vendF) rows = rows.filter(function(r){ return (r.vendedor || '—') === vendF; });
    var cont = {}, analisadas = 0, comCrit = 0, somaComp = 0, itens = [];
    qldLinhas = {};
    rows.forEach(function(r){
      var aplic = QLD_REGRAS.filter(function(g){ return qldAplica(g, r); });
      if (!aplic.length) return;
      analisadas++;
      var falhas = qldAvalia(r), peso = function(a){ return a.reduce(function(t, g){ return t + (4 - g.sev); }, 0); };
      var comp = Math.round((1 - peso(falhas) / peso(aplic)) * 100); somaComp += comp;
      if (falhas.some(function(g){ return g.sev === 1; })) comCrit++;
      falhas.forEach(function(g){ cont[g.id] = (cont[g.id] || 0) + 1; });
      if (falhas.length) { qldLinhas[r.id] = r; itens.push({ r:r, falhas:falhas, comp:comp, score:peso(falhas) }); }
    });
    if (filtro === 'crit') itens = itens.filter(function(i){ return i.falhas.some(function(g){ return g.sev === 1; }); });
    if (filtro === 'lead') itens = itens.filter(function(i){ return i.falhas.some(function(g){ return g.lead; }); });
    itens.sort(function(a, b){ return b.score - a.score; });
    qldCsv = itens;
    st.textContent = '';
    var kp = $('qldKpis'); kp.innerHTML = '';
    kp.appendChild(kpi(analisadas, 'leads analisados'));
    kp.appendChild(kpi(analisadas ? Math.round(somaComp / analisadas) + '%' : '—', 'completude média', null, false, 'Média ponderada: pendências críticas pesam mais'));
    kp.appendChild(kpi(comCrit, 'com pendência crítica', null, true));
    kp.appendChild(kpi(analisadas ? analisadas - itens.length : 0, 'sem nenhuma pendência', null, false, 'Considera o filtro atual'));
    var ordRegras = QLD_REGRAS.filter(function(g){ return cont[g.id]; }).sort(function(a, b){ return a.sev - b.sev || cont[b.id] - cont[a.id]; });
    renderBars($('qldTop'), ordRegras.map(function(g){ return { label:QLD_SEV[g.sev] + ' · ' + g.nome, value:cont[g.id], cls: g.sev === 1 ? 'C' : (g.sev === 2 ? 'B' : '') }; }));
    $('qldTop').classList.toggle('sem-barras', ordRegras.length > 1 && ordRegras.every(function(g){ return cont[g.id] === cont[ordRegras[0].id]; }));
    $('qldTop').querySelectorAll('.bar-label').forEach(function(l){
      var m = /^(Crítico|Importante|Recomendado) · (.*)$/.exec(l.textContent); if (!m) return;
      l.textContent = ''; var sv = document.createElement('small'); sv.className = 'sev'; sv.textContent = m[1]; l.appendChild(sv); l.appendChild(document.createTextNode(m[2]));
    });
    (function(){
      var top = $('qldTop'), rows = top.querySelectorAll('.bar-row'), old = $('qldTopMais'); if (old) old.remove();
      if (rows.length <= 5) return;
      var aberto = false, b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.id = 'qldTopMais';
      function ap(){ rows.forEach(function(r, i){ r.classList.toggle('hidden', !aberto && i >= 5); }); b.textContent = aberto ? 'Ver menos' : 'Ver todas (' + rows.length + ')'; b.setAttribute('aria-expanded', String(aberto)); }
      b.addEventListener('click', function(){ aberto = !aberto; ap(); });
      ap(); top.appendChild(b);
    })();
    var box = $('qldLista'); box.innerHTML = '';
    if (!itens.length) box.textContent = 'Nenhuma inconsistência encontrada.';
    itens.slice(0, 150).forEach(function(i){
      var d = document.createElement('div'); d.className = 'qld-it'; d.tabIndex = 0; d.dataset.id = i.r.id;
      var prim = i.falhas[0];
      d.innerHTML = '<div class="qld-h"><b>' + escapeHtml(i.r.empresa || 'Sem nome') + '</b><span>' + escapeHtml(vn(i.r.vendedor) || '') + ' · ' + escapeHtml(i.r.status || 'Rascunho') + ' · completude ' + i.comp + '%</span></div>' +
        '<div class="qld-ch">' + i.falhas.map(function(g){ return '<span class="qld-c s' + g.sev + '" title="' + escapeHtml(g.acao) + '">' + escapeHtml(g.nome) + '' + '</span>'; }).join('') + '</div>' +
        '<div class="qld-ac">O que fazer: ' + escapeHtml(prim.acao) + '</div>';
      var ch = d.querySelector('.qld-ch'), cs = ch.querySelectorAll('.qld-c');
      if (cs.length > 4) {
        for (var q = 4; q < cs.length; q++) cs[q].classList.add('hidden');
        var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'qld-mais'; mb.textContent = '+' + (cs.length - 4);
        mb.addEventListener('click', function(ev){ ev.stopPropagation(); var abre = ch.classList.toggle('aberto'); cs.forEach(function(c, k){ if (k >= 4) c.classList.toggle('hidden', !abre); }); mb.textContent = abre ? 'menos' : '+' + (cs.length - 4); });
        ch.appendChild(mb);
      }
      box.appendChild(d);
    });
    if (itens.length > 150) { var m = document.createElement('p'); m.className = 'side-note'; m.textContent = 'Mostrando as 150 com mais pendências de ' + itens.length + '.'; box.appendChild(m); }
    var cr = $('qldCriterios'); if (!cr.dataset.ok) {
      cr.dataset.ok = '1';
      cr.innerHTML = '<table class="tbl"><thead><tr><th>Gravidade</th><th>Critério</th><th>Quando se aplica</th><th>Validar com o lead?</th><th>O que fazer</th></tr></thead><tbody>' +
        QLD_REGRAS.map(function(g){ return '<tr><td>' + QLD_SEV[g.sev] + '</td><td>' + escapeHtml(g.nome) + '</td><td>' + (g.abertas ? 'Leads abertos' : g.ganhas ? 'Ganhas' : 'Perdidas/descartadas') + '</td><td>' + (g.lead ? 'Sim' : 'Não, é interno') + '</td><td>' + escapeHtml(g.acao) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
  }
  $('qldLista').addEventListener('click', function(e){
    var it = e.target.closest('.qld-it'); if (it && qldLinhas[it.dataset.id]) openLead(qldLinhas[it.dataset.id]);
  });
  $('qldCsvBtn').addEventListener('click', function(){
    var l = [['Empresa', 'Vendedor', 'Status', 'Completude (%)', 'Pendências', 'Validar com o lead', 'O que fazer']];
    qldCsv.forEach(function(i){ l.push([i.r.empresa, vn(i.r.vendedor), i.r.status, i.comp, i.falhas.map(function(g){ return QLD_SEV[g.sev] + ': ' + g.nome; }).join(' | '), i.falhas.filter(function(g){ return g.lead; }).map(function(g){ return g.nome; }).join(' | '), i.falhas[0].acao]); });
    baixaCsv('qualidade-dados', l);
  });
  $('qld-filtro').addEventListener('change', loadQualidade);
  $('qld-vendedor').addEventListener('change', loadQualidade);
  function showQldView(){ showView('qld'); $('qld-vendedor').parentNode.classList.toggle('hidden', !isGestor); loadQualidade(); }

  // Completude do lead em edição (mesmos critérios da aba Qualidade)
  function renderCompletude(r){
    var chip = $('qldChip'); if (!chip || !QLD_REGRAS) return;
    var row = { status: $('f-status').value || 'Rascunho', classificacao: r.cls, dores: getDores(), created_at: new Date().toISOString() };
    Object.keys(fieldToColumn).forEach(function(id){ var e = $(id); if (e) row[fieldToColumn[id]] = e.value; });
    var aplic = QLD_REGRAS.filter(function(g){ return qldAplica(g, row); });
    if (!aplic.length) { chip.textContent = ''; return; }
    var falhas = aplic.filter(function(g){ return g.falha(row); });
    var peso = function(a){ return a.reduce(function(t, g){ return t + (4 - g.sev); }, 0); };
    var pct = Math.round((1 - peso(falhas) / peso(aplic)) * 100);
    var crit = falhas.filter(function(g){ return g.sev === 1; });
    chip.textContent = 'Completude da ficha: ' + pct + '%' + (falhas.length ? ' · falta: ' + falhas.slice(0, 3).map(function(g){ return g.nome.toLowerCase(); }).join('; ') + (falhas.length > 3 ? ' (+' + (falhas.length - 3) + ')' : '') : ' · lead completo');
    chip.style.color = crit.length ? '#a85a00' : '';
  }
  // ---------- DOR → IMPACTO → PRIORIDADE ----------
  var DORES; // lista de { dor, impacto, prioridade }
  function setDores(arr){ DORES = Array.isArray(arr) ? arr.map(function(x){ return { dor: x.dor || '', impacto: x.impacto || '', prioridade: x.prioridade || '' }; }) : []; renderDores(); }
  function getDores(){ return (DORES || []).filter(function(x){ return (x.dor || '').trim() || (x.impacto || '').trim(); }).map(function(x){ return { dor: x.dor.trim(), impacto: x.impacto.trim(), prioridade: x.prioridade || 'Média' }; }); }
  function renderDores(){
    var box = $('doresLista'); if (!box) return;
    if (!DORES) DORES = [];
    box.innerHTML = '';
    DORES.forEach(function(x, i){
      var row = document.createElement('div'); row.className = 'dor-row';
      row.innerHTML = '<input type="text" class="dor-dor" maxlength="200" placeholder="Dor: o que dói hoje? Ex: fechamento do mês demora 5 dias" aria-label="Dor">' +
        '<input type="text" class="dor-imp" maxlength="200" placeholder="Impacto: Ex: atraso na entrega, retrabalho, R$ 20 mil/mês" aria-label="Impacto">' +
        '<select class="dor-pri" aria-label="Prioridade"><option>Alta</option><option>Média</option><option>Baixa</option></select>' +
        '<button type="button" class="dor-del" aria-label="Remover dor">&times;</button>';
      var a = row.querySelector('.dor-dor'), b = row.querySelector('.dor-imp'), c = row.querySelector('.dor-pri');
      a.value = x.dor; b.value = x.impacto; c.value = x.prioridade || 'Média';
      a.addEventListener('input', function(){ x.dor = a.value; }); b.addEventListener('input', function(){ x.impacto = b.value; });
      c.addEventListener('change', function(){ x.prioridade = c.value; });
      row.querySelector('.dor-del').addEventListener('click', function(){ DORES.splice(i, 1); renderDores(); });
      box.appendChild(row);
    });
  }
  $('doreAddBtn').addEventListener('click', function(){ if (!DORES) DORES = []; DORES.push({ dor: '', impacto: '', prioridade: 'Alta' }); renderDores(); var l = $('doresLista').querySelectorAll('.dor-dor'); if (l.length) l[l.length - 1].focus(); });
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
  // ---------- Última atualização (discreta, no topo de cada tela) + registro de modificações ----------
  var ultAtuSeq = 0;
  var LOG_ACAO_ROTULO = { INSERT: 'criou', UPDATE: 'alterou', DELETE: 'apagou' };
  var LOG_TELA_ROTULO = { equipe: 'Equipe', criterios: 'Critérios', segmentos: 'Segmentos', api: 'Integrações', metas: 'Metas' };

  // Quais fontes alimentam a linha de cada tela.
  function ultAtuFontes(){
    var v = typeof currentView === 'undefined' ? null : currentView;
    if (v === 'eq') {
      var aba = typeof eqAbaAtual === 'function' ? eqAbaAtual() : 'equipe';
      return { leads: false, telas: aba === 'crit' ? ['criterios', 'segmentos'] : aba === 'api' ? ['api'] : ['equipe'] };
    }
    if (v === 'cad' || v === 'qual' || v === 'acom') return { leads: !!currentEditId, leadId: currentEditId || null, telas: [] };
    if (v === 'com') return { leads: true, telas: ['metas'] };
    if (v === 'hoje' || v === 'dash' || v === 'hist' || v === 'qld') return { leads: true, telas: [] };
    return null;   // admin da plataforma: sem registro por empresa
  }
  function ultAtuNome(email){ return email ? (typeof firstNameFromEmail === 'function' ? firstNameFromEmail(email) : String(email).split('@')[0]) : 'sistema'; }
  function ultAtuFmt(ts){ try { return new Date(ts).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }); } catch (e) { return ''; } }

  async function ultAtuBusca(f, limite){
    var itens = [];
    if (f.leads) {
      var q = sb.from('lead_audit').select('changed_at,changed_by_email,action,old_data,new_data,lead_id').order('changed_at', { ascending:false }).limit(limite);
      if (f.leadId) q = q.eq('lead_id', f.leadId);
      var a = await q;
      (a.data || []).forEach(function(x){
        var d = x.new_data || x.old_data || {};
        var linhas = [];
        if (x.action === 'UPDATE' && x.old_data && x.new_data) {
          Object.keys(x.new_data).forEach(function(k){
            if (AUDIT_IGNORE[k] || JSON.stringify(x.old_data[k]) === JSON.stringify(x.new_data[k])) return;
            linhas.push(auditNome(k) + ': ' + auditVal(x.old_data[k]) + ' → ' + auditVal(x.new_data[k]));
          });
        }
        itens.push({ ts: x.changed_at, email: x.changed_by_email, texto: (LOG_ACAO_ROTULO[x.action] || x.action) + ' o lead' + (d.empresa ? ' ' + d.empresa : ''), linhas: linhas });
      });
    }
    if (f.telas && f.telas.length) {
      var l = await sb.from('log_atividade').select('created_at,user_email,acao,tela,detalhe').in('tela', f.telas).order('created_at', { ascending:false }).limit(limite);
      (l.data || []).forEach(function(x){ itens.push({ ts: x.created_at, email: x.user_email, texto: (LOG_TELA_ROTULO[x.tela] || x.tela) + ': ' + x.acao, linhas: x.detalhe ? String(x.detalhe).split('\n') : [] }); });
    }
    itens.sort(function(a, b){ return new Date(b.ts) - new Date(a.ts); });
    return itens;
  }

  async function atualizaUltAtu(){
    var el = $('ultAtu'); if (!el) return;
    var f = ultAtuFontes(), seq = ++ultAtuSeq;
    if (!f || !EMP || (!f.leads && !(f.telas && f.telas.length))) { el.hidden = true; return; }
    try {
      var it = await ultAtuBusca(f, 1);
      if (seq !== ultAtuSeq) return;
      if (!it.length) { el.hidden = false; el.textContent = 'Sem atualizações registradas'; return; }
      el.hidden = false; el.textContent = 'Última atualização: ' + ultAtuFmt(it[0].ts) + ' · ' + ultAtuNome(it[0].email);
    } catch (e) { el.hidden = true; }
  }

  async function abreLog(){
    var f = ultAtuFontes(); if (!f) return;
    showModal($('logModal'));
    var list = $('logList'); list.textContent = 'Carregando...';
    var it = await ultAtuBusca(f, 100);
    if (!it.length) { list.textContent = 'Sem modificações registradas.'; return; }
    list.innerHTML = '';
    it.slice(0, 100).forEach(function(x){
      var box = document.createElement('div'); box.style.cssText = 'padding:8px 0; border-top:1px solid var(--border);';
      var h = document.createElement('div'); h.style.fontWeight = '600'; h.textContent = ultAtuFmt(x.ts) + ' · ' + ultAtuNome(x.email);
      var m = document.createElement('div'); m.className = 'hist-meta'; m.textContent = x.texto;
      box.appendChild(h); box.appendChild(m);
      (x.linhas || []).forEach(function(t){ var ln = document.createElement('div'); ln.className = 'hist-meta'; ln.style.paddingLeft = '10px'; ln.textContent = '• ' + t; box.appendChild(ln); });
      list.appendChild(box);
    });
  }

  // Registro de alteração de configuração (best-effort: nunca bloqueia o salvamento).
  async function logAtividade(tela, acao, detalhe){
    var reg = { tela: tela, acao: String(acao).slice(0, 200) };
    if (detalhe && detalhe.length) reg.detalhe = (Array.isArray(detalhe) ? detalhe.join('\n') : String(detalhe)).slice(0, 1500);
    try { var r = await sb.from('log_atividade').insert(reg); if (r && r.error && reg.detalhe) { delete reg.detalhe; await sb.from('log_atividade').insert(reg); } } catch (e) {}
    atualizaUltAtu();
  }

  $('ultAtu').addEventListener('click', abreLog);
  $('ultAtu').addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abreLog(); } });
  $('closeLogBtn').addEventListener('click', function(){ hideModal($('logModal')); });
  $('logModal').addEventListener('click', function(e){ if (e.target === this) hideModal(this); });
  setInterval(function(){ if (!document.hidden && !$('appScreen').classList.contains('hidden')) atualizaUltAtu(); }, 60000);
  // ---------- QUALIFICAÇÃO EM CONVERSA ----------
  // Cada critério vira 3 botões (Sim / Em parte / Não) que gravam no <select class="crit"> existente:
  // pontuação, salvamento, auditoria e API continuam idênticos. O select fica oculto (só leitura de valor).
  var CRIT_BTN = [['2', 'Sim', 'sim'], ['1', 'Em parte', 'parte'], ['0', 'Não', 'nao']];
  function montaCritBtns(){
    document.querySelectorAll('select.crit').forEach(function(sel){
      if (sel.dataset.btns) return;
      sel.dataset.btns = '1';
      var box = document.createElement('div'); box.className = 'crit-btns'; box.setAttribute('role', 'group');
      CRIT_BTN.forEach(function(b){
        var op = Array.prototype.filter.call(sel.options, function(o){ return o.value === b[0]; })[0];
        var bt = document.createElement('button'); bt.type = 'button'; bt.dataset.v = b[0]; bt.className = 'cb-' + b[2];
        bt.innerHTML = '<b>' + b[1] + '</b><small>' + escapeHtml(op ? op.textContent.replace(/^\d\s*[—-]\s*/, '') : '') + '</small>';
        bt.addEventListener('click', function(){
          sel.value = (sel.value === b[0]) ? '' : b[0];
          sel.dispatchEvent(new Event('change', { bubbles:true }));
          isDirty = true; syncCritBtns(); proximoCrit(sel);
        });
        box.appendChild(bt);
      });
      sel.classList.add('hidden-crit');
      sel.parentNode.insertBefore(box, sel);
    });
    syncCritBtns();
  }
  function syncCritBtns(){
    document.querySelectorAll('select.crit').forEach(function(sel){
      var box = sel.previousElementSibling; if (!box || !box.classList.contains('crit-btns')) return;
      box.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === sel.value); b.setAttribute('aria-pressed', b.dataset.v === sel.value ? 'true' : 'false'); });
      sel.closest('.score-item').classList.toggle('feito', sel.value !== '');
    });
  }
  // Depois de responder, leva ao próximo critério ainda não avaliado.
  function proximoCrit(sel){
    var itens = Array.prototype.slice.call(document.querySelectorAll('.score-item')), i = itens.indexOf(sel.closest('.score-item'));
    for (var k = i + 1; k < itens.length; k++) {
      var s = itens[k].querySelector('select.crit');
      if (s && s.value === '') { itens[k].scrollIntoView({ behavior:'smooth', block:'center' }); return; }
    }
  }
  montaCritBtns();
  // ---------- AÇÕES DE 1 TOQUE (sempre com confirmação) ----------
  function confirmaAcao(msg){ return window.confirm(msg); }
  function atualizaAcoesRapidas(){
    var box = $('cbQuick'); if (!box) return;
    var tem = !!currentEditId && !!currentRow, tel = tem ? normalizaTelefone(currentRow.contato_telefone) : '';
    box.classList.toggle('hidden', !tem);
    $('qkLigar').classList.toggle('hidden', !tel); $('qkWhats').classList.toggle('hidden', !tel);
  }
  function qkNome(){ return (currentRow && currentRow.empresa) || 'este lead'; }
  $('qkLigar').addEventListener('click', function(){
    var tel = normalizaTelefone(currentRow && currentRow.contato_telefone); if (!tel) return;
    if (confirmaAcao('Ligar para ' + qkNome() + ' (' + (currentRow.contato_telefone || tel) + ')?')) window.location.href = 'tel:+' + tel;
  });
  $('qkWhats').addEventListener('click', function(){
    var tel = normalizaTelefone(currentRow && currentRow.contato_telefone); if (!tel) return;
    if (!confirmaAcao('Abrir o WhatsApp para ' + qkNome() + ' e registrar o envio com reagendamento pela cadência?')) return;
    var msg = montaMensagem(MODELOS_MSG[currentRow.etapa || ''] != null ? (currentRow.etapa || '') : '', currentRow, nomeApp());
    window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    quickRegistro(currentRow, 'WhatsApp enviado.', [$('qkWhats')]);
  });
  $('qkRegistrar').addEventListener('click', function(){ if (currentRow) openContato(currentRow); });
  document.querySelectorAll('[data-qkdias]').forEach(function(b){
    b.addEventListener('click', async function(){
      if (!currentRow || !currentEditId) return;
      var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + Number(b.dataset.qkdias));
      var iso = isoDay(d);
      if (!confirmaAcao('Agendar o próximo contato de ' + qkNome() + ' para ' + iso.split('-').reverse().join('/') + '?')) return;
      b.disabled = true;
      var r = await sb.from('leads').update({ proxima_contato: iso }).eq('id', currentEditId);
      b.disabled = false;
      if (r.error) { console.error(r.error); window.alert('Não foi possível agendar agora.'); return; }
      currentRow.proxima_contato = iso; $('f-proxima-contato').value = iso;
      setSaveStatus('Próximo contato agendado para ' + iso.split('-').reverse().join('/') + '.');
    });
  });

  // ---------- HOJE ENXUTA: 3 blocos + "Ver mais" ----------
  var hojeMaisAberto = false;
  try { hojeMaisAberto = localStorage.getItem('hojeMais') === '1'; } catch(e) {}
  function aplicaHojeMais(){
    $('hojeMais').classList.toggle('hidden', !hojeMaisAberto);
    $('hojeMaisBtn').setAttribute('aria-expanded', hojeMaisAberto ? 'true' : 'false');
    $('hojeMaisBtn').textContent = hojeMaisAberto ? 'Ver menos ▴' : 'Ver mais ▾';
  }
  $('hojeMaisBtn').addEventListener('click', function(){
    hojeMaisAberto = !hojeMaisAberto;
    try { localStorage.setItem('hojeMais', hojeMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaHojeMais();
  });
  aplicaHojeMais();

  // ---------- VISÃO GERAL: análises detalhadas recolhidas ----------
  var dashMaisAberto = false;
  try { dashMaisAberto = localStorage.getItem('dashMais') === '1'; } catch(e) {}
  function aplicaDashMais(){
    $('dashMais').classList.toggle('hidden', !dashMaisAberto);
    $('dashMaisBtn').setAttribute('aria-expanded', dashMaisAberto ? 'true' : 'false');
    $('dashMaisBtn').textContent = dashMaisAberto ? 'Ver menos ▴' : 'Ver análises detalhadas ▾';
  }
  $('dashMaisBtn').addEventListener('click', function(){
    dashMaisAberto = !dashMaisAberto;
    try { localStorage.setItem('dashMais', dashMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaDashMais();
  });
  aplicaDashMais();

  // ---------- COMERCIAL: análises detalhadas recolhidas ----------
  var comMaisAberto = false;
  try { comMaisAberto = localStorage.getItem('comMais') === '1'; } catch(e) {}
  function aplicaComMais(){
    $('comMais').classList.toggle('hidden', !comMaisAberto);
    $('comMaisBtn').setAttribute('aria-expanded', comMaisAberto ? 'true' : 'false');
    $('comMaisBtn').textContent = comMaisAberto ? 'Ver menos análises ▴' : 'Ver análises detalhadas ▾';
  }
  $('comMaisBtn').addEventListener('click', function(){
    comMaisAberto = !comMaisAberto;
    try { localStorage.setItem('comMais', comMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaComMais();
  });
  aplicaComMais();

  // ---------- LEADS: menu "Mais" fecha ao escolher ou ao clicar fora ----------
  (function(){
    var m = $('histMenu'); if (!m) return;
    m.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('.hist-menu-list button')) setTimeout(function(){ m.open = false; }, 0); });
    document.addEventListener('click', function(e){ if (m.open && !m.contains(e.target)) m.open = false; });
  })();

  // Dica do cadastro: dispensável (lembra a escolha)
  (function(){
    var d = $('dicaCad'), x = $('dicaCadX'); if (!d || !x) return;
    try { if (localStorage.getItem('dicaCad') === '1') d.classList.add('hidden'); } catch (e) {}
    x.addEventListener('click', function(){ d.classList.add('hidden'); try { localStorage.setItem('dicaCad', '1'); } catch (e) {} });
  })();

  // Tabelas de Equipe/Administração: rótulos por célula (cartões no celular)
  (function(){
    ['eqTabela', 'admTabela', 'admMembros', 'admVertTabela'].forEach(function(id){
      var t = $(id); if (!t || !window.MutationObserver) return;
      var tb = t.querySelector('tbody'), ocupado = false;
      function rotula(){
        if (ocupado) return; ocupado = true;
        var th = [].map.call(t.querySelectorAll('thead th'), function(x){ return x.textContent; });
        [].forEach.call(tb.rows, function(tr){ [].forEach.call(tr.cells, function(td, i){ if (td.colSpan === 1 && !td.hasAttribute('data-l')) td.setAttribute('data-l', th[i] || ''); }); });
        ocupado = false;
      }
      new MutationObserver(rotula).observe(tb, { childList: true });
      rotula();
    });
  })();

  // Linha do tempo recolhível; nota compacta sincronizada com o Resultado
  (function(){
    var tl = $('timelineCard'), h = tl && tl.querySelector('h2');
    if (h) {
      var alterna = function(){ var c = tl.classList.toggle('colapsado'); h.setAttribute('aria-expanded', String(!c)); };
      h.addEventListener('click', alterna);
      h.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } });
    }
    var rb = $('resultBox'); if (!rb || !window.MutationObserver) return;
    function sync(){
      $('nmScore').textContent = $('scoreBig').textContent;
      $('nmPill').textContent = $('pill').textContent; $('nmPill').className = $('pill').className;
      $('nmTxt').textContent = $('actionText').textContent;
    }
    new MutationObserver(sync).observe(rb, { childList: true, subtree: true, characterData: true, attributes: true });
    sync();
  })();

// Botão flutuante "Salvar" no celular enquanto o botão principal está fora da tela
(function(){
  var fab = $('saveFab'), alvo = $('saveBtn'), vis = false;
  if (!fab || !alvo || !window.IntersectionObserver) return;
  function mostra(){ fab.classList.toggle('hidden', !(currentEditId && !vis && !$('fichaView').classList.contains('hidden') && window.matchMedia('(max-width:900px)').matches)); }
  new IntersectionObserver(function(e){ vis = e[0].isIntersecting; mostra(); }).observe(alvo);
  window.addEventListener('hashchange', function(){ setTimeout(mostra, 50); });
  window.addEventListener('scroll', mostra, { passive: true });
  fab.addEventListener('click', function(){ alvo.click(); });
})();

// Abas roláveis (.dash-tabs): centraliza a aba ativa depois do toque
(function(){
  document.addEventListener('click', function(e){
    var tab = e.target.closest && e.target.closest('.dash-tabs .dash-tab'); if (!tab) return;
    var box = tab.parentElement;
    setTimeout(function(){
      var on = box.querySelector('.dash-tab.active, [aria-selected="true"]') || tab;
      if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
    }, 30);
  });
})();
  // ---------- RASCUNHO LOCAL (autosave) + COMPLETUDE ----------
  // Lead novo ainda não salvo: o conteúdo é guardado neste aparelho (nada vai ao banco sem o usuário salvar).
  // Ao voltar (F5, aba fechada, queda de sinal) pergunta se quer restaurar.
  var rascTimer = null, rascPerguntou = false;
  function rascChave(){ return 'rascunhoLead:' + (typeof EMP !== 'undefined' && EMP ? EMP.id : 'x'); }
  function rascCampos(){ return document.querySelectorAll('#fichaView input[id^="f-"], #fichaView select[id^="f-"], #fichaView textarea[id^="f-"], #fichaView select.crit, #fichaView input[id^="flag-"]'); }
  function rascColeta(){
    var o = {};
    rascCampos().forEach(function(el){ var k = el.id || ('crit:' + el.dataset.crit); o[k] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  }
  function rascAplica(o){
    rascCampos().forEach(function(el){
      var k = el.id || ('crit:' + el.dataset.crit); if (!(k in o)) return;
      if (el.type === 'checkbox') el.checked = !!o[k]; else el.value = o[k];
    });
    isDirty = true;
    if (typeof computeAndRender === 'function') computeAndRender();
  }
  function rascLer(){ try { return JSON.parse(localStorage.getItem(rascChave()) || 'null'); } catch(e) { return null; } }
  function atualizaRascunho(){
    clearTimeout(rascTimer);
    // completude dos campos essenciais
    var v = function(id){ return String($(id).value || '').trim(); };
    var itens = [v('f-empresa'), v('f-contato'), (v('f-contato-telefone') || v('f-contato-email')), v('f-canal')], n = itens.filter(Boolean).length;
    $('cbCompl').textContent = 'Essencial ' + n + '/4';
    $('cbCompl').classList.toggle('ok', n === 4);
    if (currentEditId) { try { localStorage.removeItem(rascChave()); } catch(e) {} return; }
    if (!rascPerguntou && !isDirty && !v('f-empresa')) {
      rascPerguntou = true;
      var r = rascLer();
      if (r && r['f-empresa']) {
        if (window.confirm('Há um rascunho não salvo de "' + r['f-empresa'] + '". Restaurar?')) rascAplica(r);
        else { try { localStorage.removeItem(rascChave()); } catch(e) {} }
        return;
      }
    }
    rascTimer = setTimeout(function(){
      try {
        if (isDirty && !currentEditId && v('f-empresa')) { localStorage.setItem(rascChave(), JSON.stringify(rascColeta())); }
        else if (!isDirty) localStorage.removeItem(rascChave());
      } catch(e) {}
      var el = $('saveStatus');
    }, 700);
  }
  $('fichaView').addEventListener('input', function(e){ if (e.target.id !== 'cbInput') atualizaRascunho(); });
  $('fichaView').addEventListener('change', function(e){ if (e.target.id !== 'cbInput') atualizaRascunho(); });
  // ---------- BARRA INFERIOR (celular) ----------
  // Atalhos para Painel, Novo lead e Leads; "Menu" abre o menu lateral (Configurações, conta, sair).
  var BN_ALVO = { dash:'dashBtn', novo:'novoBtn', hist:'histBtn' };
  document.querySelectorAll('#bottomNav [data-bn]').forEach(function(b){
    b.addEventListener('click', function(){
      var k = b.dataset.bn;
      if (k === 'menu') { $('menuToggle').click(); return; }
      document.body.classList.remove('nav-open');
      $(BN_ALVO[k]).click();
    });
  });
  function atualizaBottomNav(ativo, which){
    var cur = which === 'cad' && !currentEditId ? 'novo' : ativo;
    document.querySelectorAll('#bottomNav [data-bn]').forEach(function(b){
      var on = b.dataset.bn === cur; b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }
  // ---------- AVISO DE DUPLICIDADE (ao digitar, sem bloquear) ----------
  // Procura leads existentes com mesmo CNPJ, e-mail do contato ou nome parecido e mostra um aviso com atalho para abrir.
  var dupTimer = null, dupSeq = 0;
  function dupAgenda(){ clearTimeout(dupTimer); dupTimer = setTimeout(dupBusca, 600); }
  async function dupBusca(){
    var box = $('dupAviso'), seq = ++dupSeq;
    var emp = $('f-empresa').value.trim(), dig = $('f-cnpj').value.replace(/\D/g, ''), mail = $('f-contato-email').value.trim();
    var f = [];
    if (dig.length === 14) f.push('cnpj.eq.' + dig);
    if (mail && /^[^\s@,()]+@[^\s@,()]+$/.test(mail)) f.push('contato_email.ilike.' + mail.replace(/[\\%_]/g, '\\$&'));
    if (emp.length >= 4) f.push('empresa.ilike.' + likePattern(emp).replace(/[,()]/g, ' '));
    if (!f.length) { box.classList.add('hidden'); return; }
    var q = sb.from('leads').select('*').is('deleted_at', null).or(f.join(',')).limit(5);
    if (currentEditId) q = q.neq('id', currentEditId);
    var r; try { r = await q; } catch (e) { return; }
    if (seq !== dupSeq || r.error) return;
    var rows = r.data || [];
    if (!rows.length) { box.classList.add('hidden'); return; }
    box.innerHTML = '<b>Possível duplicidade:</b> já existe' + (rows.length > 1 ? 'm ' + rows.length + ' leads parecidos' : ' um lead parecido') + '. Confira antes de salvar.';
    rows.forEach(function(row){
      var motivo = [];
      if (dig.length === 14 && row.cnpj === dig) motivo.push('mesmo CNPJ');
      if (mail && String(row.contato_email || '').toLowerCase() === mail.toLowerCase()) motivo.push('mesmo e-mail');
      if (!motivo.length) motivo.push('nome parecido');
      var it = document.createElement('div'); it.className = 'dup-item';
      it.innerHTML = '<span><b>' + escapeHtml(row.empresa || 'Sem nome') + '</b> · ' + escapeHtml([motivo.join(', '), vn(row.vendedor), row.etapa || row.status].filter(Boolean).join(' · ')) + '</span>';
      var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'copy-btn'; bt.textContent = 'Abrir este lead';
      bt.addEventListener('click', function(){ if (window.confirm('Abrir "' + (row.empresa || 'lead') + '"? Alterações não salvas deste cadastro serão descartadas.')) { isDirty = false; openLead(row); } });
      it.appendChild(bt); box.appendChild(it);
    });
    box.classList.remove('hidden');
  }
  ['f-empresa', 'f-cnpj', 'f-contato-email'].forEach(function(id){ $(id).addEventListener('input', dupAgenda); });
  var dupUltId = null;
  function dupReset(){
    if (currentEditId === dupUltId) return;
    dupUltId = currentEditId; dupSeq++; $('dupAviso').classList.add('hidden');
  }
  // ---------- ONBOARDING (primeiro acesso) ----------
  // 4 passos curtos na primeira entrada de cada usuário; reabre em "Como usar o Mira" no menu da conta.
  var ONB = [
    { t:'Bem-vindo ao Mira', h:'Mire no lead certo!', p:'Em poucos minutos você cadastra, qualifica e acompanha seus leads. Veja como funciona em 3 passos.' },
    { t:'1 · Cadastre', h:'Comece pelo essencial', p:'Clique em <b>Novo lead</b> e preencha só empresa, contato, telefone ou e-mail e canal. O restante pode ficar para depois: seu rascunho é guardado neste aparelho enquanto você digita.' },
    { t:'2 · Qualifique', h:'Responda Sim, Em parte ou Não', p:'Na aba <b>Qualificação</b>, cada critério tem 3 botões. A pontuação e a classificação (A, B, C) aparecem na hora, sem fórmulas.' },
    { t:'3 · Acompanhe', h:'Nunca esqueça o próximo contato', p:'Na aba <b>Acompanhamento</b>, use os atalhos <b>+1, +3 ou +7 dias</b> para agendar. O <b>Painel</b> mostra o que fazer hoje, atrasos e a agenda. Toda ação importante pede sua confirmação.' }
  ];
  var onbI = 0;
  function onbChave(){ return 'onboardingVisto:' + (currentLoginEmail || currentUserEmail || ''); }
  function onbRender(){
    var s = ONB[onbI];
    $('onbTitle').textContent = s.t;
    $('onbSlide').innerHTML = '<h3>' + s.h + '</h3><p>' + s.p + '</p>';
    $('onbDots').innerHTML = ONB.map(function(_, i){ return '<span class="' + (i === onbI ? 'on' : '') + '"></span>'; }).join('');
    $('onbVoltar').classList.toggle('hidden', onbI === 0);
    $('onbPular').classList.toggle('hidden', onbI === ONB.length - 1);
    $('onbProx').textContent = onbI === ONB.length - 1 ? 'Cadastrar meu primeiro lead' : 'Próximo';
  }
  function onbAbre(){ onbI = 0; onbRender(); showModal($('onbModal')); }
  function onbFecha(){ try { localStorage.setItem(onbChave(), '1'); } catch (e) {} hideModal($('onbModal')); }
  function ofereceOnboarding(){
    if (navigator.webdriver) return;
    var visto = false; try { visto = localStorage.getItem(onbChave()) === '1'; } catch (e) {}
    if (!visto) onbAbre();
  }
  $('onbProx').addEventListener('click', function(){
    if (onbI < ONB.length - 1) { onbI++; onbRender(); return; }
    onbFecha(); $('novoBtn').click();
  });
  $('onbVoltar').addEventListener('click', function(){ if (onbI > 0) { onbI--; onbRender(); } });
  $('onbPular').addEventListener('click', onbFecha);
  $('onbFechar').addEventListener('click', onbFecha);
  $('onbAbrirBtn').addEventListener('click', function(){ $('userMenuDropdown').classList.add('hidden'); onbAbre(); });
  // ---------- IA: SUGERIR PRÓXIMA AÇÃO ----------
  // Chama a Edge Function "ia-sugestao". Sempre pede confirmação antes de enviar e antes de aplicar;
  // "Usar no lead" só preenche Próximo passo e Próximo contato no formulário (o usuário ainda salva).
  var iaSug = null;
  function iaDiasUteis(n){
    var d = new Date(); d.setHours(0,0,0,0);
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d);
  }
  function iaFecha(){ hideModal($('iaModal')); }
  function iaMostra(html, aplicavel){
    $('iaCorpo').innerHTML = html;
    $('iaAplicar').classList.toggle('hidden', !aplicavel);
    $('iaCopiar').classList.toggle('hidden', !(aplicavel && iaSug && iaSug.mensagem));
    showModal($('iaModal'));
  }
  $('qkIa').addEventListener('click', async function(){
    if (!currentEditId) return;
    if (isDirty && !window.confirm('Há alterações não salvas. A IA usa a versão salva do lead. Continuar?')) return;
    if (!window.confirm('Enviar os dados comerciais deste lead para a IA?\n\nNão vão CNPJ, e-mail, telefone nem nome do contato.')) return;
    $('iaTitle').textContent = '✨ Próxima ação sugerida';
    var b = $('qkIa'); b.disabled = true; var t0 = b.textContent; b.textContent = '✨ Pensando…';
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: currentEditId } });
      var msg = null;
      if (res.error || !res.data || !res.data.sugestao) {
        msg = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); msg = (cj && (cj.error || cj.message)) || msg; } catch (_) {} }
      }
      if (msg) { iaSug = null; iaMostra('<p>Não foi possível gerar a sugestão agora.</p><p class="side-note">' + escapeHtml(msg) + '</p>', false); return; }
      iaSug = res.data.sugestao;
      var dt = iaDiasUteis(iaSug.prazo_dias).split('-').reverse().join('/');
      iaMostra('<p><b>Próximo passo:</b> ' + escapeHtml(iaSug.acao) + '</p>' +
        '<p><b>Por quê:</b> ' + escapeHtml(iaSug.motivo) + '</p>' +
        '<p><b>Próximo contato:</b> em ' + iaSug.prazo_dias + ' dia(s) útil(eis) — ' + dt + '</p>' +
        (iaSug.mensagem ? '<p><b>Mensagem sugerida:</b></p><blockquote class="ia-msg">' + escapeHtml(iaSug.mensagem) + '</blockquote>' : ''), true);
    } catch (e) {
      console.error(e); iaSug = null; iaMostra('<p>Não foi possível gerar a sugestão agora.</p>', false);
    } finally { b.disabled = false; b.textContent = t0; }
  });
  $('iaAplicar').addEventListener('click', function(){
    if (!iaSug) return;
    var dt = iaDiasUteis(iaSug.prazo_dias);
    if (!window.confirm('Preencher "Próximo passo" e "Próximo contato" (' + dt.split('-').reverse().join('/') + ') neste lead? Você ainda precisa salvar.')) return;
    $('f-proximo-passo').value = iaSug.acao; $('f-proxima-contato').value = dt;
    isDirty = true; atualizaRascunho(); iaFecha();
    setSaveStatus('Sugestão da IA aplicada. Revise e clique em Salvar.');
  });
  $('iaCopiar').addEventListener('click', async function(){
    try { await navigator.clipboard.writeText(iaSug.mensagem); $('iaCopiar').textContent = 'Copiado!'; setTimeout(function(){ $('iaCopiar').textContent = 'Copiar mensagem'; }, 1500); } catch (e) {}
  });
  $('iaFechar').addEventListener('click', iaFecha);
  $('iaCancelar').addEventListener('click', iaFecha);

  // ---------- IA: MENSAGEM DE WHATSAPP ----------
  // Gera o rascunho no campo da mensagem; o usuário revisa/edita e só então envia (a IA nunca envia nada).
  $('msgIa').addEventListener('click', async function(){
    if (!msgRow || !msgRow.id) return;
    if (!window.confirm('Gerar a mensagem com IA? Serão enviados os dados comerciais deste lead (sem CNPJ, e-mail, telefone nem nome do contato).')) return;
    if ($('msgTexto').value.trim() && !window.confirm('O texto atual da mensagem será substituído. Continuar?')) return;
    var b = $('msgIa'), t0 = b.textContent; b.disabled = true; b.textContent = '✨ Gerando…';
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: msgRow.id, modo: 'mensagem', etapa: $('msgEtapa').value, vendedor: nomeApp(), marca: typeof marcaDaEmpresa === 'function' ? marcaDaEmpresa() : '' } });
      var erro = null;
      if (res.error || !res.data || !res.data.mensagem) {
        erro = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); erro = (cj && (cj.error || cj.message)) || erro; } catch (_) {} }
      }
      if (erro) { $('msgAviso').textContent = 'Não foi possível gerar com IA: ' + erro; return; }
      var txt = String(res.data.mensagem), nome = String(msgRow.contato || '').trim().split(/\s+/)[0];
      if (nome) txt = txt.replace(/^\s*Ol[áa]!?/i, 'Olá, ' + nome + '!');
      $('msgTexto').value = txt; atualizaMsgLinks();
      $('msgAviso').textContent = 'Mensagem gerada por IA. Revise antes de enviar.';
    } catch (e) { console.error(e); $('msgAviso').textContent = 'Não foi possível gerar com IA agora.'; }
    finally { b.disabled = false; b.textContent = t0; }
  });

  // ---------- IA: RESUMO DO LEAD ----------
  // Só leitura: mostra 3-4 tópicos e um ponto de atenção; não altera nada no lead.
  $('qkResumo').addEventListener('click', async function(){
    if (!currentEditId) return;
    if (isDirty && !window.confirm('Há alterações não salvas. A IA usa a versão salva do lead. Continuar?')) return;
    if (!window.confirm('Enviar os dados comerciais deste lead para a IA gerar o resumo?\n\nNão vão CNPJ, e-mail, telefone nem nome do contato.')) return;
    var b = $('qkResumo'); b.disabled = true; var t0 = b.textContent; b.textContent = '✨ Resumindo…';
    iaSug = null;
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: currentEditId, modo: 'resumo' } });
      var erro = null;
      if (res.error || !res.data || !res.data.resumo) {
        erro = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); erro = (cj && (cj.error || cj.message)) || erro; } catch (_) {} }
      }
      $('iaTitle').textContent = '✨ Resumo do lead';
      if (erro) { iaMostra('<p>Não foi possível gerar o resumo agora.</p><p class="side-note">' + escapeHtml(erro) + '</p>', false); return; }
      iaMostra('<ul class="ia-lista">' + res.data.resumo.map(function(x){ return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul>' +
        (res.data.atencao ? '<p class="ia-atencao"><b>Atenção:</b> ' + escapeHtml(res.data.atencao) + '</p>' : ''), false);
    } catch (e) { console.error(e); $('iaTitle').textContent = '✨ Resumo do lead'; iaMostra('<p>Não foi possível gerar o resumo agora.</p>', false); }
    finally { b.disabled = false; b.textContent = t0; }
  });
  // ---------- IA POR EMPRESA (Equipe > Integrações) ----------
  // O gestor escolhe provedor/modelo (e, se quiser, a chave própria). A chave nunca volta ao navegador.
  var IA_DICA = {
    padrao: 'Usa a IA da plataforma, sem custo de configuração para a empresa.',
    groq: 'Groq tem plano gratuito com limite de uso. Modelo sugerido: llama-3.1-8b-instant.',
    gemini: 'Google Gemini. Modelo sugerido: gemini-2.0-flash. O plano gratuito depende do projeto/região.',
    anthropic: 'Anthropic (Claude), pago. Modelo sugerido: claude-haiku-5-5.',
    openai: 'OpenAI, pago. Modelo sugerido: gpt-4.1.'
  };
  function iaCfgDica(){ $('eqIaDica').textContent = IA_DICA[$('eqIaProv').value] || ''; }
  async function loadIaConfig(){
    var card = $('eqIaCard');
    if (!isGestor || !EMP) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    var r = await sb.rpc('obter_ia_config', { p_empresa: EMP.id });
    if (r.error) { $('eqIaMsg').textContent = 'Configuração de IA indisponível (rode migration_empresa_ia.sql).'; console.error(r.error); return; }
    var c = (r.data && r.data[0]) || { provedor: 'padrao', modelo: null, tem_chave: false };
    $('eqIaProv').value = c.provedor || 'padrao'; $('eqIaModelo').value = c.modelo || ''; $('eqIaChave').value = ''; $('eqIaLimpar').checked = false;
    $('eqIaMsg').textContent = c.tem_chave ? 'Há uma chave própria salva para esta empresa.' : '';
    iaCfgDica();
  }
  $('eqIaProv').addEventListener('change', iaCfgDica);
  $('eqIaSalvar').addEventListener('click', async function(){
    if (!isGestor || !EMP) return;
    var prov = $('eqIaProv').value, modelo = $('eqIaModelo').value.trim(), chave = $('eqIaChave').value.trim(), limpa = $('eqIaLimpar').checked;
    var resumo = prov === 'padrao' ? 'a IA padrão da plataforma' : $('eqIaProv').selectedOptions[0].textContent + (modelo ? ' · ' + modelo : '') + (chave ? ' com a chave informada' : '');
    if (!window.confirm('Salvar a IA da empresa: ' + resumo + '?')) return;
    var b = $('eqIaSalvar'); b.disabled = true;
    var r = await sb.rpc('salvar_ia_config', { p_empresa: EMP.id, p_provedor: prov, p_modelo: modelo, p_api_key: chave || null, p_limpar_chave: limpa });
    b.disabled = false;
    if (r.error) { console.error(r.error); $('eqIaMsg').textContent = 'Não foi possível salvar agora.'; return; }
    logAtividade('api', 'alterou a IA da empresa para ' + resumo.replace(/ com a chave informada$/, chave ? ' (chave própria atualizada)' : ''));
    $('eqIaChave').value = ''; $('eqIaLimpar').checked = false;
    $('eqIaMsg').textContent = 'IA da empresa salva.';
    loadIaConfig();
  });
})();
