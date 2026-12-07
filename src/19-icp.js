  // ---------- PERFIL IDEAL (ICP) ----------
  // Critérios de referência (rascunho para validação): segmento do núcleo, faturamento e porte de usuários.
  var CRIT_CFG; // critérios da empresa (config_comercial, chave 'criterios'): { icp:{fatMin,usuarios}, qld_off:[ids] }
  function faixasFat(){ return ['Até R$5 milhões', 'R$5-20 milhões', 'R$20-50 milhões', 'R$50-80 milhões', 'R$80-150 milhões', 'R$150-250 milhões', 'Acima de R$250 milhões']; }
  function fatIdx(f){ if (f === 'Acima de R$50 milhões') return 3; return faixasFat().indexOf(f); } // faixa antiga conta como "a partir de R$50 mi"
  function ehSystextil(){ return !!(EMP && /syst[êe]xtil/i.test(EMP.nome || '')); }
  var GATILHO_NENHUM = 'Nenhum por enquanto';
  // Padrão Systêxtil: R$80 mi+, SC/PR/RS e gatilho de compra; demais empresas: R$20 mi+, sem UF/gatilho. Tudo editável em Equipe.
  function icpCfg(){
    var c = (CRIT_CFG && CRIT_CFG.icp) || {}, sys = ehSystextil();
    return { fatMin: c.fatMin != null ? Number(c.fatMin) : (sys ? 4 : 2), usuarios: c.usuarios != null ? Number(c.usuarios) : 10,
      ufs: Array.isArray(c.ufs) ? c.ufs : (sys ? ['SC', 'PR', 'RS'] : []), gatilho: c.gatilho != null ? !!c.gatilho : sys };
  }
  function icpTotal(){ var cfg = icpCfg(); return 3 + (cfg.ufs.length ? 1 : 0) + (cfg.gatilho ? 1 : 0); }
  async function carregaCriterios(){
    try { var r = await sb.from('config_comercial').select('value').eq('key', 'criterios').maybeSingle(); CRIT_CFG = (r.data && r.data.value) || {}; } catch (e) { CRIT_CFG = {}; }
    computeAndRender();
  }
  // d: { seg, fat, us, uf, gat, compl }. Faturamento fora da faixa conta se a complexidade operacional é alta (até 2 faixas abaixo).
  function icpItens(d){
    var cfg = icpCfg(), idx = fatIdx(d.fat), us = parseInt(d.us, 10);
    var fatOk = d.fat !== '' && idx >= 0 && (idx >= cfg.fatMin || (cfg.fatMin >= 3 && idx >= cfg.fatMin - 2 && Number(d.compl) === 2));
    var itens = [
      { k:'seg', nome: 'Segmento do núcleo', ok: !!d.seg && d.seg !== 'Outro', vazio: !d.seg },
      { k:'fat', nome: cfg.fatMin === 0 ? 'Faturamento informado' : 'Faturamento a partir de ' + faixasFat()[cfg.fatMin] + (cfg.fatMin >= 3 ? ' (ou complexidade alta)' : ''), ok: fatOk, vazio: !d.fat },
      { k:'us', nome: cfg.usuarios + '+ usuários previstos', ok: us >= cfg.usuarios, vazio: isNaN(us) }
    ];
    if (cfg.ufs.length) itens.push({ k:'uf', nome: 'UF: ' + cfg.ufs.join(', '), ok: cfg.ufs.indexOf(d.uf) >= 0, vazio: !d.uf });
    if (cfg.gatilho) itens.push({ k:'gat', nome: 'Gatilho de compra', ok: !!d.gat && d.gat !== GATILHO_NENHUM, vazio: !d.gat });
    return itens;
  }
  function icpAvalia(){
    var itens = icpItens({ seg: $('f-segmento').value, fat: $('f-faturamento').value, us: $('f-num-usuarios').value, uf: $('f-uf').value, gat: $('f-gatilho').value, compl: critValue('complexidade') });
    return { itens: itens, ok: itens.filter(function(i){ return i.ok; }).length, vazios: itens.filter(function(i){ return i.vazio; }).length };
  }
  function icpPontos(r){
    return icpItens({ seg: r.segmento, fat: r.faturamento_faixa || '', us: r.num_usuarios, uf: r.uf, gat: r.gatilho, compl: r.crit_complexidade }).filter(function(i){ return i.ok; }).length;
  }
  function renderIcp(r){
    var box = $('icpBox'); if (!box) return;
    var a = icpAvalia(), n = a.itens.length;
    if (a.vazios === n) { box.classList.add('hidden'); return; }
    var ideal = a.ok === n, msg = '';
    if (ideal && r.cls === 'A') msg = 'Perfil ideal e qualificado: prioridade máxima.';
    else if (ideal && r.cls !== 'I') msg = 'Perfil ideal com pontuação baixa: revise a qualificação, pode valer mais esforço.';
    else if (a.ok === n - 1 && a.itens.some(function(i){ return i.k === 'gat' && !i.ok && !i.vazio; })) msg = 'Perfil ideal, mas sem motivo para conversar agora: mantenha em nutrição e monitore expansão, troca de ERP ou sucessão.';
    else if (r.cls === 'A' && a.vazios === 0) msg = 'Qualificado, mas fora do perfil ideal: confirme o potencial antes de investir tempo.';
    box.className = 'icp-box ' + (ideal ? 'ok' : 'no');
    box.innerHTML = '<strong>Perfil ideal: ' + a.ok + '/' + n + '</strong> ' + a.itens.map(function(i){
      return '<span class="icp-it ' + (i.ok ? 'y' : (i.vazio ? 'v' : 'n')) + '">' + (i.ok ? '✓ ' : (i.vazio ? '… ' : '✗ ')) + escapeHtml(i.nome) + '</span>';
    }).join('') + (msg ? '<div class="icp-msg">' + escapeHtml(msg) + '</div>' : '');
  }
  ['f-segmento', 'f-faturamento', 'f-num-usuarios', 'f-uf', 'f-gatilho'].forEach(function(id){
    var e = $(id); if (e) { e.addEventListener('change', computeAndRender); e.addEventListener('input', computeAndRender); }
  });
