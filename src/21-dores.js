  // ---------- DOR → IMPACTO → PRIORIDADE ----------
  var DORES; // lista de { dor, impacto, prioridade }
  function setDores(arr){ DORES = Array.isArray(arr) ? arr.map(function(x){ return { dor: x.dor || '', impacto: x.impacto || '', prioridade: x.prioridade || '' }; }) : []; renderDores(); }
  function getDores(){ return (DORES || []).filter(function(x){ return (x.dor || '').trim() || (x.impacto || '').trim(); }).map(function(x){ return { dor: x.dor.trim(), impacto: x.impacto.trim(), prioridade: x.prioridade || 'Média' }; }); }
  function renderDores(){
    var box = $('doresLista'); if (!box) return;
    if (!DORES) DORES = [];
    box.innerHTML = '';
    DORES.forEach(function(x, i){
      var row = document.createElement('div'); row.className = 'dor-row';
      row.innerHTML = '<input type="text" class="dor-dor" maxlength="200" placeholder="Dor: o que dói hoje? Ex: fechamento do mês demora 5 dias" aria-label="Dor">' +
        '<input type="text" class="dor-imp" maxlength="200" placeholder="Impacto: Ex: atraso na entrega, retrabalho, R$ 20 mil/mês" aria-label="Impacto">' +
        '<select class="dor-pri" aria-label="Prioridade"><option>Alta</option><option>Média</option><option>Baixa</option></select>' +
        '<button type="button" class="dor-del" aria-label="Remover dor">&times;</button>';
      var a = row.querySelector('.dor-dor'), b = row.querySelector('.dor-imp'), c = row.querySelector('.dor-pri');
      a.value = x.dor; b.value = x.impacto; c.value = x.prioridade || 'Média';
      a.addEventListener('input', function(){ x.dor = a.value; }); b.addEventListener('input', function(){ x.impacto = b.value; });
      c.addEventListener('change', function(){ x.prioridade = c.value; });
      row.querySelector('.dor-del').addEventListener('click', function(){ DORES.splice(i, 1); renderDores(); });
      box.appendChild(row);
    });
  }
  $('doreAddBtn').addEventListener('click', function(){ if (!DORES) DORES = []; DORES.push({ dor: '', impacto: '', prioridade: 'Alta' }); renderDores(); var l = $('doresLista').querySelectorAll('.dor-dor'); if (l.length) l[l.length - 1].focus(); });
