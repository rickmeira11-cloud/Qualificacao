  // ---------- IA POR EMPRESA (Equipe > Integrações) ----------
  // O gestor escolhe provedor/modelo (e, se quiser, a chave própria). A chave nunca volta ao navegador.
  var IA_DICA = {
    padrao: 'Usa a IA da plataforma, sem custo de configuração para a empresa.',
    groq: 'Groq tem plano gratuito com limite de uso. Modelo sugerido: llama-3.1-8b-instant.',
    gemini: 'Google Gemini. Modelo sugerido: gemini-2.0-flash. O plano gratuito depende do projeto/região.',
    anthropic: 'Anthropic (Claude), pago. Modelo sugerido: claude-haiku-5-5.',
    openai: 'OpenAI, pago. Modelo sugerido: gpt-4.1.'
  };
  function iaCfgDica(){ $('eqIaDica').textContent = IA_DICA[$('eqIaProv').value] || ''; }
  async function loadIaConfig(){
    var card = $('eqIaCard');
    if (!isGestor || !EMP) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    var r = await sb.rpc('obter_ia_config', { p_empresa: EMP.id });
    if (r.error) { $('eqIaMsg').textContent = 'Configuração de IA indisponível (rode migration_empresa_ia.sql).'; console.error(r.error); return; }
    var c = (r.data && r.data[0]) || { provedor: 'padrao', modelo: null, tem_chave: false };
    $('eqIaProv').value = c.provedor || 'padrao'; $('eqIaModelo').value = c.modelo || ''; $('eqIaChave').value = ''; $('eqIaLimpar').checked = false;
    $('eqIaMsg').textContent = c.tem_chave ? 'Há uma chave própria salva para esta empresa.' : '';
    iaCfgDica();
  }
  $('eqIaProv').addEventListener('change', iaCfgDica);
  $('eqIaSalvar').addEventListener('click', async function(){
    if (!isGestor || !EMP) return;
    var prov = $('eqIaProv').value, modelo = $('eqIaModelo').value.trim(), chave = $('eqIaChave').value.trim(), limpa = $('eqIaLimpar').checked;
    var resumo = prov === 'padrao' ? 'a IA padrão da plataforma' : $('eqIaProv').selectedOptions[0].textContent + (modelo ? ' · ' + modelo : '') + (chave ? ' com a chave informada' : '');
    if (!window.confirm('Salvar a IA da empresa: ' + resumo + '?')) return;
    var b = $('eqIaSalvar'); b.disabled = true;
    var r = await sb.rpc('salvar_ia_config', { p_empresa: EMP.id, p_provedor: prov, p_modelo: modelo, p_api_key: chave || null, p_limpar_chave: limpa });
    b.disabled = false;
    if (r.error) { console.error(r.error); $('eqIaMsg').textContent = 'Não foi possível salvar agora.'; return; }
    logAtividade('api', 'alterou a IA da empresa para ' + resumo.replace(/ com a chave informada$/, chave ? ' (chave própria atualizada)' : ''));
    $('eqIaChave').value = ''; $('eqIaLimpar').checked = false;
    $('eqIaMsg').textContent = 'IA da empresa salva.';
    loadIaConfig();
  });
