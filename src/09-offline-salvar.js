  function lerFila(){ try { return JSON.parse(localStorage.getItem(FILA_KEY) || '[]'); } catch(e) { return []; } }
  function gravaFila(f){ try { localStorage.setItem(FILA_KEY, JSON.stringify(f)); } catch(e) {} }
  function enfileira(rec){ var f = lerFila(); f.push(rec); gravaFila(f); }
  // Edição de ficha existente feita sem conexão: mantém só a última por ficha e guarda a data-base para detectar conflito.
  function enfileiraEdicao(id, record, base){
    var f = lerFila(), ant = null;
    f = f.filter(function(x){ if (x.tipo === 'update' && x.id === id) { ant = x; return false; } return true; });
    f.push({ tipo: 'update', id: id, record: record, base: ant ? ant.base : base });
    gravaFila(f);
    if (currentRow && currentRow.id === id) Object.keys(record).forEach(function(k){ currentRow[k] = record[k]; });
  }
  function ehErroRede(err){ return !err.code && !err.status && /fetch|network|failed|load/i.test(String(err.message || '')) || err.status === 0; }
  function atualizaOffline(){
    var bar = $('offlineBar'); if (!bar) return;
    var n = lerFila().length, off = navigator.onLine === false;
    bar.classList.toggle('hidden', !off && !n);
    bar.textContent = (off ? 'Sem conexão. ' : '') + (n ? n + ' alteração(ões) aguardando envio.' : 'Você pode preencher novas fichas; elas serão enviadas quando o sinal voltar.');
  }
  var enviando = false, filaRetry = null;
  async function enviaFila(){
    if (enviando || navigator.onLine === false) return;
    var f = lerFila(); if (!f.length) { atualizaOffline(); return; }
    enviando = true;
    if (!(await garanteSessao())) { enviando = false; return; }
    var restantes = [], enviadas = 0;
    for (var i = 0; i < f.length; i++) {
      var it = f[i], r;
      if (it.tipo === 'update') {
        var cur = await sb.from('leads').select('updated_at').eq('id', it.id).maybeSingle();
        if (cur.error) { restantes.push(it); continue; }
        if (cur.data && it.base && cur.data.updated_at && new Date(cur.data.updated_at) > new Date(it.base) &&
            !window.confirm('A ficha "' + (it.record.empresa || '') + '" foi alterada por outra pessoa enquanto você estava offline. Sobrescrever com a sua edição?')) continue;
        r = await sb.from('leads').update(it.record).eq('id', it.id);
      } else {
        r = await sb.from('leads').insert(it);
      }
      if (r.error) restantes.push(it); else enviadas++;
    }
    gravaFila(restantes); enviando = false; atualizaOffline();
    if (restantes.length && !filaRetry) { filaRetry = setTimeout(function(){ filaRetry = null; enviaFila(); }, 30000); }
    if (enviadas) { setSaveStatus(enviadas + ' alteração(ões) guardada(s) offline foram enviadas.'); try { loadAgenda(); } catch(e) {} }
  }
  window.addEventListener('online', function(){ atualizaOffline(); enviaFila(); });
  window.addEventListener('offline', atualizaOffline);
  if ('serviceWorker' in navigator) { window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js').catch(function(){}); }); }

  // Campos obrigatórios por situação da ficha (Rascunho exige só empresa e CNPJ).
  function camposFaltando(){
    var v = function(id){ return String($(id).value || '').trim(); };
    var st = $('f-status').value || 'Rascunho', f = [];
    if (st !== 'Rascunho') {
      if (!v('f-contato')) f.push(['f-contato', 'Contato']);
      if (!v('f-contato-telefone') && !v('f-contato-email')) f.push(['f-contato-telefone', 'Telefone ou e-mail']);
      if (!v('f-canal')) f.push(['f-canal', 'Canal de origem']);
    }
    if (st === 'Em andamento' || st === 'Aguardando retorno cliente') {
      if (!v('f-etapa')) f.push(['f-etapa', 'Etapa']);
      if (!v('f-proxima-contato')) f.push(['f-proxima-contato', 'Próximo contato (data)']);
      if (!v('f-proximo-passo')) f.push(['f-proximo-passo', 'Próximo passo']);
    }
    if (st === 'Em nutrição' && !v('f-proxima-contato')) f.push(['f-proxima-contato', 'Próximo contato (data)']);
    if (st === 'Ganha' && !(Number(v('f-valor')) > 0)) f.push(['f-valor', 'Valor da oportunidade']);
    return f;
  }
  async function saveLead(){
    if(!$('f-empresa').value.trim()){ setSaveStatus('Informe ao menos o nome da empresa antes de salvar.', true); return false; }
    var stSave = $('f-status').value;
    if ((stSave === 'Perdida' || stSave === 'Descartada') && !$('f-motivo-perda').value) {
      setSaveStatus('Informe o motivo da perda/descarte antes de salvar.', true);
      focaCampo('f-motivo-perda');
      return false;
    }
    var cnpjDig = $('f-cnpj').value.replace(/\D/g, '');
    if (!cnpjDig) { setSaveStatus('Informe o CNPJ da empresa antes de salvar.', true); focaCampo('f-cnpj'); return false; }
    if (cnpjDig) {
      if (!validaCnpj(cnpjDig)) { setSaveStatus('CNPJ inválido. Confira os 14 dígitos.', true); focaCampo('f-cnpj'); return false; }
      var dupC = sb.from('leads').select('id,empresa').is('deleted_at', null).eq('cnpj', cnpjDig).limit(1);
      if (currentEditId) dupC = dupC.neq('id', currentEditId);
      var rc = await dupC;
      if (rc.data && rc.data.length && !window.confirm('Já existe uma ficha com este CNPJ (' + (rc.data[0].empresa || 'sem nome') + '). Salvar mesmo assim?')) {
        setSaveStatus('Salvamento cancelado: CNPJ já cadastrado.', true);
        return false;
      }
    }
    if (navigator.onLine !== false) await garanteSessao();
    var falta = camposFaltando();
    if (falta.length) {
      var lista = falta.map(function(x){ return x[1]; }).join(', ');
      if (!currentEditId || (currentRow && currentRow.status === 'Rascunho' && stSave !== 'Rascunho')) { setSaveStatus('Preencha os campos obrigatórios: ' + lista + '.', true); focaCampo(falta[0][0]); return false; }
      if (!window.confirm('Faltam campos recomendados nesta ficha: ' + lista + '. Salvar mesmo assim?')) { setSaveStatus('Faltam: ' + lista + '.', true); focaCampo(falta[0][0]); return false; }
    }
    if (!currentEditId) {
      var nomeExato = $('f-empresa').value.trim().replace(/[\\%_]/g, '\\$&');
      var dup = await sb.from('leads').select('id').is('deleted_at', null).ilike('empresa', nomeExato).limit(1);
      if (dup.data && dup.data.length && !window.confirm('Já existe uma ficha para "' + $('f-empresa').value.trim() + '". Salvar mesmo assim?')) {
        setSaveStatus('Salvamento cancelado: empresa já cadastrada.', true);
        return false;
      }
    }
    var btn = $('saveBtn');
    btn.disabled = true;
    var original = btn.textContent;
    btn.textContent = 'Salvando...';
    var ok = false;
    try{
      var d = collectFormData();
      var record = {
        vendedor: d['f-vendedor'], empresa: d['f-empresa'], contato: d['f-contato'],
        contato_email: d['f-contato-email'] || null, contato_telefone: d['f-contato-telefone'] || null,
        canal: d['f-canal'] || null, cargo: d['f-cargo'], perfil_contato: d['f-perfil-contato'] || null,
        cidade: d['f-cidade'], uf: d['f-uf'] || null, segmento: d['f-segmento'], erp: d['f-erp'],
        produto: d['f-produto'], timeline: d['f-timeline'], concorrencia: d['f-concorrencia'],
        faturamento_faixa: d['f-faturamento'], num_usuarios: toIntOrNull(d['f-num-usuarios']),
        sazonalidade: d['f-sazonalidade'], stack_atual: d['f-stack'],
        obs: d['f-obs'], obs_sucessao: d['f-obs-sucessao'], status: d['f-status'] || 'Rascunho',
        proxima_contato: d['f-proxima-contato'] || null, tentativas: toIntOrNull(d['f-tentativas']),
        motivo_perda: d['f-motivo-perda'] || null,
        etapa: d['f-etapa'] || null, proximo_passo: (d['f-proximo-passo'] || '').trim() || null,
        valor_oportunidade: d['f-valor'] === '' || d['f-valor'] == null ? null : Math.max(0, Number(d['f-valor']) || 0),
        risco_motivo: (d['f-risco-motivo'] || '').trim() || null, pendencia_interna: (d['f-pendencia-interna'] || '').trim() || null,
        flag_financeiro: d.flag_financeiro, flag_aderencia: d.flag_aderencia,
        apresentacao_enviada_em: materiaisEnviados.apresentacao, proposta_enviada_em: materiaisEnviados.proposta,
        roteiro_respostas: roteiroRespostas,
        total: d.total, classificacao: d.classificacao, classificacao_label: d.classificacao_label
      };
      crits.forEach(function(c){ record['crit_'+c] = d['crit_'+c]; });
      var concNome = (d['f-concorrente'] || '').trim();
      if (currentEditId) record.updated_at = new Date().toISOString();
      if (concNome || currentEditId) record.concorrente = concNome || null;
      var doresArr = getDores();
      if (doresArr.length || (currentRow && currentRow.dores && currentRow.dores.length)) record.dores = doresArr;
      var tagsTxt = normTags(d['f-tags']);
      if (tagsTxt || currentEditId) record.tags = tagsTxt || null;
      var linksTxt = (d['f-links'] || '').trim();
      if (linksTxt || currentEditId) record.links = linksTxt || null;
      var cepNum = (d['f-cep'] || '').replace(/\D/g, '');
      if (cepNum || currentEditId) record.cep = cepNum || null;
      var endTxt = (d['f-endereco'] || '').trim();
      if (endTxt || currentEditId) record.endereco = endTxt || null;
      [['f-proxima-tipo','proxima_tipo'],['f-proxima-hora','proxima_hora'],['f-fluxo','fluxo'],['f-gatilho','gatilho']].forEach(function(p){
        var val = d[p[0]] || null;
        if (val || (currentRow && currentRow[p[1]])) record[p[1]] = val;
      });
      var cnpjNum = (d['f-cnpj'] || '').replace(/\D/g, '');
      if (cnpjNum || currentEditId) record.cnpj = cnpjNum || null;

      var query;
      if (currentEditId) {
        if (navigator.onLine === false) { enfileiraEdicao(currentEditId, record, currentRow && currentRow.updated_at); isDirty = false; setSaveStatus('Sem conexão: alterações de "' + d['f-empresa'] + '" guardadas no aparelho e serão enviadas quando o sinal voltar.'); atualizaOffline(); return true; }
        query = sb.from('leads').update(record).eq('id', currentEditId).select().single();
      } else {
        if (navigator.onLine === false) { enfileira(record); isDirty = false; setSaveStatus('Sem conexão: ficha de "' + d['f-empresa'] + '" guardada no aparelho e será enviada quando o sinal voltar.'); atualizaOffline(); return true; }
        query = sb.from('leads').insert(record).select().single();
      }
      var { data, error } = await query;
      if (error && currentEditId && ehErroRede(error)) { enfileiraEdicao(currentEditId, record, currentRow && currentRow.updated_at); isDirty = false; setSaveStatus('Sem conexão: alterações de "' + d['f-empresa'] + '" guardadas no aparelho e serão enviadas quando o sinal voltar.'); atualizaOffline(); return true; }
      if (error && !currentEditId && ehErroRede(error)) { enfileira(record); isDirty = false; setSaveStatus('Sem conexão: ficha de "' + d['f-empresa'] + '" guardada no aparelho e será enviada quando o sinal voltar.'); atualizaOffline(); return true; }
      if (error) throw error;
      currentEditId = data.id; if (data && data.id) currentRow = data;
      refreshAuditBtn(); atualizaUltAtu();
      isDirty = false;
      loadAgenda();
      var avisoQ = ($('qldChip') && /falta:/.test($('qldChip').textContent)) ? ' ' + $('qldChip').textContent : '';
      setSaveStatus('Ficha de "' + d['f-empresa'] + '" salva no histórico.' + avisoQ);
      ok = true;
    }catch(e){
      console.error(e);
      if (e && (e.status === 401 || /jwt/i.test(e.message || ''))) { setSaveStatus('Sessão expirada. Entre novamente.', true); handleSignedOut(); return false; }
      var detalhe = e && (e.message || e.details || e.hint) ? ' (' + [e.message, e.details, e.hint].filter(Boolean).join(' — ') + ')' : '';
      setSaveStatus(e && e.code === '42501' ? 'Sem permissão para salvar esta ficha.' : 'Não foi possível salvar agora. Tente novamente.' + detalhe, true);
      ok = false;
    }finally{
      btn.disabled = false;
      btn.textContent = original;
    }
    return ok;
  }

  // Salvar: grava e volta ao Histórico de Leads (lista atualizada, mais recentes primeiro).
  async function salvarEVoltar(){
    var id0 = currentEditId;
    var ok = await saveLead();
    if (!ok) return;
    histDestaque = currentEditId || id0 || null;
    histAviso = navigator.onLine === false || (typeof filaOffline !== 'undefined' && filaOffline && filaOffline.length) ? 'Há alterações aguardando sincronização; elas aparecem aqui quando o sinal voltar.' : '';
    location.hash = '#/' + ROTAS.hist;
    if (currentView === 'hist') loadHistory(true);
    window.scrollTo({ top:0 });
  }
  $('saveBtn').addEventListener('click', salvarEVoltar);

  $('copyBtn').addEventListener('click', function(){
    var d = collectFormData();
    var lines = [
      'QUALIFICAÇÃO COMERCIAL — LEAD',
      'Vendedor: ' + d['f-vendedor'],
      'Canal de origem: ' + d['f-canal'],
      'Empresa: ' + d['f-empresa'],
      'Contato: ' + d['f-contato'],
      'E-mail do contato: ' + d['f-contato-email'],
      'Telefone do contato: ' + d['f-contato-telefone'],
      'Cargo: ' + d['f-cargo'],
      'Cidade/UF: ' + d['f-cidade'] + (d['f-uf'] ? ' / ' + d['f-uf'] : ''),
      'Produto de interesse: ' + d['f-produto'],
      'Segmento: ' + d['f-segmento'],
      'ERP atual: ' + d['f-erp'],
      'Prazo de decisão: ' + d['f-timeline'],
      'Avaliando outra solução: ' + d['f-concorrencia'],
      'Faturamento (faixa): ' + d['f-faturamento'],
      'Nº de usuários previstos: ' + d['f-num-usuarios'],
      'Fase da coleção: ' + d['f-sazonalidade'],
      'Sistemas complementares: ' + d['f-stack'],
      'Score: ' + d.total + ' / ' + maxScore,
      'Classificação: ' + d.classificacao_label,
      'Status da ficha: ' + d['f-status'],
      'Próximo contato: ' + d['f-proxima-contato'],
      'Motivo (se perdida/descartada): ' + d['f-motivo-perda'],
      'Tentativas de contato: ' + d['f-tentativas'],
      'Observações: ' + d['f-obs'],
      'Risco de sucessão/família: ' + d['f-obs-sucessao']
    ];
    var text = lines.join('\n');
    navigator.clipboard.writeText(text).then(function(){
      var btn = $('copyBtn');
      var original = btn.textContent;
      btn.textContent = 'Copiado!';
      setTimeout(function(){ btn.textContent = original; }, 1500);
    }).catch(function(){});
  });

  $('scoreMax').textContent = ' / ' + maxScore;
  $('cutNote').textContent = 'A: ' + CUT_A + '+ · B: ' + CUT_B + ' a ' + (CUT_A - 1) + ' · C: abaixo de ' + CUT_B + ' · máximo ' + maxScore + '.';
  $('critInvestHint').textContent = 'Compatibilidade com ' + PRECO.implantacao + ' + ' + PRECO.mensal + '/mês';
  $('refPreco').textContent = PRECO.implantacao + ' + mensalidade de ' + PRECO.mensal + ' (' + PRECO.acessos + ' acessos)';
  computeAndRender();
  updatePorteEPersona();
  checkSession();
