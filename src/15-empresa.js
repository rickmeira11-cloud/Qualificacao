  // ---------- Multiempresa: empresa ativa, isolamento no cliente e identidade (nome/logo) ----------
  var EMP = null; // { id, codigo, nome, logo_url, papel } — null = banco ainda sem multiempresa
  var TENANT_TABELAS = { leads:1, lead_contatos:1, lead_etapa_hist:1, lead_audit:1, lead_arquivos:1, lista_opcoes:1, metas:1, config_comercial:1 };
  function lsGet(k){ try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
  (function(){ var i = $('login-empresa'); if (i && lsGet('empresaCodigo')) i.value = lsGet('empresaCodigo'); })();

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
  // Resolve a empresa do usuário logado. false = acesso negado (já volta ao login).
  async function resolveEmpresa(){
    var codigo = ($('login-empresa') && $('login-empresa').value || '').trim().toLowerCase() || lsGet('empresaCodigo');
    var r;
    if (codigo) r = await sb.rpc('entrar_empresa', { p_codigo: codigo });
    else {
      var m = await sb.from('empresa_membros').select('empresa_id').limit(2);
      if (!m.error && m.data && m.data.length === 1) {
        var e1 = await sb.from('empresas').select('codigo').eq('id', m.data[0].empresa_id).maybeSingle();
        if (e1.data) r = await sb.rpc('entrar_empresa', { p_codigo: e1.data.codigo });
      }
    }
    if (!r) { EMP = null; return true; }
    if (r.error) {
      var legado = /could not find the function|does not exist|schema cache/i.test(r.error.message || '');
      if (legado) { EMP = null; return true; } // banco sem multiempresa: segue como antes
      manualLogout = true; await sb.auth.signOut(); lsSet('empresaCodigo', '');
      $('loginScreen').classList.remove('hidden'); $('appScreen').classList.add('hidden');
      $('loginError').textContent = 'Sem acesso a esta empresa. Confira o código da empresa.';
      manualLogout = false; return false;
    }
    var d = (r.data || [])[0]; if (!d) { EMP = null; return true; }
    EMP = d; lsSet('empresaCodigo', d.codigo); instalaFiltroEmpresa();
    return true;
  }
  function renderEmpresa(){
    var box = $('empresaBox'); if (!box) return;
    box.classList.toggle('hidden', !EMP);
    if (!EMP) return;
    $('empresaNome').textContent = EMP.nome;
    var img = $('empresaLogo'); img.classList.toggle('hidden', !EMP.logo_url);
    if (EMP.logo_url) img.src = EMP.logo_url;
    $('empresaCfgBtn').classList.toggle('hidden', EMP.papel !== 'gestor');
  }
  $('empresaCfgBtn').addEventListener('click', function(){ $('userMenuDropdown').classList.add('hidden'); $('empresaLogoFile').click(); });
  $('empresaLogoFile').addEventListener('change', async function(){
    var f = this.files && this.files[0]; this.value = '';
    if (!f || !EMP) return;
    if (f.size > 400 * 1024) { window.alert('Use uma imagem de até 400 KB.'); return; }
    var ext = (f.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    var path = EMP.id + '/logo-' + Date.now() + '.' + ext;
    var up = await sb.storage.from('logos').upload(path, f, { upsert: true, contentType: f.type });
    if (up.error) { window.alert('Não foi possível enviar o logo.'); return; }
    var url = sb.storage.from('logos').getPublicUrl(path).data.publicUrl;
    var u = await sb.from('empresas').update({ logo_url: url }).eq('id', EMP.id);
    if (u.error) { window.alert('Não foi possível salvar o logo.'); return; }
    EMP.logo_url = url; renderEmpresa();
  });
