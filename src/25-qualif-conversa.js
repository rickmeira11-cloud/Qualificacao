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
