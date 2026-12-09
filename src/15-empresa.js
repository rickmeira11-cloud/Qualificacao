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
