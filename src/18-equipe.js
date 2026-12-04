  // ---------- Equipe: o gestor gere os acessos da própria empresa ----------
  function mostraBtnEquipe(){ $('eqBtn').classList.toggle('hidden', !(isGestor && EMP)); }
  $('eqBtn').addEventListener('click', function(){ location.hash = '#/' + ROTAS.eq; });
  function showEquipeView(){ showView('eq'); loadEquipe(); carregaSegsEq(); }
  async function loadEquipe(){
    var r = await sb.rpc('membros_empresa', { p_empresa: EMP.id });
    var tb = $('eqTabela').querySelector('tbody'); tb.innerHTML = '';
    if (r.error) { $('eqMsg').textContent = 'Não foi possível carregar a equipe.'; return; }
    (r.data || []).forEach(function(m){
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = m.email; tr.appendChild(td1);
      var td2 = document.createElement('td'), sel = document.createElement('select');
      sel.innerHTML = '<option value="vendedor">Vendedor</option><option value="gestor">Gestor</option>'; sel.value = m.papel; td2.appendChild(sel); tr.appendChild(td2);
      var td3 = document.createElement('td'), ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = m.ativo; td3.appendChild(ck); tr.appendChild(td3);
      var salvar = async function(){
        var x = await sb.rpc('set_membro', { p_empresa: EMP.id, p_user: m.user_id, p_papel: sel.value, p_ativo: ck.checked });
        $('eqMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível alterar: ' + x.error.message) : 'Acesso atualizado.';
        if (x.error) loadEquipe();
      };
      sel.addEventListener('change', salvar); ck.addEventListener('change', salvar);
      var td4 = document.createElement('td'), rm = document.createElement('button'); rm.type = 'button'; rm.className = 'copy-btn'; rm.textContent = 'Remover';
      rm.addEventListener('click', async function(){
        if (!window.confirm('Remover o acesso de ' + m.email + ' a esta empresa?')) return;
        var x = await sb.rpc('remover_membro', { p_empresa: EMP.id, p_user: m.user_id });
        $('eqMsg').textContent = x.error ? (/ultimo_gestor/.test(x.error.message) ? 'A empresa precisa de ao menos um gestor ativo.' : 'Não foi possível remover: ' + x.error.message) : 'Acesso removido.';
        loadEquipe();
      });
      td4.appendChild(rm); tr.appendChild(td4);
      tb.appendChild(tr);
    });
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
    $('eq-email').value = ''; $('eq-senha').value = ''; msg.textContent = 'Acesso adicionado.';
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
    SEG_EMP = arr.length ? arr : null; aplicaPacote(EMP.vertical);
    msg.textContent = arr.length ? 'Segmentos salvos.' : 'Usando o padrão do tipo de negócio.';
  });
