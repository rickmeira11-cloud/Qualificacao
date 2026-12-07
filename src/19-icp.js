  // ---------- PERFIL IDEAL (ICP) ----------
  // Critérios de referência (rascunho para validação): segmento do núcleo, faturamento e porte de usuários.
  var CRIT_CFG; // critérios da empresa (config_comercial, chave 'criterios'): { icp:{fatMin,usuarios}, qld_off:[ids] }
  function faixasFat(){ return ['Até R$5 milhões', 'R$5-20 milhões', 'R$20-50 milhões', 'Acima de R$50 milhões']; }
  function icpCfg(){ var c = (CRIT_CFG && CRIT_CFG.icp) || {}; return { fatMin: c.fatMin != null ? Number(c.fatMin) : 2, usuarios: c.usuarios != null ? Number(c.usuarios) : 10 }; }
  async function carregaCriterios(){
    try { var r = await sb.from('config_comercial').select('value').eq('key', 'criterios').maybeSingle(); CRIT_CFG = (r.data && r.data.value) || {}; } catch (e) { CRIT_CFG = {}; }
    computeAndRender();
  }
  function icpAvalia(){
    var cfg = icpCfg();
    var seg = $('f-segmento').value, fat = $('f-faturamento').value, us = parseInt($('f-num-usuarios').value, 10);
    var itens = [
      { nome: 'Segmento do núcleo', ok: !!seg && seg !== 'Outro', vazio: !seg },
      { nome: cfg.fatMin === 0 ? 'Faturamento informado' : 'Faturamento a partir de ' + faixasFat()[cfg.fatMin], ok: faixasFat().indexOf(fat) >= cfg.fatMin && fat !== '', vazio: !fat },
      { nome: cfg.usuarios + '+ usuários previstos', ok: us >= cfg.usuarios, vazio: isNaN(us) }
    ];
    return { itens: itens, ok: itens.filter(function(i){ return i.ok; }).length, vazios: itens.filter(function(i){ return i.vazio; }).length };
  }
  function icpPontos(r){
    var ok = 0; if (r.segmento && r.segmento !== 'Outro') ok++;
    var cfg = icpCfg();
    if (r.faturamento_faixa && faixasFat().indexOf(r.faturamento_faixa) >= cfg.fatMin) ok++;
    if (Number(r.num_usuarios) >= cfg.usuarios) ok++;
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
