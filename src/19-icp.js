  // ---------- PERFIL IDEAL (ICP) ----------
  // Critérios de referência (rascunho para validação): segmento do núcleo, faturamento e porte de usuários.
  function icpAvalia(){
    var ICP = { fat: ['R$20-50 milhões', 'Acima de R$50 milhões'], usuarios: 10 };
    var seg = $('f-segmento').value, fat = $('f-faturamento').value, us = parseInt($('f-num-usuarios').value, 10);
    var itens = [
      { nome: 'Segmento do núcleo', ok: !!seg && seg !== 'Outro', vazio: !seg },
      { nome: 'Faturamento a partir de R$20 mi', ok: ICP.fat.indexOf(fat) >= 0, vazio: !fat },
      { nome: ICP.usuarios + '+ usuários previstos', ok: us >= ICP.usuarios, vazio: isNaN(us) }
    ];
    return { itens: itens, ok: itens.filter(function(i){ return i.ok; }).length, vazios: itens.filter(function(i){ return i.vazio; }).length };
  }
  function icpPontos(r){
    var ok = 0; if (r.segmento && r.segmento !== 'Outro') ok++;
    if (['R$20-50 milhões', 'Acima de R$50 milhões'].indexOf(r.faturamento_faixa) >= 0) ok++;
    if (Number(r.num_usuarios) >= 10) ok++;
    return ok;
  }
  function renderIcp(r){
    var box = $('icpBox'); if (!box) return;
    var a = icpAvalia(), n = a.itens.length;
    if (a.vazios === n) { box.classList.add('hidden'); return; }
    var ideal = a.ok === n, msg = '';
    if (ideal && r.cls === 'A') msg = 'Perfil ideal e qualificado: prioridade máxima.';
    else if (ideal && r.cls !== 'I') msg = 'Perfil ideal com pontuação baixa: revise a qualificação, pode valer mais esforço.';
    else if (r.cls === 'A' && a.vazios === 0) msg = 'Qualificado, mas fora do perfil ideal: confirme o potencial antes de investir tempo.';
    box.className = 'icp-box ' + (ideal ? 'ok' : 'no');
    box.innerHTML = '<strong>Perfil ideal: ' + a.ok + '/' + n + '</strong> ' + a.itens.map(function(i){
      return '<span class="icp-it ' + (i.ok ? 'y' : (i.vazio ? 'v' : 'n')) + '">' + (i.ok ? '✓ ' : (i.vazio ? '… ' : '✗ ')) + escapeHtml(i.nome) + '</span>';
    }).join('') + (msg ? '<div class="icp-msg">' + escapeHtml(msg) + '</div>' : '');
  }
  ['f-segmento', 'f-faturamento', 'f-num-usuarios'].forEach(function(id){
    var e = $(id); if (e) { e.addEventListener('change', computeAndRender); e.addEventListener('input', computeAndRender); }
  });
