
  // ---------- FICHA EM 3 TELAS ----------
  // Cadastro de Leads (1), Qualificação (2) e Acompanhamento Comercial (3) são telas separadas (rotas próprias)
  // sobre o mesmo formulário; todos os campos continuam no DOM, então coleta e validação não mudam.
  var stepAtual = 1;
  var ROTA_PASSO = [null, 'cad', 'qual', 'acom'];
  function mostraPasso(n){
    stepAtual = n;
    atualizaTelaFicha();
  }
  function atualizaTelaFicha(){
    var n = stepAtual, tem = !!currentEditId, bloqueado = n > 1 && !tem;
    document.querySelectorAll('#fichaView [data-step]').forEach(function(el){ el.classList.toggle('step-hidden', el.dataset.step.split(' ').indexOf(String(n)) < 0 || bloqueado); });
    $('semCliente').classList.toggle('hidden', !bloqueado);
    $('agendaCard').classList.add('step-hidden');
    $('timelineCard').classList.toggle('step-hidden', n !== 3);
    $('stepActions').classList.toggle('step-hidden', bloqueado);
    var emp = ($('f-empresa').value || '').trim(), cnpj = ($('f-cnpj').value || '').trim();
    $('cbAtual').textContent = tem ? ('Lead: ' + (emp || 'sem nome') + (cnpj ? ' · ' + cnpj : '')) : (n === 1 ? 'Novo lead (ainda não salvo)' : 'Nenhum lead selecionado');
    $('cbAtual').classList.toggle('on', tem);
    $('stepPrev').classList.toggle('hidden', n === 1);
    $('stepNext').classList.toggle('hidden', n === 3);
    $('stepNext').textContent = n === 1 ? (tem ? 'Continuar →' : 'Salvar e continuar →') : 'Continuar →';
    $('stepScore').classList.toggle('hidden', n === 1 || bloqueado);
    $('cbNovo').classList.toggle('hidden', n !== 1);
    aplicaRoteiro();
  }
  ['f-empresa', 'f-cnpj'].forEach(function(id){ $(id).addEventListener('input', atualizaTelaFicha); });
  function focaCampo(id){
    var el = $(id); if (!el) return;
    var st = el.closest('[data-step]'); if (st) showView(ROTA_PASSO[Number(st.dataset.step.split(' ')[0])]);
    el.focus();
  }
  $('stepPrev').addEventListener('click', function(){ location.hash = '#/' + ROTAS[ROTA_PASSO[Math.max(1, stepAtual - 1)]]; window.scrollTo({ top:0, behavior:'smooth' }); });
  $('stepNext').addEventListener('click', async function(){
    if (stepAtual === 1 && !currentEditId) { var ok = await saveLead(); if (!ok || !currentEditId) return; }
    location.hash = '#/' + ROTAS[ROTA_PASSO[Math.min(3, stepAtual + 1)]]; window.scrollTo({ top:0, behavior:'smooth' });
  });
  $('semClienteCad').addEventListener('click', function(){ location.hash = '#/' + ROTAS.cad; });

  // Script do SDR e Roteiro de apoio: só na tela de Qualificação e opcionais (preferência lembrada).
  var roteiroPref = false;
  try { roteiroPref = localStorage.getItem('roteiroAberto') === '1'; } catch(e) {}
  function aplicaRoteiro(){
    var tela = stepAtual === 2 && !!currentEditId, aberto = tela && roteiroPref;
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
    var like = likePattern(q).replace(/[,()]/g, ' ');
    var filtros = ['empresa.ilike.' + like];
    if (dig.length >= 4) filtros.push('cnpj.like.%' + dig + '%');
    var r = await sb.from('leads').select('*').is('deleted_at', null).order('updated_at', { ascending:false }).limit(8).or(filtros.join(','));
    if (seq !== cbSeq) return;
    box.innerHTML = ''; box.classList.remove('hidden');
    if (r.error) { box.innerHTML = '<p class="side-note" style="margin:8px;">Não foi possível buscar agora.</p>'; return; }
    (r.data || []).forEach(function(row){
      var it = document.createElement('div'); it.className = 'hist-item'; it.setAttribute('role', 'option'); it.tabIndex = 0;
      it.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(row.empresa || 'Sem nome') + '</div><div class="hist-meta">' +
        escapeHtml([row.cnpj ? formataCnpj(row.cnpj) : 'sem CNPJ', row.contato, row.vendedor].filter(Boolean).join(' · ')) + '</div></div>' +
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
