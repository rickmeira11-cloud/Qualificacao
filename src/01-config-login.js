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

