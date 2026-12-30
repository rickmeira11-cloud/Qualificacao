  // ---------- SCORE ----------
  function critValue(c){
    var raw = document.querySelector('.crit[data-crit="'+c+'"]').value;
    return raw === '' ? null : parseInt(raw, 10);
  }

  function computeScoreOnly(){
    var total = 0;
    crits.forEach(function(c){ total += (critValue(c) || 0) * critWeights[c]; });
    return total;
  }

  function countUnrated(){
    return crits.filter(function(c){ return critValue(c) === null; }).length;
  }

  function classify(total, financeiro, aderencia, naoAvaliados){
    if (financeiro || aderencia) {
      return { cls:'C', label:'Desqualificado',
        action: financeiro
          ? 'Regra de corte: incompatibilidade financeira grave. Agradeça, não avance, mantenha contato futuro.'
          : 'Regra de corte: ausência de aderência técnica. Agradeça, não avance, mantenha contato futuro.' };
    }
    if (naoAvaliados > 0) return { cls:'I', label:'Incompleta', action: naoAvaliados + ' critério(s) sem avaliação. Complete a pontuação para classificar o lead.' };
    if (total >= CUT_A) return { cls:'A', label:'Qualificado — prioridade', action:'Agendar discovery comercial com as pessoas envolvidas no processo.' };
    if (total >= CUT_B) return { cls:'B', label:'Em maturação', action:'Manter contato, enviar conteúdo e retomar quando o projeto estiver mais estruturado.' };
    return { cls:'C', label:'Desqualificado', action:'Não priorizar esforço comercial agora. Manter contato para o futuro.' };
  }

  function computeAndRender(){
    if (typeof syncCritBtns === 'function') syncCritBtns();
    var total = computeScoreOnly();
    var financeiro = $('flag-financeiro').checked;
    var aderencia = $('flag-aderencia').checked;
    var r = classify(total, financeiro, aderencia, countUnrated());
    $('scoreBig').textContent = total;
    $('pill').textContent = r.label;
    $('actionText').textContent = r.action;
    var box = $('resultBox');
    box.classList.remove('A','B','C','I');
    box.classList.add(r.cls);
    var chip = $('stepScore');
    if (chip) { chip.textContent = total + '/40 · ' + (r.cls === 'I' ? 'incompleta' : r.cls); chip.className = 'step-score ' + r.cls; }
    if (typeof renderIcp === 'function') renderIcp(r);
    if (typeof renderCompletude === 'function') renderCompletude(r);
    return r;
  }

  function collectFormData(){
    var data = {};
    data['f-vendedor'] = $('f-vendedor').value;
    ids.forEach(function(id){ data[id] = $(id).value; });
    crits.forEach(function(c){
      data['crit_'+c] = critValue(c);
    });
    data.flag_financeiro = $('flag-financeiro').checked;
    data.flag_aderencia = $('flag-aderencia').checked;
    data.total = computeScoreOnly();
    var r = classify(data.total, data.flag_financeiro, data.flag_aderencia, countUnrated());
    data.classificacao = r.cls;
    data.classificacao_label = r.label;
    return data;
  }

  function normTags(s){ var seen = {}, out = []; String(s || '').split(/[,;\n]/).forEach(function(t){ t = t.trim(); var k = t.toLowerCase(); if (t && !seen[k]) { seen[k] = 1; out.push(t.slice(0, 40)); } }); return out.join(', '); }
  function renderLinks(){
    var box = $('linksPreview'); if (!box) return; box.innerHTML = '';
    ($('f-links').value || '').split('\n').forEach(function(l){
      l = l.trim(); if (!l) return;
      var p = l.split('|'), url = (p.length > 1 ? p.slice(1).join('|') : p[0]).trim(), nome = (p.length > 1 ? p[0] : url).trim();
      if (!/^https?:\/\//i.test(url)) return;
      var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = '🔗 ' + nome; a.className = 'link-chip';
      box.appendChild(a);
    });
  }
  $('f-links').addEventListener('input', renderLinks);
  var fieldToColumn = {
    'f-empresa':'empresa', 'f-contato':'contato', 'f-contato-email':'contato_email', 'f-contato-telefone':'contato_telefone',
    'f-canal':'canal', 'f-cargo':'cargo', 'f-cidade':'cidade', 'f-uf':'uf', 'f-perfil-contato':'perfil_contato', 'f-segmento':'segmento',
    'f-erp':'erp', 'f-produto':'produto', 'f-timeline':'timeline', 'f-concorrencia':'concorrencia',
    'f-faturamento':'faturamento_faixa', 'f-num-usuarios':'num_usuarios', 'f-sazonalidade':'sazonalidade',
    'f-stack':'stack_atual', 'f-obs':'obs', 'f-obs-sucessao':'obs_sucessao', 'f-status':'status',
    'f-proxima-contato':'proxima_contato', 'f-tentativas':'tentativas', 'f-motivo-perda':'motivo_perda',
    'f-etapa':'etapa', 'f-proximo-passo':'proximo_passo', 'f-risco-motivo':'risco_motivo', 'f-pendencia-interna':'pendencia_interna', 'f-valor':'valor_oportunidade', 'f-concorrente':'concorrente', 'f-cnpj':'cnpj', 'f-links':'links', 'f-tags':'tags', 'f-cep':'cep', 'f-endereco':'endereco', 'f-proxima-tipo':'proxima_tipo', 'f-proxima-hora':'proxima_hora', 'f-fluxo':'fluxo', 'f-gatilho':'gatilho', 'f-consent':'consentimento', 'f-consent-em':'consentimento_em', 'f-consent-origem':'consentimento_origem'
  };

  // Porte estimado: por faturamento anual (faixa) e, na falta, pelo nº de usuários previstos.
  function classifyPorte(faturamentoFaixa, numUsuarios){
    if (faturamentoFaixa === 'Até R$5 milhões') return 'Pequeno';
    if (faturamentoFaixa === 'R$5-20 milhões' || faturamentoFaixa === 'R$20-50 milhões') return 'Médio';
    if (faturamentoFaixa === 'Acima de R$50 milhões' || faturamentoFaixa === 'R$50-80 milhões' || faturamentoFaixa === 'R$80-150 milhões' || faturamentoFaixa === 'R$150-250 milhões' || faturamentoFaixa === 'Acima de R$250 milhões') return 'Grande';
    var n = parseInt(numUsuarios, 10);
    if (!isNaN(n)) {
      if (n < 10) return 'Pequeno';
      if (n <= 50) return 'Médio';
      return 'Grande';
    }
    return null;
  }

  var PERSONA_DICAS = {
    'Dono/Sócio':'Fale direto, sem tecniquês. Foco em crescimento, profissionalização e confiança pessoal — ele decide rápido, mas é sensível a preço/payback.',
    'Financeiro/Controller':'Leve a conversa pra ROI, custo total e condições de pagamento. Compare com o custo de continuar como está (planilha, erro, retrabalho).',
    'Produção/PCP':'Fale a língua operacional: rastreabilidade, prazo de entrega, redução de erro/retrabalho. É quem sente a dor todo dia.',
    'TI/Sistemas':'Foco em integração com o que já existe, segurança dos dados e plano de migração. Evite prometer prazo sem checar com o técnico.',
    'Compras':'Processo mais formal — pergunte se existe cotação, comitê ou RFP antes de avançar. Documentação importa mais que relacionamento aqui.'
  };
  var PORTE_DICAS = {
    'Pequeno':'Porte pequeno: decisão tende a ser rápida e concentrada no dono. Ciclo curto, sensível a preço.',
    'Médio':'Porte médio: decisão por um pequeno comitê (dono + financeiro/produção). Busque um case parecido do setor.',
    'Grande':'Porte grande: decisão formal, múltiplos stakeholders, ciclo mais longo. Pergunte cedo sobre processo de compras/RFP.'
  };
  var DECISOR_HINT_POR_PORTE = {
    'Pequeno':'Pergunte direto: "Você mesmo decide ou mais alguém precisa aprovar?"',
    'Médio':'Pergunte quem mais participa: financeiro, produção, diretoria.',
    'Grande':'Pergunte pelo processo formal: existe comitê de compras? TI avalia? Vai ter RFP?'
  };
  function updatePorteEPersona(){
    var porte = classifyPorte($('f-faturamento').value, $('f-num-usuarios').value);
    var badge = $('porteBadge');
    badge.textContent = porte || '—';
    var persona = $('f-perfil-contato').value;
    var dica = $('dicaPersona');
    var partes = [];
    if (persona && PERSONA_DICAS[persona]) partes.push('<p><strong>' + escapeHtml(persona) + ':</strong> ' + escapeHtml(PERSONA_DICAS[persona]) + '</p>');
    if (porte && PORTE_DICAS[porte]) partes.push('<p>' + escapeHtml(PORTE_DICAS[porte]) + '</p>');
    dica.innerHTML = partes.join('');
    $('decisorHintPorte').textContent = (porte && DECISOR_HINT_POR_PORTE[porte]) ? DECISOR_HINT_POR_PORTE[porte] : '';
  }
  ['f-faturamento','f-num-usuarios','f-perfil-contato'].forEach(function(id){
    $(id).addEventListener('input', updatePorteEPersona);
    $(id).addEventListener('change', updatePorteEPersona);
  });

  // apresentacao/proposta: guardam o timestamp original (ou null) para não reenviar a mesma data a cada save
  var materiaisEnviados = { apresentacao: null, proposta: null };
  function renderMaterialLabel(spanId, iso){
    $(spanId).textContent = iso ? ('em ' + fmtDate(iso)) : '';
  }
  function toggleMaterial(key, checkboxId, spanId){
    if ($(checkboxId).checked) {
      if (!materiaisEnviados[key]) materiaisEnviados[key] = new Date().toISOString();
    } else {
      materiaisEnviados[key] = null;
    }
    renderMaterialLabel(spanId, materiaisEnviados[key]);
  }
  $('f-apresentacao-enviada').addEventListener('change', function(){ toggleMaterial('apresentacao', 'f-apresentacao-enviada', 'apresentacaoData'); });
  $('f-proposta-enviada').addEventListener('change', function(){ toggleMaterial('proposta', 'f-proposta-enviada', 'propostaData'); });

  // Campos de resposta dos roteiros (SDR + Roteiro de apoio). Perguntas repetidas entre os
  // dois cards usam o mesmo data-key (texto livre, guardado em roteiro_respostas) ou o mesmo
  // data-sync (campo já existente no Card 1, ex.: ERP atual / Nº de usuários).
  document.querySelectorAll('.resp-input[data-key]').forEach(function(el){
    el.addEventListener('input', function(){
      var k = el.dataset.key;
      roteiroRespostas[k] = el.value;
      document.querySelectorAll('.resp-input[data-key="' + k + '"]').forEach(function(other){
        if (other !== el) other.value = el.value;
      });
    });
  });
  document.querySelectorAll('.resp-input[data-sync]').forEach(function(el){
    el.addEventListener('input', function(){
      var target = el.dataset.sync;
      $(target).value = el.value; if (typeof syncListas === 'function' && /^f-(erp|concorrente)$/.test(target)) syncListas();
      document.querySelectorAll('.resp-input[data-sync="' + target + '"]').forEach(function(other){
        if (other !== el) other.value = el.value;
      });
    });
  });
  ['f-erp', 'f-num-usuarios'].forEach(function(id){
    $(id).addEventListener('input', function(){
      document.querySelectorAll('.resp-input[data-sync="' + id + '"]').forEach(function(el){ el.value = $(id).value; });
    });
  });

  function applyFormData(row){
    $('f-vendedor').value = row.vendedor || '';
    setTimeout(renderLinks, 0);
    ids.forEach(function(id){
      var col = fieldToColumn[id];
      if (id === 'f-status') { $(id).value = row.status || 'Rascunho'; return; }
      $(id).value = (col && row[col] != null) ? row[col] : '';
    });
    var fz = $('f-faturamento'); Array.prototype.slice.call(fz.options).forEach(function(o){ if (o.dataset.dyn) fz.removeChild(o); });
    if (!fz.value && row.faturamento_faixa) { var of = new Option(row.faturamento_faixa + ' (faixa antiga: revalide)', row.faturamento_faixa); of.dataset.dyn = '1'; fz.add(of); fz.value = row.faturamento_faixa; }
    $('f-cnpj').value = mascaraCnpj($('f-cnpj').value);
    // segmento antigo fora da lista (ex.: texto livre): mantém visível até ser reclassificado
    var sg = $('f-segmento'); Array.prototype.slice.call(sg.options).forEach(function(o){ if (o.dataset.dyn) sg.removeChild(o); });
    if (!sg.value && row.segmento) { var o = new Option(row.segmento, row.segmento); o.dataset.dyn = '1'; sg.add(o); sg.value = row.segmento; }
    renderSegRoteiro(); syncListas();
    crits.forEach(function(c){
      document.querySelector('.crit[data-crit="'+c+'"]').value = (row['crit_'+c] != null) ? row['crit_'+c] : '';
    });
    $('flag-financeiro').checked = !!row.flag_financeiro;
    $('flag-aderencia').checked = !!row.flag_aderencia;
    materiaisEnviados.apresentacao = row.apresentacao_enviada_em || null;
    materiaisEnviados.proposta = row.proposta_enviada_em || null;
    $('f-apresentacao-enviada').checked = !!materiaisEnviados.apresentacao;
    $('f-proposta-enviada').checked = !!materiaisEnviados.proposta;
    renderMaterialLabel('apresentacaoData', materiaisEnviados.apresentacao);
    renderMaterialLabel('propostaData', materiaisEnviados.proposta);
    setDores(row.dores);
    roteiroRespostas = (row.roteiro_respostas && typeof row.roteiro_respostas === 'object') ? Object.assign({}, row.roteiro_respostas) : {};
    document.querySelectorAll('.resp-input[data-key]').forEach(function(el){ el.value = roteiroRespostas[el.dataset.key] || ''; });
    document.querySelectorAll('.resp-input[data-sync]').forEach(function(el){ el.value = $(el.dataset.sync).value || ''; });
    renderTimeline(row);
    loadContatosTimeline(row);
    updatePorteEPersona();
    isDirty = false;
    computeAndRender();
  }

  function renderTimeline(row, contatos){
    var eventos = [];
    (contatos || []).forEach(function(c){ eventos.push({ ts:c.created_at, texto:'Contato: ' + c.texto, contatoId:c.id }); });
    if (row.created_at) eventos.push({ ts:row.created_at, texto:'Lead criado' });
    if (row.apresentacao_enviada_em) eventos.push({ ts:row.apresentacao_enviada_em, texto:'Apresentação enviada' });
    if (row.proposta_enviada_em) eventos.push({ ts:row.proposta_enviada_em, texto:'Proposta enviada' });
    if (row.rd_enviado_em) eventos.push({ ts:row.rd_enviado_em, texto:'Enviado para o RD CRM' });
    if (row.updated_at && row.updated_at !== row.created_at) eventos.push({ ts:row.updated_at, texto:'Última atualização (status: ' + (row.status || 'Rascunho') + ')' });
    if (row.proxima_contato) eventos.push({ ts:row.proxima_contato + 'T00:00:00', texto:'Próximo contato agendado', futuro:true });
    eventos.sort(function(a, b){ return new Date(a.ts) - new Date(b.ts); });
    var card = $('timelineCard'), list = $('timelineList');
    if (!eventos.length) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    list.innerHTML = '';
    eventos.forEach(function(ev){
      var item = document.createElement('div'); item.className = 'hist-item';
      item.innerHTML = '<div class="hist-main"><div class="hist-empresa">' + escapeHtml(ev.texto) + '</div>' +
        '<div class="hist-meta">' + (ev.futuro ? fmtDay(row.proxima_contato) : fmtDate(ev.ts)) + '</div></div>';
      if (ev.contatoId != null) {
        var del = document.createElement('button'); del.type = 'button'; del.className = 'copy-btn'; del.textContent = 'Apagar'; del.style.margin = '0 0 0 8px'; del.title = 'Apagar registro feito por engano';
        del.addEventListener('click', async function(){
          if (!confirm('Apagar este registro de contato? Não dá para desfazer.')) return;
          var r = await sb.from('lead_contatos').delete().eq('id', ev.contatoId).select('id');
          if (r.error || !r.data || !r.data.length) { alert('Não foi possível apagar (só o autor ou o gestor podem apagar).'); return; }
          loadContatosTimeline(row);
          if (typeof renderTimeline === 'function') renderTimeline(row, (contatos || []).filter(function(x){ return x.id !== ev.contatoId; }));
        });
        item.appendChild(del);
      }
      list.appendChild(item);
    });
  }

  async function loadContatosTimeline(row){
    if (!row || !row.id) return;
    var res = await sb.from('lead_contatos').select('id,texto,created_at').eq('lead_id', row.id).order('created_at', { ascending:false }).limit(50);
    if (res.error || !res.data || !res.data.length || currentEditId !== row.id) return;
    renderTimeline(row, res.data);
  }

  function clearForm(){
    ids.forEach(function(id){ $(id).value = ''; });
    renderLinks();
    $('f-vendedor').value = firstNameFromEmail(currentLoginEmail);
    $('f-status').value = 'Rascunho'; syncEtapaStatus('status');
    crits.forEach(function(c){ document.querySelector('.crit[data-crit="'+c+'"]').value = ''; });
    $('flag-financeiro').checked = false;
    $('flag-aderencia').checked = false;
    materiaisEnviados.apresentacao = null;
    materiaisEnviados.proposta = null;
    $('f-apresentacao-enviada').checked = false;
    $('f-proposta-enviada').checked = false;
    renderMaterialLabel('apresentacaoData', null);
    renderMaterialLabel('propostaData', null);
    setDores([]);
    roteiroRespostas = {};
    document.querySelectorAll('.resp-input').forEach(function(el){ el.value = ''; });
    $('timelineCard').classList.add('hidden');
    updatePorteEPersona(); syncListas();
    currentEditId = null; currentRow = null;
    isDirty = false;
    refreshAuditBtn();
    computeAndRender();
  }

  function setSaveStatus(text, isError){
    var el = $('saveStatus');
    el.textContent = text;
    el.style.color = isError ? 'var(--bad)' : 'var(--text-dim)';
  }

  function fmtDate(ts){
    try{ return new Date(ts).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' }); }
    catch(e){ return ''; }
  }

  function escapeHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch];
    });
  }

  function flattenRoteiro(obj){
    if (!obj || typeof obj !== 'object') return '';
    return Object.keys(obj).filter(function(k){ return obj[k]; })
      .map(function(k){ return (ROTEIRO_LABELS[k] || k) + ': ' + obj[k]; }).join(' | ');
  }

  var allHistoryRows = [];
  var histPage = 0;
  var histDestaque = null, histAviso = '';
  var histSeq = 0;
  var histChannel = null;
  var histDebounce = null;

