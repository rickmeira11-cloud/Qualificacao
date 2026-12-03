/* Prévia de tema (isolada): ?tema=shadcn ativa, ?tema=padrao volta ao visual atual. Sem a flag, nada é carregado. */
(function(){
  var t = null;
  try {
    var m = /[?&]tema=([a-z]+)/.exec(location.search);
    if (m) { if (m[1] === 'shadcn') localStorage.setItem('tema', 'shadcn'); else localStorage.removeItem('tema'); }
    t = localStorage.getItem('tema');
  } catch (e) { t = /[?&]tema=shadcn/.test(location.search) ? 'shadcn' : null; }
  if (t !== 'shadcn') return;
  var d = document.documentElement; d.classList.add('tema-shadcn');
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/tema-shadcn.css'; document.head.appendChild(l);
  document.addEventListener('DOMContentLoaded', function(){
    var a = document.createElement('a'); a.className = 'tema-badge'; a.href = '?tema=padrao'; a.textContent = 'Prévia shadcn · voltar ao padrão';
    document.body.appendChild(a);
  });
})();
