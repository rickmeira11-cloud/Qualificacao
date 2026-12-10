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
