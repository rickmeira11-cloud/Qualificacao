
  // ---------- FICHA EM 3 TELAS ----------
  // Cadastro de Leads (1), Qualificação (2) e Acompanhamento Comercial (3) são telas separadas (rotas próprias)
  // sobre o mesmo formulário; todos os campos continuam no DOM, então coleta e validação não mudam.
  var stepAtual = 1;
  var ROTA_PASSO = [null, 'cad', 'qual', 'acom'];
  function mostraPasso(n){
    stepAtual = n;
    atualizaTelaFicha();
  }
 function perdaVisivel(){
    var st = $('f-status').value, perdeu = st === 'Perdida' || st === 'Descartada';
    var mostra = perdeu || !!$('f-motivo-perda').value || !!$('f-concorrente').value;
    $('rowMotivo').classList.toggle('hidden', !mostra); $('boxConcorrente').classList.toggle('hidden', !mostra);
  }
  $('f-status').addEventListener('change', perdaVisivel);
  // Lead única em abas (Cadastro · Qualificação · Acompanhamento), sem bloqueio (Cadastro, Qualificação e Acompanhamento).
  function atualizaTelaFicha(){
    perdaVisivel();
    if ($('dicaCad')) $('dicaCad').classList.toggle('dica-off', !!currentEditId);
    ['cadMais', 'acomMais'].forEach(function(id){
      var cm = $(id); if (!cm) return;
      if (!cm._ini) { cm._ini = true; cm.open = window.matchMedia('(min-width:901px)').matches; }
      if (currentEditId && !cm._edit) { cm._edit = true; if (id === 'cadMais' || window.matchMedia('(min-width:901px)').matches) cm.open = true; }
      if (!currentEditId) cm._edit = false;
    });
    var tem = !!currentEditId;
    document.querySelectorAll('#fichaView [data-step]').forEach(function(el){ el.classList.toggle('step-hidden', el.dataset.step.split(' ').indexOf(String(stepAtual)) < 0); });
    document.querySelectorAll('#fichaTabs [data-ftab]').forEach(function(b){ var on = Number(b.dataset.ftab) === stepAtual; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var tabOn = document.querySelector('#fichaTabs [data-ftab].on'), tabBox = $('fichaTabs');
    if (tabOn && tabBox && tabBox.scrollWidth > tabBox.clientWidth) tabBox.scrollTo({ left: tabOn.offsetLeft - (tabBox.clientWidth - tabOn.offsetWidth) / 2, behavior: 'smooth' });
    $('semCliente').classList.add('hidden');
    $('agendaCard').classList.add('step-hidden');
    $('timelineCard').classList.toggle('step-hidden', !tem || stepAtual !== 3);
    $('stepActions').classList.remove('step-hidden');
    var emp = ($('f-empresa').value || '').trim(), cnpj = ($('f-cnpj').value || '').trim();
    $('cbAtual').textContent = tem ? ('Lead: ' + (emp || 'sem nome') + (cnpj ? ' · ' + cnpj : '')) : 'Novo lead (ainda não salvo)';
    $('cbAtual').classList.toggle('on', tem);
    $('stepPrev').classList.add('hidden');
    $('stepNext').classList.add('hidden');
    $('stepScore').classList.toggle('hidden', !tem);
    $('cbNovo').classList.toggle('hidden', !currentEditId);
    aplicaRoteiro();
    atualizaAcoesRapidas();
    atualizaRascunho();
    dupReset();
  }
  document.querySelectorAll('#fichaTabs [data-ftab]').forEach(function(b){ b.addEventListener('click', function(){ location.hash = '#/' + ROTAS[ROTA_PASSO[Number(b.dataset.ftab)]]; window.scrollTo({ top:0 }); }); });
  ['f-empresa', 'f-cnpj'].forEach(function(id){ $(id).addEventListener('input', atualizaTelaFicha); });
  function focaCampo(id){
    var el = $(id); if (!el) return;
    var st = el.closest('[data-step]'); if (st) showView(ROTA_PASSO[Number(st.dataset.step.split(' ')[0])]);
    el.focus();
  }
  $('stepPrev').addEventListener('click', function(){ location.hash = '#/' + ROTAS[ROTA_PASSO[Math.max(1, stepAtual - 1)]]; window.scrollTo({ top:0, behavior:'smooth' }); });
  $('stepNext').addEventListener('click', async function(){
    if ((!currentEditId && stepAtual === 1) || isDirty) { var ok = await saveLead(); if (!ok || !currentEditId) return; }
    location.hash = '#/' + ROTAS[ROTA_PASSO[Math.min(3, stepAtual + 1)]]; window.scrollTo({ top:0, behavior:'smooth' });
  });
  $('semClienteCad').addEventListener('click', function(){ location.hash = '#/' + ROTAS.cad; });

  // Script do SDR e Roteiro de apoio: só na tela de Qualificação e opcionais (preferência lembrada).
  var roteiroPref = false;
  try { roteiroPref = localStorage.getItem('roteiroAberto') === '1'; } catch(e) {}
  function aplicaRoteiro(){
    var tela = !!currentEditId, aberto = tela && roteiroPref;
    $('roteiroToggle').classList.toggle('hidden', !tela);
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

  // Busca do lead (chave principal): CNPJ ou nome.
  var cbTimer = null, cbSeq = 0;
  function cbFecha(){ $('cbRes').classList.add('hidden'); }
  function novoComTexto(q){
    if (!confirmDiscard()) return;
    clearForm(); showView('cad'); cbFecha(); $('cbInput').value = '';
    var dig = q.replace(/\D/g, '');
    if (dig.length >= 11 && !/[A-Za-zÀ-ú]/.test(q)) $('f-cnpj').value = formataCnpj(dig); else $('f-empresa').value = q;
    isDirty = true; atualizaTelaFicha(); $('f-empresa').focus();
  }
  async function cbBusca(){
    var q = $('cbInput').value.trim(), box = $('cbRes'), seq = ++cbSeq, dig = q.replace(/\D/g, '');
    if (q.length < 2 && dig.length < 4) { cbFecha(); return; }
    var r = await buscaLeads(q, 8);
    if (seq !== cbSeq) return;
    box.innerHTML = ''; box.classList.remove('hidden');
    if (r.error) { box.innerHTML = '<p class="side-note" style="margin:8px;">Não foi possível buscar agora.</p>'; return; }
    (r.data || []).forEach(function(row){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'option'); it.tabIndex = 0;
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div><div class="hist-meta">' +
        escapeHtml([row.cnpj ? formataCnpj(row.cnpj) : 'sem CNPJ', row.contato, vn(row.vendedor)].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div class="hist-right"><span class="hist-pill" style="background:var(--surface-2); color:var(--text-dim);">' + escapeHtml(row.etapa || row.status || 'Rascunho') + '</span></div>';
      var go = function(){ cbFecha(); $('cbInput').value = ''; openLead(row); };
      it.addEventListener('click', go); it.addEventListener('keydown', function(e){ if (e.key === 'Enter') go(); });
      box.appendChild(it);
    });
    var novo = document.createElement('div'); novo.className = 'hist-item'; novo.setAttribute('role', 'option'); novo.tabIndex = 0;
    novo.innerHTML = '<div class="hist-main"><div class="hist-empresa">+ Cadastrar novo lead com "' + escapeHtml(q) + '"</div><div class="hist-meta">' + ((r.data || []).length ? 'Não é nenhum destes?' : 'Nenhum lead encontrado.') + '</div></div>';
    var goNovo = function(){ novoComTexto(q); };
    novo.addEventListener('click', goNovo); novo.addEventListener('keydown', function(e){ if (e.key === 'Enter') goNovo(); });
    box.appendChild(novo);
  }
  $('cbInput').addEventListener('input', function(){ clearTimeout(cbTimer); cbTimer = setTimeout(cbBusca, 300); });
  $('cbInput').addEventListener('keydown', function(e){ if (e.key === 'Escape') { cbFecha(); this.blur(); } });
  document.addEventListener('click', function(e){ if (!$('clienteBar').contains(e.target)) cbFecha(); });
  $('cbNovo').addEventListener('click', function(){ if (!confirmDiscard()) return; clearForm(); showView('cad'); $('cbInput').value = ''; $('f-empresa').focus(); });
  atualizaTelaFicha();
