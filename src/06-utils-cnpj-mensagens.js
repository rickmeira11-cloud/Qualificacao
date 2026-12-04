  // ---- Utilidades puras (testadas em tests/utils.test.mjs)
  function validaCnpj(v){
    var d = String(v || '').replace(/\D/g, '');
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    var calc = function(n){
      var soma = 0, pos = n - 7;
      for (var i = n; i >= 1; i--) { soma += parseInt(d.charAt(n - i), 10) * pos--; if (pos < 2) pos = 9; }
      var r = soma % 11; return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === parseInt(d.charAt(12), 10) && calc(13) === parseInt(d.charAt(13), 10);
  }
  function formataCnpj(v){
    var d = String(v || '').replace(/\D/g, '').slice(0, 14);
    return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d;
  }
  function normalizaTelefone(v){
    var d = String(v || '').replace(/\D/g, '');
    if (d.length === 10 || d.length === 11) d = '55' + d;
    return (d.length === 12 || d.length === 13) && d.indexOf('55') === 0 ? d : '';
  }
  var MODELOS_MSG = {
    'Primeiro contato': '{saudacao} Aqui é {vendedor}, da {marca}. Conversamos sobre o sistema de gestão para a {empresa}. Posso te ligar hoje para entender melhor a operação? Qual o melhor horário?',
    'Diagnóstico': '{saudacao} Aqui é {vendedor}, da {marca}. Gostaria de agendar uma conversa de cerca de 30 minutos para entender o cenário atual da {empresa}, as principais dificuldades e prioridades da operação. Qual o melhor dia e horário para você?',
    'Demonstração': '{saudacao} Tudo bem? Aqui é {vendedor}, da {marca}. Gostaria de agendar a demonstração do sistema para a {empresa}. Tenho horários nesta semana — qual funciona melhor para você e para quem participa da decisão?',
    'Negociação': '{saudacao} Passando para saber o que achou da demonstração e se ficou alguma dúvida para a {empresa}. Posso ajustar a proposta conforme o que for prioridade para vocês?',
    'Proposta enviada': '{saudacao} Enviei a proposta para a {empresa}. Conseguiu avaliar? Posso te ligar em 10 minutos para tirar dúvidas e alinhar os próximos passos?',
    'Aguardando assinatura': '{saudacao} Tudo certo para a assinatura do contrato da {empresa}? Se precisar de qualquer ajuste ou apoio com o fluxo de assinatura, me avise que resolvo hoje.',
    '': '{saudacao} Aqui é {vendedor}, da {marca}. Retomando nossa conversa sobre o sistema para a {empresa}. Podemos falar esta semana?'
  };
  function montaMensagem(etapa, row, vendedor){
    var nome = String((row && row.contato) || '').trim().split(/\s+/)[0];
    var modelo = MODELOS_MSG[etapa] != null ? MODELOS_MSG[etapa] : MODELOS_MSG[''];
    return modelo.replace('{saudacao}', nome ? 'Olá, ' + nome + '!' : 'Olá!')
      .replace('{marca}', typeof marcaDaEmpresa === 'function' ? marcaDaEmpresa() : 'Systêxtil').replace('{vendedor}', vendedor || 'seu consultor').replace('{empresa}', (row && row.empresa) || 'sua empresa');
  }

  var msgRow = null;
  function atualizaMsgLinks(){
    var txt = $('msgTexto').value, tel = normalizaTelefone(msgRow.contato_telefone), mail = (msgRow.contato_email || '').trim();
    var w = $('msgWhats'), e = $('msgEmail'), l = $('msgLigar');
    w.classList.toggle('hidden', !tel); l.classList.toggle('hidden', !tel); e.classList.toggle('hidden', !mail);
    if (tel) { w.href = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(txt); l.href = 'tel:+' + tel; }
    if (mail) e.href = 'mailto:' + encodeURIComponent(mail).replace(/%40/g, '@') + '?subject=' + encodeURIComponent('Systêxtil — ' + (msgRow.empresa || '')) + '&body=' + encodeURIComponent(txt);
    $('msgAviso').textContent = (!tel && !mail) ? 'Esta ficha não tem telefone válido nem e-mail; use Copiar.' : (!tel && msgRow.contato_telefone ? 'Telefone fora do padrão (DDD + número); WhatsApp e Ligar indisponíveis.' : '');
  }
  function openMensagem(row){
    msgRow = row;
    var sel = $('msgEtapa'); sel.innerHTML = '';
    Object.keys(MODELOS_MSG).forEach(function(k){ var o = document.createElement('option'); o.value = k; o.textContent = k || 'Geral (sem etapa)'; sel.appendChild(o); });
    sel.value = MODELOS_MSG[row.etapa || ''] != null ? (row.etapa || '') : '';
    $('msgContato').textContent = (row.empresa || 'Sem nome') + (row.contato ? ' · ' + row.contato : '');
    $('msgTexto').value = montaMensagem(sel.value, row, nomeApp());
    atualizaMsgLinks();
    showModal($('msgModal'));
  }
  $('msgEtapa').addEventListener('change', function(){ $('msgTexto').value = montaMensagem(this.value, msgRow, nomeApp()); atualizaMsgLinks(); });
  // Preenchimento automático por CNPJ (BrasilAPI) e CEP (ViaCEP): dados públicos; só preenche campos vazios.
  function setSeVazio(id, v){ var el = $(id); if (el && v && !String(el.value).trim()) { el.value = v; } }
  function titulo(s){ return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function(m){ return m.toUpperCase(); }); }
  function formataCep(v){ var d = String(v || '').replace(/\D/g, '').slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
  async function buscaCnpj(){
    var dig = $('f-cnpj').value.replace(/\D/g, ''), st = $('cnpjStatus');
    if (!validaCnpj(dig)) { st.textContent = 'Informe um CNPJ válido para buscar os dados.'; return; }
    st.textContent = 'Buscando dados do CNPJ...';
    try {
      var r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + dig);
      if (!r.ok) { st.textContent = r.status === 404 ? 'CNPJ não encontrado na base pública.' : 'Não foi possível consultar o CNPJ agora.'; return; }
      var d = await r.json();
      setSeVazio('f-empresa', titulo(d.nome_fantasia || d.razao_social));
      setSeVazio('f-cidade', titulo(d.municipio));
      if (d.uf && !$('f-uf').value) $('f-uf').value = d.uf;
      setSeVazio('f-cep', formataCep(d.cep));
      setSeVazio('f-endereco', [titulo([d.descricao_tipo_de_logradouro, d.logradouro].filter(Boolean).join(' ')), d.numero, titulo(d.bairro)].filter(Boolean).join(', '));
      setSeVazio('f-contato-telefone', (d.ddd_telefone_1 || '').trim());
      setSeVazio('f-contato-email', (d.email || '').toLowerCase());
      setSeVazio('f-segmento', normSegmento(d.cnae_fiscal_descricao || ''));
      st.textContent = 'Dados preenchidos pelo CNPJ' + (d.descricao_situacao_cadastral && d.descricao_situacao_cadastral !== 'ATIVA' ? ' — atenção: situação ' + d.descricao_situacao_cadastral : '') + '. Campos já preenchidos foram mantidos.';
      isDirty = true;
    } catch(e) { console.error(e); st.textContent = 'Não foi possível consultar o CNPJ agora.'; }
  }
  async function buscaCep(){
    var dig = $('f-cep').value.replace(/\D/g, ''), st = $('cnpjStatus');
    if (dig.length !== 8) return;
    st.textContent = 'Buscando endereço pelo CEP...';
    try {
      var r = await fetch('https://viacep.com.br/ws/' + dig + '/json/');
      var d = await r.json();
      if (!r.ok || d.erro) { st.textContent = 'CEP não encontrado.'; return; }
      var end = [d.logradouro, d.bairro].filter(Boolean).join(', ');
      if (end) $('f-endereco').value = end;
      if (d.localidade) $('f-cidade').value = d.localidade;
      if (d.uf) $('f-uf').value = d.uf;
      st.textContent = 'Endereço preenchido pelo CEP. Complete o número no campo Endereço.'; isDirty = true;
    } catch(e) { console.error(e); st.textContent = 'Não foi possível consultar o CEP agora.'; }
  }
  $('cnpjBuscaBtn').addEventListener('click', buscaCnpj);
  $('f-cnpj').addEventListener('blur', function(){ if (validaCnpj(this.value.replace(/\D/g, '')) && !$('f-empresa').value.trim()) buscaCnpj(); });
  $('f-cep').addEventListener('input', function(){ this.value = formataCep(this.value); if (this.value.replace(/\D/g, '').length === 8) buscaCep(); });

  $('f-cnpj').addEventListener('blur', function(){ this.value = formataCnpj(this.value); });
  function mascaraCnpj(v){
    var d = String(v || '').replace(/\D/g, '').slice(0, 14), o = '';
    for (var i = 0; i < d.length; i++) { if (i === 2 || i === 5) o += '.'; else if (i === 8) o += '/'; else if (i === 12) o += '-'; o += d[i]; }
    return o;
  }
  $('f-cnpj').addEventListener('input', function(){ var m = mascaraCnpj(this.value); if (m !== this.value) this.value = m; });
  $('msgTexto').addEventListener('input', atualizaMsgLinks);
  $('msgFechar').addEventListener('click', function(){ hideModal($('msgModal')); });
  $('msgModal').addEventListener('click', function(e){ if (e.target === this) hideModal(this); });
  $('msgCopiar').addEventListener('click', async function(){
    try { await navigator.clipboard.writeText($('msgTexto').value); $('msgAviso').textContent = 'Mensagem copiada.'; }
    catch (e) { $('msgTexto').select(); $('msgAviso').textContent = 'Selecione e copie manualmente (Ctrl+C).'; }
  });
  $('msgBtn').addEventListener('click', function(){ if (currentRow) openMensagem(currentRow); });

