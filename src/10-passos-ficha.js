
  // ---------- FICHA EM 3 PASSOS ----------
  // Todos os campos continuam no DOM (coleta e validação inalteradas); só alterna a visibilidade dos blocos.
  function mostraPasso(n){
    document.querySelectorAll('#fichaView [data-step]').forEach(function(el){ el.classList.toggle('step-hidden', Number(el.dataset.step) !== n); });
    document.querySelectorAll('.stepper .step').forEach(function(b){
      var on = Number(b.dataset.go) === n; b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    $('stepPrev').classList.toggle('hidden', n === 1);
    $('stepNext').classList.toggle('hidden', n === 3);
    stepAtual = n;
  }
  var stepAtual = 1;
  function focaCampo(id){
    var el = $(id); if (!el) return;
    var st = el.closest('[data-step]'); if (st) mostraPasso(Number(st.dataset.step));
    el.focus();
  }
  document.querySelectorAll('.stepper .step').forEach(function(b){ b.addEventListener('click', function(){ mostraPasso(Number(b.dataset.go)); window.scrollTo({ top:0, behavior:'smooth' }); }); });
  $('stepPrev').addEventListener('click', function(){ mostraPasso(Math.max(1, stepAtual - 1)); window.scrollTo({ top:0, behavior:'smooth' }); });
  $('stepNext').addEventListener('click', function(){ mostraPasso(Math.min(3, stepAtual + 1)); window.scrollTo({ top:0, behavior:'smooth' }); });
  function aplicaRoteiro(aberto){
    $('fichaSide').classList.toggle('hidden', !aberto);
    $('fichaGrid').classList.toggle('no-side', !aberto);
    $('roteiroToggle').setAttribute('aria-expanded', aberto ? 'true' : 'false');
  }
  $('roteiroToggle').addEventListener('click', function(){
    var aberto = $('fichaSide').classList.contains('hidden');
    aplicaRoteiro(aberto);
    try { localStorage.setItem('roteiroAberto', aberto ? '1' : '0'); } catch(e) {}
  });
  try { aplicaRoteiro(localStorage.getItem('roteiroAberto') === '1'); } catch(e) { aplicaRoteiro(false); }
  mostraPasso(1);
