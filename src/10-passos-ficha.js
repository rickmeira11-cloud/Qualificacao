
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
    aplicaRoteiro();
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
  // Script do SDR e Roteiro de apoio: só existem no passo 2 e o usuário escolhe se quer ver (preferência lembrada).
  var roteiroPref = false;
  try { roteiroPref = localStorage.getItem('roteiroAberto') === '1'; } catch(e) {}
  function aplicaRoteiro(){
    var noPasso2 = stepAtual === 2, aberto = noPasso2 && roteiroPref;
    $('roteiroToggle').classList.toggle('hidden', !noPasso2);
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
  mostraPasso(1);
