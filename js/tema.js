/* Prévia de tema (isolada): ?tema=crm ativa, ?tema=padrao volta ao visual atual. Sem a flag, nada é carregado. */
(function(){
  var t = null;
  try {
    var m = /[?&]tema=([a-z]+)/.exec(location.search);
    if (m) { if (m[1] === 'crm') localStorage.setItem('tema', 'crm'); else localStorage.removeItem('tema'); }
    t = localStorage.getItem('tema');
  } catch (e) { t = /[?&]tema=crm/.test(location.search) ? 'crm' : null; }
  if (t !== 'crm') return;
  var d = document.documentElement; d.classList.add('tema-crm');
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/tema-crm.css'; document.head.appendChild(l);
  document.addEventListener('DOMContentLoaded', function(){
    var a = document.createElement('a'); a.className = 'tema-badge'; a.href = '?tema=padrao'; a.textContent = 'Prévia CRM · voltar ao padrão';
    document.body.appendChild(a);
  });
})();
