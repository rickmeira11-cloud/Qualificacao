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
        itens.push({ ts: x.changed_at, email: x.changed_by_email, texto: (LOG_ACAO_ROTULO[x.action] || x.action) + ' a ficha' + (d.empresa ? ' ' + d.empresa : ''), linhas: linhas });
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
