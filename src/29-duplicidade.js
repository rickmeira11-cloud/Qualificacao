  // ---------- AVISO DE DUPLICIDADE (ao digitar, sem bloquear) ----------
  // Procura leads existentes com mesmo CNPJ, e-mail do contato ou nome parecido e mostra um aviso com atalho para abrir.
  var dupTimer = null, dupSeq = 0;
  function dupAgenda(){ clearTimeout(dupTimer); dupTimer = setTimeout(dupBusca, 600); }
  async function dupBusca(){
    var box = $('dupAviso'), seq = ++dupSeq;
    var emp = $('f-empresa').value.trim(), dig = $('f-cnpj').value.replace(/\D/g, ''), mail = $('f-contato-email').value.trim();
    var f = [];
    if (dig.length === 14) f.push('cnpj.eq.' + dig);
    if (mail && /^[^\s@,()]+@[^\s@,()]+$/.test(mail)) f.push('contato_email.ilike.' + mail.replace(/[\\%_]/g, '\\$&'));
    if (emp.length >= 4) f.push('empresa.ilike.' + likePattern(emp).replace(/[,()]/g, ' '));
    if (!f.length) { box.classList.add('hidden'); return; }
    var q = sb.from('leads').select('*').is('deleted_at', null).or(f.join(',')).limit(5);
    if (currentEditId) q = q.neq('id', currentEditId);
    var r; try { r = await q; } catch (e) { return; }
    if (seq !== dupSeq || r.error) return;
    var rows = r.data || [];
    if (!rows.length) { box.classList.add('hidden'); return; }
    box.innerHTML = '<b>Possível duplicidade:</b> já existe' + (rows.length > 1 ? 'm ' + rows.length + ' leads parecidos' : ' um lead parecido') + '. Confira antes de salvar.';
    rows.forEach(function(row){
      var motivo = [];
      if (dig.length === 14 && row.cnpj === dig) motivo.push('mesmo CNPJ');
      if (mail && String(row.contato_email || '').toLowerCase() === mail.toLowerCase()) motivo.push('mesmo e-mail');
      if (!motivo.length) motivo.push('nome parecido');
      var it = document.createElement('div'); it.className = 'dup-item';
      it.innerHTML = '<span><b>' + escapeHtml(row.empresa || 'Sem nome') + '</b> · ' + escapeHtml([motivo.join(', '), vn(row.vendedor), row.etapa || row.status].filter(Boolean).join(' · ')) + '</span>';
      var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'copy-btn'; bt.textContent = 'Abrir este lead';
      bt.addEventListener('click', function(){ if (window.confirm('Abrir "' + (row.empresa || 'lead') + '"? Alterações não salvas deste cadastro serão descartadas.')) { isDirty = false; openLead(row); } });
      it.appendChild(bt); box.appendChild(it);
    });
    box.classList.remove('hidden');
  }
  ['f-empresa', 'f-cnpj', 'f-contato-email'].forEach(function(id){ $(id).addEventListener('input', dupAgenda); });
  var dupUltId = null;
  function dupReset(){
    if (currentEditId === dupUltId) return;
    dupUltId = currentEditId; dupSeq++; $('dupAviso').classList.add('hidden');
  }
