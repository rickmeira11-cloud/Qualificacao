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
