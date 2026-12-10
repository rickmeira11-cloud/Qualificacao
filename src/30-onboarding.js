  // ---------- ONBOARDING (primeiro acesso) ----------
  // 4 passos curtos na primeira entrada de cada usuário; reabre em "Como usar o Mira" no menu da conta.
  var ONB = [
    { t:'Bem-vindo ao Mira', h:'Mire no lead certo!', p:'Em poucos minutos você cadastra, qualifica e acompanha seus leads. Veja como funciona em 3 passos.' },
    { t:'1 · Cadastre', h:'Comece pelo essencial', p:'Clique em <b>Novo lead</b> e preencha só empresa, contato, telefone ou e-mail e canal. O restante pode ficar para depois: seu rascunho é guardado neste aparelho enquanto você digita.' },
    { t:'2 · Qualifique', h:'Responda Sim, Em parte ou Não', p:'Na aba <b>Qualificação</b>, cada critério tem 3 botões. A pontuação e a classificação (A, B, C) aparecem na hora, sem fórmulas.' },
    { t:'3 · Acompanhe', h:'Nunca esqueça o próximo contato', p:'Na aba <b>Acompanhamento</b>, use os atalhos <b>+1, +3 ou +7 dias</b> para agendar. O <b>Painel</b> mostra o que fazer hoje, atrasos e a agenda. Toda ação importante pede sua confirmação.' }
  ];
  var onbI = 0;
  function onbChave(){ return 'onboardingVisto:' + (currentLoginEmail || currentUserEmail || ''); }
  function onbRender(){
    var s = ONB[onbI];
    $('onbTitle').textContent = s.t;
    $('onbSlide').innerHTML = '<h3>' + s.h + '</h3><p>' + s.p + '</p>';
    $('onbDots').innerHTML = ONB.map(function(_, i){ return '<span class="' + (i === onbI ? 'on' : '') + '"></span>'; }).join('');
    $('onbVoltar').classList.toggle('hidden', onbI === 0);
    $('onbPular').classList.toggle('hidden', onbI === ONB.length - 1);
    $('onbProx').textContent = onbI === ONB.length - 1 ? 'Cadastrar meu primeiro lead' : 'Próximo';
  }
  function onbAbre(){ onbI = 0; onbRender(); showModal($('onbModal')); }
  function onbFecha(){ try { localStorage.setItem(onbChave(), '1'); } catch (e) {} hideModal($('onbModal')); }
  function ofereceOnboarding(){
    if (navigator.webdriver) return;
    var visto = false; try { visto = localStorage.getItem(onbChave()) === '1'; } catch (e) {}
    if (!visto) onbAbre();
  }
  $('onbProx').addEventListener('click', function(){
    if (onbI < ONB.length - 1) { onbI++; onbRender(); return; }
    onbFecha(); $('novoBtn').click();
  });
  $('onbVoltar').addEventListener('click', function(){ if (onbI > 0) { onbI--; onbRender(); } });
  $('onbPular').addEventListener('click', onbFecha);
  $('onbFechar').addEventListener('click', onbFecha);
  $('onbAbrirBtn').addEventListener('click', function(){ $('userMenuDropdown').classList.add('hidden'); onbAbre(); });
