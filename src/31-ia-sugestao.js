  // ---------- IA: SUGERIR PRÓXIMA AÇÃO ----------
  // Chama a Edge Function "ia-sugestao". Sempre pede confirmação antes de enviar e antes de aplicar;
  // "Usar no lead" só preenche Próximo passo e Próximo contato no formulário (o usuário ainda salva).
  var iaSug = null;
  function iaDiasUteis(n){
    var d = new Date(); d.setHours(0,0,0,0);
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d);
  }
  function iaFecha(){ hideModal($('iaModal')); }
  function iaMostra(html, aplicavel){
    $('iaCorpo').innerHTML = html;
    $('iaAplicar').classList.toggle('hidden', !aplicavel);
    $('iaCopiar').classList.toggle('hidden', !(aplicavel && iaSug && iaSug.mensagem));
    showModal($('iaModal'));
  }
  $('qkIa').addEventListener('click', async function(){
    if (!currentEditId) return;
    if (isDirty && !window.confirm('Há alterações não salvas. A IA usa a versão salva do lead. Continuar?')) return;
    if (!window.confirm('Enviar os dados comerciais deste lead para a IA?\n\nNão vão CNPJ, e-mail, telefone nem nome do contato.')) return;
    $('iaTitle').textContent = '✨ Próxima ação sugerida';
    var b = $('qkIa'); b.disabled = true; var t0 = b.textContent; b.textContent = '✨ Pensando…';
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: currentEditId } });
      var msg = null;
      if (res.error || !res.data || !res.data.sugestao) {
        msg = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); msg = (cj && (cj.error || cj.message)) || msg; } catch (_) {} }
      }
      if (msg) { iaSug = null; iaMostra('<p>Não foi possível gerar a sugestão agora.</p><p class="side-note">' + escapeHtml(msg) + '</p>', false); return; }
      iaSug = res.data.sugestao;
      var dt = iaDiasUteis(iaSug.prazo_dias).split('-').reverse().join('/');
      iaMostra('<p><b>Próximo passo:</b> ' + escapeHtml(iaSug.acao) + '</p>' +
        '<p><b>Por quê:</b> ' + escapeHtml(iaSug.motivo) + '</p>' +
        '<p><b>Próximo contato:</b> em ' + iaSug.prazo_dias + ' dia(s) útil(eis) — ' + dt + '</p>' +
        (iaSug.mensagem ? '<p><b>Mensagem sugerida:</b></p><blockquote class="ia-msg">' + escapeHtml(iaSug.mensagem) + '</blockquote>' : ''), true);
    } catch (e) {
      console.error(e); iaSug = null; iaMostra('<p>Não foi possível gerar a sugestão agora.</p>', false);
    } finally { b.disabled = false; b.textContent = t0; }
  });
  $('iaAplicar').addEventListener('click', function(){
    if (!iaSug) return;
    var dt = iaDiasUteis(iaSug.prazo_dias);
    if (!window.confirm('Preencher "Próximo passo" e "Próximo contato" (' + dt.split('-').reverse().join('/') + ') neste lead? Você ainda precisa salvar.')) return;
    $('f-proximo-passo').value = iaSug.acao; $('f-proxima-contato').value = dt;
    isDirty = true; atualizaRascunho(); iaFecha();
    setSaveStatus('Sugestão da IA aplicada. Revise e clique em Salvar.');
  });
  $('iaCopiar').addEventListener('click', async function(){
    try { await navigator.clipboard.writeText(iaSug.mensagem); $('iaCopiar').textContent = 'Copiado!'; setTimeout(function(){ $('iaCopiar').textContent = 'Copiar mensagem'; }, 1500); } catch (e) {}
  });
  $('iaFechar').addEventListener('click', iaFecha);
  $('iaCancelar').addEventListener('click', iaFecha);

  // ---------- IA: MENSAGEM DE WHATSAPP ----------
  // Gera o rascunho no campo da mensagem; o usuário revisa/edita e só então envia (a IA nunca envia nada).
  $('msgIa').addEventListener('click', async function(){
    if (!msgRow || !msgRow.id) return;
    if (!window.confirm('Gerar a mensagem com IA? Serão enviados os dados comerciais deste lead (sem CNPJ, e-mail, telefone nem nome do contato).')) return;
    if ($('msgTexto').value.trim() && !window.confirm('O texto atual da mensagem será substituído. Continuar?')) return;
    var b = $('msgIa'), t0 = b.textContent; b.disabled = true; b.textContent = '✨ Gerando…';
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: msgRow.id, modo: 'mensagem', etapa: $('msgEtapa').value, vendedor: nomeApp(), marca: typeof marcaDaEmpresa === 'function' ? marcaDaEmpresa() : '' } });
      var erro = null;
      if (res.error || !res.data || !res.data.mensagem) {
        erro = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); erro = (cj && (cj.error || cj.message)) || erro; } catch (_) {} }
      }
      if (erro) { $('msgAviso').textContent = 'Não foi possível gerar com IA: ' + erro; return; }
      var txt = String(res.data.mensagem), nome = String(msgRow.contato || '').trim().split(/\s+/)[0];
      if (nome) txt = txt.replace(/^\s*Ol[áa]!?/i, 'Olá, ' + nome + '!');
      $('msgTexto').value = txt; atualizaMsgLinks();
      $('msgAviso').textContent = 'Mensagem gerada por IA. Revise antes de enviar.';
    } catch (e) { console.error(e); $('msgAviso').textContent = 'Não foi possível gerar com IA agora.'; }
    finally { b.disabled = false; b.textContent = t0; }
  });

  // ---------- IA: RESUMO DO LEAD ----------
  // Só leitura: mostra 3-4 tópicos e um ponto de atenção; não altera nada no lead.
  $('qkResumo').addEventListener('click', async function(){
    if (!currentEditId) return;
    if (isDirty && !window.confirm('Há alterações não salvas. A IA usa a versão salva do lead. Continuar?')) return;
    if (!window.confirm('Enviar os dados comerciais deste lead para a IA gerar o resumo?\n\nNão vão CNPJ, e-mail, telefone nem nome do contato.')) return;
    var b = $('qkResumo'); b.disabled = true; var t0 = b.textContent; b.textContent = '✨ Resumindo…';
    iaSug = null;
    try {
      var res = await sb.functions.invoke('ia-sugestao', { body: { leadId: currentEditId, modo: 'resumo' } });
      var erro = null;
      if (res.error || !res.data || !res.data.resumo) {
        erro = (res.data && res.data.error) || (res.error && res.error.message) || 'Erro desconhecido.';
        if (res.error && res.error.context && res.error.context.json) { try { var cj = await res.error.context.json(); erro = (cj && (cj.error || cj.message)) || erro; } catch (_) {} }
      }
      $('iaTitle').textContent = '✨ Resumo do lead';
      if (erro) { iaMostra('<p>Não foi possível gerar o resumo agora.</p><p class="side-note">' + escapeHtml(erro) + '</p>', false); return; }
      iaMostra('<ul class="ia-lista">' + res.data.resumo.map(function(x){ return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul>' +
        (res.data.atencao ? '<p class="ia-atencao"><b>Atenção:</b> ' + escapeHtml(res.data.atencao) + '</p>' : ''), false);
    } catch (e) { console.error(e); $('iaTitle').textContent = '✨ Resumo do lead'; iaMostra('<p>Não foi possível gerar o resumo agora.</p>', false); }
    finally { b.disabled = false; b.textContent = t0; }
  });
