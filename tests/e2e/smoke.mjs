// Testes de tela (Playwright) com Supabase simulado. Uso: node tests/e2e/smoke.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('playwright não instalado: testes de tela ignorados.'); process.exit(0); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(p);
  if (p.endsWith('index.html')) body = Buffer.from(body.toString().replace(/ integrity="[^"]*"/g, '').replace(/ crossorigin="[^"]*"/g, ''));
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(body);
});
await new Promise(r => server.listen(0, r));
const base = 'http://127.0.0.1:' + server.address().port;

const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const now = new Date().toISOString();
const old = new Date(Date.now() - 40 * 864e5).toISOString();
const LEADS = [
  { id: 1, empresa: 'Alfa', contato: 'Maria', contato_telefone: '(47) 99999-1234', contato_email: 'm@alfa.com', vendedor: 'Ricardo', status: 'Em andamento', etapa: 'Proposta enviada', proxima_contato: iso(-1), classificacao: 'A', created_at: now, updated_at: now, etapa_desde: old, cnpj: '11222333000181', canal: 'Site', contato: 'Maria', proximo_passo: 'Ligar' },
  { id: 2, empresa: 'Beta Têxtil', vendedor: 'Ricardo', status: 'Ganha', etapa: 'Aguardando assinatura', classificacao: 'B', valor_oportunidade: 1000, created_at: now, updated_at: now },
];
const stub = `var R=${JSON.stringify(LEADS)};window.__ops=[];
function chain(t){var c={};['select','gte','lte','lt','order','limit','range','eq','ilike','in','single','is','not','neq','or'].forEach(function(m){c[m]=function(){return c;};});
c.insert=function(p){window.__ops.push([t,'insert',p]);c._r=Object.assign({id:99},p);return c;};c.update=function(p){window.__ops.push([t,'update',p]);return c;};c.upsert=function(){return c;};c.delete=function(){return c;};
c.maybeSingle=function(){return Promise.resolve({data:null,error:null});};
c.then=function(res){var d=c._r?c._r:(t==='leads'?R:t==='empresa_membros'?[{empresa_id:'e1',papel:'gestor',empresas:{codigo:'systextil',nome:'Systêxtil',vertical:'textil'}}].concat(localStorage.getItem('multi')?[{empresa_id:'e2',papel:'vendedor',empresas:{codigo:'beta',nome:'Beta Ltda',vertical:'distribuicao'}}]:[]):[]);var n=c._r?1:d.length;return Promise.resolve({data:d,error:null,count:n}).then(res);};return c;}
window.supabase={createClient:function(){return {rpc:function(n,a){window.__ops.push(['rpc',n,a]);return Promise.resolve(n==='abrir_sessao'&&localStorage.getItem('lotado')?{error:{message:'limite_simultaneos'}}:n==='is_plataforma_admin'?{data:true,error:null}:n==='admin_listar_empresas'?{data:[{id:'e1',codigo:'systextil',nome:'Systêxtil',plano:'custom',status:'ativa',max_usuarios:10,membros:7,online:2,limite:10,leads:17,contrato_fim:'2027-01-31',valor_mensal:990}],error:null}:n==='membros_empresa'?{data:[{user_id:'u1',email:'a@b.com',papel:'gestor',ativo:true}],error:null}:n==='buscar_leads'?{data:R,error:null}:n==='entrar_empresa'?{data:[a&&a.p_codigo==='beta'?{id:'e2',codigo:'beta',nome:'Beta Ltda',logo_url:null,papel:'vendedor',vertical:'distribuicao'}:{id:'e1',codigo:'systextil',nome:'Systêxtil',logo_url:null,papel:'gestor',vertical:'textil'}],error:null}:{error:null});},from:chain,
channel:function(){var x={on:function(){return x;},subscribe:function(){return x;}};return x;},removeChannel:function(){},
storage:{from:function(){return {upload:async function(){return {error:null};},remove:async function(){return {error:null};},createSignedUrl:async function(){return {data:{signedUrl:'about:blank'},error:null};}};}},
auth:{signOut:async function(){return {};},getSession:async function(){return {data:{session:{user:{email:'ricardo.bueno@x.com',app_metadata:{role:'gestor'}}}}};},onAuthStateChange:function(){}}};}};`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (localStorage.getItem('empresaCodigo') === null) localStorage.setItem('empresaCodigo', 'systextil'); } catch (e) {} });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', e => errs.push(e.message));
await pg.route('**/supabase.min.js', r => r.fulfill({ contentType: 'text/javascript', body: stub }));
await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
pg.on('dialog', d => d.accept());

let falhas = 0;
const ok = (nome, cond, extra) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + nome + (cond ? '' : ' → ' + extra)); if (!cond) falhas++; };

await pg.goto(base + '/index.html'); await pg.waitForTimeout(700);

// 1. Todas as telas abrem sem erro de JS
for (const h of ['hoje', 'nova-ficha', 'historico', 'painel', 'comercial']) {
  await pg.evaluate(x => { location.hash = '#/' + x; }, h); await pg.waitForTimeout(400);
}
ok('telas abrem sem erro de JS', errs.length === 0, errs.join(' | '));
{
  const menu = await pg.evaluate(() => ({ dash: !!document.getElementById('dashBtn'), hoje: !!document.getElementById('hojeBtn'), com: !!document.getElementById('comBtn') }));
  ok('menu tem só "Dashboard" (sem Hoje/Comercial soltos)', menu.dash && !menu.hoje && !menu.com);
  for (const [h, tab] of [['hoje', 'tabHoje'], ['painel', 'tabDash'], ['comercial', 'tabCom']]) {
    await pg.evaluate(x => { location.hash = '#/' + x; }, h); await pg.waitForTimeout(300);
    const r = await pg.evaluate(t => ({ tabs: !document.getElementById('dashTabsWrap').classList.contains('hidden'), on: document.getElementById(t).classList.contains('active'), nav: document.getElementById('dashBtn').classList.contains('active') }), tab);
    ok('aba ' + tab + ' ativa em #/' + h, r.tabs && r.on && r.nav, JSON.stringify(r));
  }
  await pg.evaluate(() => { location.hash = '#/historico'; }); await pg.waitForTimeout(400);
  await pg.click('#hfOpenBtn'); await pg.fill('#hf-empresa', 'alfa');
  const dlg = await pg.evaluate(() => !document.getElementById('filtroModal').classList.contains('hidden'));
  await pg.click('#hfApplyBtn'); await pg.waitForTimeout(400);
  const ap = await pg.evaluate(() => ({ fechou: document.getElementById('filtroModal').classList.contains('hidden'), chip: document.querySelectorAll('#hfChips .hf-chip').length, n: document.getElementById('hfCount').textContent }));
  ok('filtro abre em dialog e só aplica ao clicar Aplicar', dlg && ap.fechou && ap.chip === 1 && ap.n === '1', JSON.stringify(ap));
  await pg.evaluate(() => { location.hash = '#/hoje'; }); await pg.waitForTimeout(300);
  await pg.click('#tabHoje'); await pg.waitForTimeout(300);
  ok('clicar na aba muda a rota', (await pg.evaluate(() => location.hash)) === '#/hoje');
}

// 2. Cadastro de Leads: salva Rascunho e libera as demais telas
const go = async h => { await pg.evaluate(x => { location.hash = '#/' + x; }, h); await pg.waitForTimeout(350); };
await go('cadastro');
ok('cadastro mostra a busca de cliente por CNPJ ou nome', await pg.isVisible('#cbInput'), '');
await go('qualificacao');
ok('ficha em abas: qualificação abre sem bloqueio e cadastro fica a um clique', !(await pg.isVisible('#semCliente')) && await pg.isVisible('.crit-btns') && !(await pg.isVisible('#f-empresa')) && (await pg.click('#fichaTabs [data-ftab="1"]'), await pg.waitForTimeout(200), await pg.isVisible('#f-empresa')), '');
{
  const vp = pg.viewportSize();
  ok('barra inferior oculta no desktop', !(await pg.isVisible('#bottomNav')), '');
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(200);
  ok('barra inferior aparece no celular com 4 atalhos', await pg.isVisible('#bottomNav') && (await pg.$$('#bottomNav [data-bn]')).length === 4, '');
  await pg.click('#bottomNav [data-bn="hist"]'); await pg.waitForTimeout(300);
  ok('atalho Leads abre a lista e fica ativo', (await pg.evaluate(() => location.hash)) === '#/historico' && await pg.$eval('#bottomNav [data-bn="hist"]', e => e.classList.contains('active')), '');
  await pg.click('#bottomNav [data-bn="menu"]'); await pg.waitForTimeout(200);
  ok('atalho Menu abre o menu lateral', await pg.evaluate(() => document.body.classList.contains('nav-open')), '');
  await pg.evaluate(() => document.body.classList.remove('nav-open'));
  await pg.setViewportSize(vp); await pg.waitForTimeout(200);
  await pg.evaluate(() => { location.hash = '#/cadastro'; }); await pg.waitForTimeout(300);
}

await pg.evaluate(() => document.getElementById('onbAbrirBtn').click()); await pg.waitForTimeout(200);
ok('onboarding abre com 4 passos e chega ao fim', await pg.isVisible('#onbModal') && await (async () => { for (let i = 0; i < 3; i++) { await pg.click('#onbProx'); await pg.waitForTimeout(80); } return /primeiro lead/.test(await pg.textContent('#onbProx')); })(), '');
await pg.click('#onbFechar'); await pg.waitForTimeout(200);
ok('fechar o onboarding grava que já foi visto', await pg.evaluate(() => Object.keys(localStorage).some(k => /^onboardingVisto:/.test(k))) && !(await pg.isVisible('#onbModal')), '');
await go('cadastro');
await pg.fill('#f-empresa', 'Rascunho Teste'); await pg.waitForTimeout(1000);
ok('autosave guarda rascunho local e mostra completude', (await pg.evaluate(() => Object.keys(localStorage).filter(k => /^rascunhoLead:/.test(k) && /Rascunho Teste/.test(localStorage[k])).length)) === 1 && /Essencial 1\/4/.test(await pg.textContent('#cbCompl')), await pg.textContent('#cbCompl'));
ok('aviso de duplicidade aparece com leads parecidos e oferece abrir', /Possível duplicidade/.test(await pg.textContent('#dupAviso')) && (await pg.locator('#dupAviso .dup-item button').count()) >= 1, await pg.textContent('#dupAviso'));
{
  await pg.evaluate(() => { window.__ocIa = window.confirm; window.confirm = () => false; });
  await pg.evaluate(() => document.getElementById('qkIa').click()); await pg.waitForTimeout(200);
  ok('IA: botão existe e cancelar a confirmação não abre a sugestão', await pg.evaluate(() => !!document.getElementById('qkIa')) && !(await pg.isVisible('#iaModal')), '');
  await pg.evaluate(() => { window.confirm = window.__ocIa; });
}
await pg.evaluate(() => Object.keys(localStorage).filter(k => /^rascunhoLead:/.test(k)).forEach(k => localStorage.removeItem(k)));
await pg.fill('#f-empresa', 'Ok SA'); await pg.fill('#f-cnpj', '11.222.333/0001-81');
await pg.evaluate(() => document.getElementById('stepNext').click()); await pg.waitForTimeout(500);
const insR = await pg.evaluate(() => window.__ops.filter(o => o[0] === 'leads' && o[1] === 'insert').length);
ok('salvar cria o lead (Rascunho) e segue na ficha única', insR === 1 && (await pg.evaluate(() => location.hash)) === '#/qualificacao', insR + ' ' + await pg.evaluate(() => location.hash));
const regIns = await pg.evaluate(() => (window.__ops.find(o => o[0] === 'leads' && o[1] === 'insert') || [])[2] || {});
ok('insert de lead leva empresa_id', regIns.empresa_id === 'e1', JSON.stringify(regIns).slice(0, 60));
ok('registro salvo inclui o perfil do contato', 'perfil_contato' in regIns, Object.keys(regIns).join(','));
ok('barra mostra o cliente selecionado', /Ok SA/.test(await pg.textContent('#cbAtual')), await pg.textContent('#cbAtual'));
{
  await pg.evaluate(() => { window.__msgs = []; window.__ok = false; window.__al = window.alert; window.alert = m => window.__msgs.push('ALERT ' + m); window.__oc = window.confirm; window.confirm = m => { window.__msgs.push(m); return window.__ok; }; });
  const nUpd = () => pg.evaluate(() => window.__ops.filter(o => o[0] === 'leads' && o[1] === 'update').length);
  const antes = await nUpd();
  await pg.evaluate(() => document.querySelector('[data-qkdias="3"]').click()); await pg.waitForTimeout(300);
  ok('ação rápida pede confirmação e cancelar não grava', (await pg.evaluate(() => window.__msgs.some(m => /Agendar o pr/.test(m)))) && (await nUpd()) === antes, '');
  await pg.evaluate(() => { window.__ok = true; });
  await pg.evaluate(() => document.querySelector('[data-qkdias="3"]').click()); await pg.waitForTimeout(400);
  ok('confirmar agenda o próximo contato', (await nUpd()) === antes + 1, '');
  await pg.evaluate(() => { window.confirm = window.__oc; window.alert = window.__al; for (let i = window.__ops.length - 1; i >= 0; i--) if (window.__ops[i][0] === 'leads' && window.__ops[i][1] === 'update') window.__ops.splice(i, 1); });
}

// 2b. Qualificação: resultado ao vivo e roteiro opcional
await pg.waitForTimeout(300);
ok('aba Qualificação mostra a pontuação e a aba Cadastro mostra a empresa', await pg.isVisible('#resultBox') && (await pg.click('#fichaTabs [data-ftab="1"]'), await pg.waitForTimeout(200), await pg.isVisible('#f-empresa')) && (await pg.click('#fichaTabs [data-ftab="2"]'), await pg.waitForTimeout(200), await pg.isVisible('#resultBox')), '');
await pg.click('.score-item:first-of-type .crit-btns button[data-v="2"]');
ok('botão Sim grava 2 no critério e marca ativo', (await pg.inputValue('.crit[data-crit="perfil"]')) === '2' && await pg.$eval('.score-item .crit-btns button[data-v="2"]', e => e.classList.contains('on')), '');
const chip = await pg.textContent('#stepScore');
ok('resultado em tempo real', /\/40/.test(chip) && !/^0\//.test(chip), chip);
ok('roteiro oculto por padrão e botão visível', !(await pg.isVisible('#fichaSide')) && await pg.isVisible('#roteiroToggle'), '');
await pg.click('#roteiroToggle');
ok('roteiro aparece ao clicar', await pg.isVisible('#fichaSide'), '');
await pg.click('#roteiroToggle');
ok('roteiro pode ser ocultado de novo', !(await pg.isVisible('#fichaSide')), '');

// 2c. Acompanhamento Comercial: status exige campos ao sair de Rascunho
await go('acompanhamento');
ok('acompanhamento mostra o resultado em tempo real', await pg.isVisible('#resultBox') && /\/40/.test(await pg.textContent('#stepScore')), '');
await pg.selectOption('#f-status', 'Em andamento');
await go('qualificacao'); await pg.click('#saveBtn'); await pg.waitForTimeout(300);
const msg = await pg.textContent('#saveStatus');
ok('Em andamento incompleto é bloqueado', /obrigat/i.test(msg) && /Contato/.test(msg) && /Etapa/.test(msg), msg);
ok('erro de obrigatório foca o campo na ficha', await pg.isVisible('#f-contato'), '');
const upd = await pg.evaluate(() => window.__ops.filter(o => o[0] === 'leads' && o[1] === 'update').length);
ok('nada foi gravado ao bloquear', upd === 0, String(upd));

// 2d. Busca de cliente por CNPJ ou nome
let confirms = 0; pg.on('dialog', () => { confirms++; });
await go('cadastro'); await pg.click('#cbNovo'); await pg.waitForTimeout(200); confirms = 0;
await pg.fill('#cbInput', '11222'); await pg.waitForTimeout(700);
ok('busca lista clientes e opção de novo cadastro', (await pg.locator('#cbRes .hist-item').count()) >= 2, String(await pg.locator('#cbRes .hist-item').count()));
await pg.locator('#cbRes .hist-item').first().click(); await pg.waitForTimeout(400);
ok('busca usa a função sem acento do banco', await pg.evaluate(() => window.__ops.some(o => o[0] === 'rpc' && o[1] === 'buscar_leads' && o[2].q === '11222')), '');
ok('buscar e selecionar não pergunta sobre descartar alterações', confirms === 0, String(confirms));
ok('selecionar cliente carrega a ficha', /Alfa/.test(await pg.textContent('#cbAtual')), await pg.textContent('#cbAtual'));

// 2e. Menu e fluxo Histórico de Leads
{
  const mn = await pg.evaluate(() => ({ cad: !!document.getElementById('cadBtn'), novo: !!document.getElementById('novoBtn'), txt: document.getElementById('histBtn').textContent.trim() }));
  ok('menu: Leads no lugar de Cadastro, com botão Novo lead', !mn.cad && mn.novo && /^Leads/.test(mn.txt.trim()), JSON.stringify(mn));
  await go('historico'); await pg.click('#histNovoBtn'); await pg.waitForTimeout(300);
  ok('Novo Lead abre cadastro em branco', (await pg.evaluate(() => location.hash)) === '#/cadastro' && (await pg.inputValue('#f-empresa')) === '', '');
  await pg.fill('#f-empresa', 'Gama Ltda'); await pg.fill('#f-cnpj', '11.444.777/0001-61');
  await pg.click('#saveBtn'); await pg.waitForTimeout(700);
  ok('Salvar volta ao Histórico de Leads', (await pg.evaluate(() => location.hash)) === '#/historico', await pg.evaluate(() => location.hash));
}

// 3. Hoje: botões de um toque e card de fichas paradas
await pg.evaluate(() => { location.hash = '#/hoje'; }); await pg.waitForTimeout(600);
const btns = await pg.locator('#hojeAgora button', { hasText: 'Liguei' }).count();
ok('botão "Liguei" em Hoje', btns >= 1, String(btns));
const wa = await pg.locator('#hojeAgora button', { hasText: 'WhatsApp' }).count();
ok('botão "WhatsApp" em Hoje', wa >= 1, String(wa));
const par = (await pg.textContent('#hojeParadas')) || '';
ok('Alfa aparece em fichas paradas', /Alfa/.test(par), par);
await pg.locator('#hojeAgora button', { hasText: 'Liguei' }).first().click(); await pg.waitForTimeout(300);
const ops = await pg.evaluate(() => window.__ops.map(o => o[0] + ':' + o[1]).join(','));
ok('"Liguei" registra contato e reagenda', /lead_contatos:insert/.test(ops) && /leads:update/.test(ops), ops);

// 4. Comercial: funil e previsão
await pg.evaluate(() => { location.hash = '#/comercial'; }); await pg.waitForTimeout(700);
const funil = (await pg.textContent('#comFunil')) || '';
ok('funil de conversão renderiza', /Primeiro contato/.test(funil) && /Ganha/.test(funil), funil);
const prev = (await pg.textContent('#comPrevisao')) || '';
ok('previsão tem coluna Histórico real', /Histórico real/.test(prev), prev.slice(0, 120));

// 4b. CNPJ com pontuação ao carregar e ao digitar
await pg.evaluate(() => { location.hash = '#/cadastro'; }); await pg.waitForTimeout(300);
const cnpjV = await pg.inputValue('#f-cnpj');
ok('CNPJ carregado com pontuação', /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(cnpjV), cnpjV);
await pg.click('#cbNovo'); await pg.fill('#f-cnpj', ''); await pg.type('#f-cnpj', '00577158000129');
ok('máscara do CNPJ ao digitar', (await pg.inputValue('#f-cnpj')) === '00.577.158/0001-29', await pg.inputValue('#f-cnpj'));
ok('barra mostra "Lead:"', /^Lead:/.test(await pg.textContent('#cbAtual')) || /Novo lead/.test(await pg.textContent('#cbAtual')), await pg.textContent('#cbAtual'));

// 5. Edição offline de ficha existente: enfileira e envia ao voltar o sinal
await pg.evaluate(() => { location.hash = '#/hoje'; }); await pg.waitForTimeout(500);
await pg.locator('#hojeAgora .hist-empresa', { hasText: 'Alfa' }).first().click(); await pg.waitForTimeout(500);
await go('acompanhamento'); await pg.fill('#f-obs', 'editado offline');
await ctx.setOffline(true); await pg.waitForTimeout(200);
await pg.evaluate(() => { window.__ops.length = 0; });
await pg.click('#saveBtn'); await pg.waitForTimeout(400);
const fila = await pg.evaluate(() => JSON.parse(localStorage.getItem('filaOffline') || '[]'));
ok('edição offline entra na fila', fila.length === 1 && fila[0].tipo === 'update' && fila[0].id === 1 && fila[0].record.obs === 'editado offline', JSON.stringify(fila).slice(0, 200));
await ctx.setOffline(false); await pg.evaluate(() => window.dispatchEvent(new Event('online'))); await pg.waitForTimeout(600);
const ops2 = await pg.evaluate(() => window.__ops.filter(o => o[0] === 'leads' && o[1] === 'update').length);
const fila2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('filaOffline') || '[]'));
ok('fila é enviada e esvaziada ao voltar o sinal', ops2 === 1 && fila2.length === 0, ops2 + ' / ' + fila2.length);

// 6. Sem erros de JS ao longo do fluxo
ok('sem erro de JS no fluxo', errs.length === 0, errs.join(' | '));

// 2f. Home = Dashboard (F5 e clique no logo)
{
  await pg.evaluate(() => { location.hash = '#/historico'; }); await pg.waitForTimeout(500);
  ok('linha de última atualização aparece nas telas', await pg.isVisible('#ultAtu') && /atualiza/i.test(await pg.textContent('#ultAtu')), await pg.textContent('#ultAtu'));
  await pg.click('#ultAtu'); await pg.waitForTimeout(300);
  ok('clicar na linha abre o registro de modificações', await pg.isVisible('#logModal'), '');
  await pg.click('#closeLogBtn'); await pg.waitForTimeout(200);
  await pg.evaluate(() => { location.hash = '#/historico'; }); await pg.waitForTimeout(300); await pg.reload(); await pg.waitForTimeout(900);
  ok('F5 mantém a tela atual', (await pg.evaluate(() => location.hash)) === '#/historico', await pg.evaluate(() => location.hash));
  await pg.evaluate(() => { location.hash = '#/cadastro'; }); await pg.waitForTimeout(300); await pg.reload(); await pg.waitForTimeout(900);
  ok('F5 na ficha mantém a ficha', (await pg.evaluate(() => location.hash)) === '#/cadastro', await pg.evaluate(() => location.hash));
  await pg.evaluate(() => { location.hash = '#/historico'; }); await pg.waitForTimeout(300);
  await pg.click('#homeBtn'); await pg.waitForTimeout(400);
  ok('clicar no logo leva ao Dashboard', (await pg.evaluate(() => location.hash)) === '#/hoje' && !(await pg.isVisible('#historyView')), await pg.evaluate(() => location.hash));
}

// 2f2. Segmento em lista e roteiro por segmento
{
  await go('cadastro'); await pg.click('#cbNovo'); await pg.waitForTimeout(200);
  const ops = await pg.$$eval('#f-segmento option', o => o.map(x => x.textContent));
  ok('segmento é lista padronizada', ops.includes('Fiação') && ops.includes('Tecelagem circular') && ops.length === 8, ops.join('|'));
  await pg.fill('#f-empresa', 'Fiadora SA'); await pg.selectOption('#f-segmento', 'Fiação');
  await pg.waitForTimeout(150);
  const rot = await pg.textContent('#segRoteiro');
  ok('roteiro do segmento aparece e usa o nome da empresa', /Fiação/.test(rot) && /Fiadora SA/.test(rot) && /rendimento da matéria-prima/i.test(rot), rot.slice(0, 80));
}

// 2f3. ERP/Concorrente em lista com "Outro"
{
  await go('cadastro'); await pg.click('#cbNovo'); await pg.waitForTimeout(200);
  ok('ERP: caixa de texto oculta por padrão', await pg.$eval('#f-erp', e => e.classList.contains('hidden')));
  await pg.selectOption('#f-erp-sel', '__outro');
  ok('ERP: "Outro" abre a caixa de texto', await pg.$eval('#f-erp', e => !e.classList.contains('hidden')));
  await pg.fill('#f-erp', 'senior'); await pg.dispatchEvent('#f-erp', 'change'); await pg.waitForTimeout(150);
  ok('ERP: valor já existente é reaproveitado', (await pg.inputValue('#f-erp')) === 'Senior' && (await pg.inputValue('#f-erp-sel')) === 'Senior');
  const cc = await pg.evaluate(async () => {
    const sel = document.getElementById('f-concorrente-sel'), inp = document.getElementById('f-concorrente');
    sel.value = '__outro'; sel.dispatchEvent(new Event('change'));
    inp.value = 'Nova Soft'; inp.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 150));
    return { ops: [...sel.options].map(o => o.textContent), val: sel.value };
  });
  ok('Concorrente: novo valor entra na lista', cc.ops.includes('Nova Soft') && cc.val === 'Nova Soft', cc.ops.join('|'));
}

// 2f4. Atalhos de cadência no Próximo contato
{
  await go('cadastro'); await pg.click('#cbNovo'); await pg.waitForTimeout(200);
  await pg.evaluate(() => [...document.querySelectorAll('#f-proxima-contato ~ .cad-btns button')].find(b => b.textContent === '+15 dias').click());
  const d = new Date(); d.setDate(d.getDate() + 15);
  const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  ok('atalho +15 dias preenche o próximo contato', (await pg.inputValue('#f-proxima-contato')) === iso, await pg.inputValue('#f-proxima-contato'));
}

// 2f5. Multiempresa: empresa ativa e isolamento no cliente
{
  ok('empresa aparece no menu', (await pg.textContent('#empresaNome')) === 'Systêxtil');
}

// 2f6. E-mail em mais de uma empresa: pergunta qual acessar
{
  await pg.evaluate(() => { localStorage.setItem('multi', '1'); localStorage.setItem('empresaCodigo', ''); });
  await pg.reload(); await pg.waitForTimeout(500);
  const btns = await pg.$$eval('#empresaPickList button', b => b.map(x => x.textContent));
  ok('várias empresas: aparece a escolha', btns.length === 2 && btns.some(x => x.startsWith('Beta Ltda')), btns.join('|'));
  await pg.click('#empresaPickList button:has-text("Beta Ltda")'); await pg.waitForTimeout(400);
  ok('escolha entra na empresa selecionada', (await pg.textContent('#empresaNome')) === 'Beta Ltda');
  const segs = await pg.$$eval('#f-segmento option', o => o.map(x => x.textContent));
  ok('empresa de distribuição: segmentos próprios (sem têxtil)', segs.includes('Atacado') && !segs.includes('Fiação'), segs.join('|'));
  ok('empresa de distribuição: oculta fase da coleção', await pg.$eval('#f-sazonalidade', e => e.parentNode.classList.contains('hidden')));
  ok('menu oferece trocar de empresa', await pg.$eval('#empresaTrocaBtn', e => !e.classList.contains('hidden')));
  await pg.evaluate(() => { localStorage.removeItem('multi'); localStorage.setItem('empresaCodigo', 'systextil'); });
  await pg.reload(); await pg.waitForTimeout(400);
}

// 2f7. Painel de administração da plataforma
{
  ok('menu Administração visível para admin da plataforma', await pg.$eval('#admBtn', e => !e.classList.contains('hidden')));
  await pg.evaluate(() => { location.hash = '#/admin'; }); await pg.waitForTimeout(500);
  const linhas = await pg.$$eval('#admTabela tbody tr', r => r.map(x => x.textContent));
  ok('admin lista as empresas', linhas.length === 1 && /Systêxtil/.test(linhas[0]) && /2 \/ 10/.test(linhas[0]), linhas.join('|'));
  await pg.click('#admTabela tbody tr'); await pg.waitForTimeout(300);
  ok('editar empresa mostra os acessos', (await pg.$$eval('#admMembros tbody tr', r => r.length)) === 1 && !(await pg.$eval('#admMembrosBox', e => e.classList.contains('hidden'))));
  ok('menu Equipe visível para gestor', await pg.$eval('#eqBtn', e => !e.classList.contains('hidden')));
  await pg.evaluate(() => { location.hash = '#/equipe'; }); await pg.waitForTimeout(500);
  ok('Equipe lista os acessos da empresa', (await pg.$$eval('#eqTabela tbody tr', r => r.length)) === 1 && !(await pg.$eval('#eqView', e => e.classList.contains('hidden'))));
  await pg.evaluate(() => { location.hash = '#/qualidade'; }); await pg.waitForTimeout(500);
  ok('aba Qualidade abre sem erro', !(await pg.$eval('#qldView', e => e.classList.contains('hidden'))) && (await pg.$$eval('#qldKpis .kpi', r => r.length)) === 4);
  await go('painel'); await pg.waitForTimeout(400);
  ok('painel de adoção da equipe aparece para o gestor com uma linha por vendedor', !(await pg.$eval('#dashAdocaoCard', e => e.classList.contains('hidden'))) && (await pg.$$eval('#dashAdocao tbody tr', r => r.length)) >= 1, '');
  ok('KPI do dashboard abre o detalhamento', await (async () => { const k = await pg.$('#dashKpis .kpi.clk'); if (!k) return false; await k.click(); await pg.waitForTimeout(200); return !(await pg.$eval('#drillModal', e => e.classList.contains('hidden'))); })());
  await pg.evaluate(() => document.getElementById('closeDrillBtn').click()); await pg.waitForTimeout(200);
  await pg.evaluate(() => { location.hash = '#/admin'; }); await pg.waitForTimeout(500);
  await pg.click('#admTabela tbody tr'); await pg.waitForTimeout(300);
  await pg.click('#admDadosToggle');
  ok('minimizar esconde os dados da empresa', await pg.$eval('#admDadosBox', e => e.classList.contains('hidden')));
  await pg.click('#admMembrosToggle');
  ok('minimizar esconde os acessos', await pg.$eval('#admMembrosCorpo', e => e.classList.contains('hidden')));
  await pg.click('#admDadosToggle'); await pg.click('#admMembrosToggle');
  await pg.click('#admTabVert');
  ok('aba Tipos de negócio mostra o catálogo e esconde empresas', !(await pg.$eval('#admVertCard', e => e.offsetParent === null)) && await pg.$eval('#admPaneEmp', e => e.classList.contains('hidden')));
  ok('editar empresa e acessos ficam na aba Empresas', await pg.$eval('#admPaneEmp', e => e.contains(document.getElementById('admForm'))));
  await pg.click('#admTabEmp');
  await pg.evaluate(() => { location.hash = '#/hoje'; }); await pg.waitForTimeout(300);
}

// 2f8. Limite de acessos simultâneos
{
  await pg.evaluate(() => { localStorage.setItem('lotado', '1'); });
  await pg.reload(); await pg.waitForTimeout(600);
  const msg = await pg.textContent('#loginError');
  ok('plano lotado: bloqueia o acesso com mensagem', /simult/i.test(msg || '') && !(await pg.$eval('#loginScreen', e => e.classList.contains('hidden'))), msg);
  await pg.evaluate(() => { localStorage.removeItem('lotado'); });
  await pg.reload(); await pg.waitForTimeout(500);
}

// 2g. Gestor: SLA no Hoje e reatribuição em lote na lista
{
  await pg.evaluate(() => { location.hash = '#/hoje'; }); await pg.waitForTimeout(600);
  ok('gestor: card de SLA no Hoje aparece com pendência e some quando vazio', await pg.isVisible('#hojeSlaCard') || /Nenhum lead com SLA vencido/.test(await pg.textContent('#hojeSla')), '');
  await pg.evaluate(() => { location.hash = '#/historico'; }); await pg.waitForTimeout(700);
  const n = await pg.locator('#historyList .hist-sel').count();
  await pg.locator('#historyList .hist-sel').first().check(); await pg.waitForTimeout(150);
  ok('lista tem seleção e barra de reatribuição', n >= 1 && await pg.isVisible('#histSelBar'), String(n));
  await pg.click('#histSelBtn'); await pg.waitForTimeout(300);
  ok('Reatribuir abre o modal', await pg.isVisible('#reatribModal'), '');
}

await browser.close(); server.close();
console.log(falhas ? falhas + ' falha(s).' : 'Todos os testes de tela passaram.');
process.exit(falhas ? 1 : 0);
