  // ---------- Atalhos de cadência para o "Próximo contato" ----------
  function addUteis(n){
    var d = new Date(); d.setHours(0,0,0,0);
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d);
  }
  function addCorridos(n){ var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + n); return isoDay(d); }
  function atalhosCadencia(inputId, etapaFn){
    var inp = $(inputId); if (!inp) return;
    var box = document.createElement('div'); box.className = 'seg-btns cad-btns';
    var defs = [
      ['Cadência da etapa', function(){ return cadenciaData(etapaFn()); }],
      ['Amanhã', function(){ return addUteis(1); }],
      ['+3 dias úteis', function(){ return addUteis(3); }],
      ['+1 semana', function(){ return addUteis(5); }],
      ['+15 dias', function(){ return addCorridos(15); }]
    ];
    defs.forEach(function(d){
      var b = document.createElement('button'); b.type = 'button'; b.className = 'copy-btn'; b.textContent = d[0];
      b.addEventListener('click', function(){ inp.value = d[1](); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); });
      box.appendChild(b);
    });
    inp.parentNode.appendChild(box);
  }
  atalhosCadencia('f-proxima-contato', function(){ return $('f-etapa').value; });
  atalhosCadencia('contatoProx', function(){ return contatoRow && contatoRow.etapa; });
