  // ---------- AÇÕES DE 1 TOQUE (sempre com confirmação) ----------
  function confirmaAcao(msg){ return window.confirm(msg); }
  function atualizaAcoesRapidas(){
    var box = $('cbQuick'); if (!box) return;
    var tem = !!currentEditId && !!currentRow, tel = tem ? normalizaTelefone(currentRow.contato_telefone) : '';
    box.classList.toggle('hidden', !tem);
    $('qkLigar').classList.toggle('hidden', !tel); $('qkWhats').classList.toggle('hidden', !tel);
  }
  function qkNome(){ return (currentRow && currentRow.empresa) || 'este lead'; }
  $('qkLigar').addEventListener('click', function(){
    var tel = normalizaTelefone(currentRow && currentRow.contato_telefone); if (!tel) return;
    if (confirmaAcao('Ligar para ' + qkNome() + ' (' + (currentRow.contato_telefone || tel) + ')?')) window.location.href = 'tel:+' + tel;
  });
  $('qkWhats').addEventListener('click', function(){
    var tel = normalizaTelefone(currentRow && currentRow.contato_telefone); if (!tel) return;
    if (!confirmaAcao('Abrir o WhatsApp para ' + qkNome() + ' e registrar o envio com reagendamento pela cadência?')) return;
    var msg = montaMensagem(MODELOS_MSG[currentRow.etapa || ''] != null ? (currentRow.etapa || '') : '', currentRow, nomeApp());
    window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    quickRegistro(currentRow, 'WhatsApp enviado.', [$('qkWhats')]);
  });
  $('qkRegistrar').addEventListener('click', function(){ if (currentRow) openContato(currentRow); });
  document.querySelectorAll('[data-qkdias]').forEach(function(b){
    b.addEventListener('click', async function(){
      if (!currentRow || !currentEditId) return;
      var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + Number(b.dataset.qkdias));
      var iso = isoDay(d);
      if (!confirmaAcao('Agendar o próximo contato de ' + qkNome() + ' para ' + iso.split('-').reverse().join('/') + '?')) return;
      b.disabled = true;
      var r = await sb.from('leads').update({ proxima_contato: iso }).eq('id', currentEditId);
      b.disabled = false;
      if (r.error) { console.error(r.error); window.alert('Não foi possível agendar agora.'); return; }
      currentRow.proxima_contato = iso; $('f-proxima-contato').value = iso;
      setSaveStatus('Próximo contato agendado para ' + iso.split('-').reverse().join('/') + '.');
    });
  });

  // ---------- HOJE ENXUTA: 3 blocos + "Ver mais" ----------
  var hojeMaisAberto = false;
  try { hojeMaisAberto = localStorage.getItem('hojeMais') === '1'; } catch(e) {}
  function aplicaHojeMais(){
    $('hojeMais').classList.toggle('hidden', !hojeMaisAberto);
    $('hojeMaisBtn').setAttribute('aria-expanded', hojeMaisAberto ? 'true' : 'false');
    $('hojeMaisBtn').textContent = hojeMaisAberto ? 'Ver menos ▴' : 'Ver mais ▾';
  }
  $('hojeMaisBtn').addEventListener('click', function(){
    hojeMaisAberto = !hojeMaisAberto;
    try { localStorage.setItem('hojeMais', hojeMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaHojeMais();
  });
  aplicaHojeMais();

  // ---------- VISÃO GERAL: análises detalhadas recolhidas ----------
  var dashMaisAberto = false;
  try { dashMaisAberto = localStorage.getItem('dashMais') === '1'; } catch(e) {}
  function aplicaDashMais(){
    $('dashMais').classList.toggle('hidden', !dashMaisAberto);
    $('dashMaisBtn').setAttribute('aria-expanded', dashMaisAberto ? 'true' : 'false');
    $('dashMaisBtn').textContent = dashMaisAberto ? 'Ver menos ▴' : 'Ver análises detalhadas ▾';
  }
  $('dashMaisBtn').addEventListener('click', function(){
    dashMaisAberto = !dashMaisAberto;
    try { localStorage.setItem('dashMais', dashMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaDashMais();
  });
  aplicaDashMais();

  // ---------- COMERCIAL: análises detalhadas recolhidas ----------
  var comMaisAberto = false;
  try { comMaisAberto = localStorage.getItem('comMais') === '1'; } catch(e) {}
  function aplicaComMais(){
    $('comMais').classList.toggle('hidden', !comMaisAberto);
    $('comMaisBtn').setAttribute('aria-expanded', comMaisAberto ? 'true' : 'false');
    $('comMaisBtn').textContent = comMaisAberto ? 'Ver menos análises ▴' : 'Ver análises detalhadas ▾';
  }
  $('comMaisBtn').addEventListener('click', function(){
    comMaisAberto = !comMaisAberto;
    try { localStorage.setItem('comMais', comMaisAberto ? '1' : '0'); } catch(e) {}
    aplicaComMais();
  });
  aplicaComMais();

  // ---------- LEADS: menu "Mais" fecha ao escolher ou ao clicar fora ----------
  (function(){
    var m = $('histMenu'); if (!m) return;
    m.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('.hist-menu-list button')) setTimeout(function(){ m.open = false; }, 0); });
    document.addEventListener('click', function(e){ if (m.open && !m.contains(e.target)) m.open = false; });
  })();

  // Dica do cadastro: dispensável (lembra a escolha)
  (function(){
    var d = $('dicaCad'), x = $('dicaCadX'); if (!d || !x) return;
    try { if (localStorage.getItem('dicaCad') === '1') d.classList.add('hidden'); } catch (e) {}
    x.addEventListener('click', function(){ d.classList.add('hidden'); try { localStorage.setItem('dicaCad', '1'); } catch (e) {} });
  })();

  // Tabelas de Equipe/Administração: rótulos por célula (cartões no celular)
  (function(){
    ['eqTabela', 'admTabela', 'admMembros', 'admVertTabela'].forEach(function(id){
      var t = $(id); if (!t || !window.MutationObserver) return;
      var tb = t.querySelector('tbody'), ocupado = false;
      function rotula(){
        if (ocupado) return; ocupado = true;
        var th = [].map.call(t.querySelectorAll('thead th'), function(x){ return x.textContent; });
        [].forEach.call(tb.rows, function(tr){ [].forEach.call(tr.cells, function(td, i){ if (td.colSpan === 1 && !td.hasAttribute('data-l')) td.setAttribute('data-l', th[i] || ''); }); });
        ocupado = false;
      }
      new MutationObserver(rotula).observe(tb, { childList: true });
      rotula();
    });
  })();

  // Linha do tempo recolhível; nota compacta sincronizada com o Resultado
  (function(){
    var tl = $('timelineCard'), h = tl && tl.querySelector('h2');
    if (h) {
      var alterna = function(){ var c = tl.classList.toggle('colapsado'); h.setAttribute('aria-expanded', String(!c)); };
      h.addEventListener('click', alterna);
      h.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } });
    }
    var rb = $('resultBox'); if (!rb || !window.MutationObserver) return;
    function sync(){
      $('nmScore').textContent = $('scoreBig').textContent;
      $('nmPill').textContent = $('pill').textContent; $('nmPill').className = $('pill').className;
      $('nmTxt').textContent = $('actionText').textContent;
    }
    new MutationObserver(sync).observe(rb, { childList: true, subtree: true, characterData: true, attributes: true });
    sync();
  })();

// Botão flutuante "Salvar" no celular enquanto o botão principal está fora da tela
(function(){
  var fab = $('saveFab'), alvo = $('saveBtn'), vis = false;
  if (!fab || !alvo || !window.IntersectionObserver) return;
  function mostra(){ fab.classList.toggle('hidden', !(currentEditId && !vis && !$('fichaView').classList.contains('hidden') && window.matchMedia('(max-width:900px)').matches)); }
  new IntersectionObserver(function(e){ vis = e[0].isIntersecting; mostra(); }).observe(alvo);
  window.addEventListener('hashchange', function(){ setTimeout(mostra, 50); });
  window.addEventListener('scroll', mostra, { passive: true });
  fab.addEventListener('click', function(){ alvo.click(); });
})();

// Abas roláveis (.dash-tabs): centraliza a aba ativa depois do toque
(function(){
  document.addEventListener('click', function(e){
    var tab = e.target.closest && e.target.closest('.dash-tabs .dash-tab'); if (!tab) return;
    var box = tab.parentElement;
    setTimeout(function(){
      var on = box.querySelector('.dash-tab.active, [aria-selected="true"]') || tab;
      if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
    }, 30);
  });
})();
