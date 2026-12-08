// Testes da API pública (supabase/functions/api-leads/handler.ts) com banco em memória.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, sha256Hex, assina, classificar } from '../supabase/functions/api-leads/handler.ts';

const A = '11111111-1111-1111-1111-111111111111', B = '33333333-3333-3333-3333-333333333333';
const LA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', LB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

async function mundo(extra = {}) {
  const cred = async (id, emp, secret, o = {}) => ({ id: 'k-' + id, client_id: id, empresa_id: emp, key_hash: await sha256Hex(secret), limite_min: 60, nome: 'Integração ' + id, ativo: true, revoked_at: null, ...o });
  const creds = [await cred('mira_a', A, 'sk_a'), await cred('mira_b', B, 'sk_b'), await cred('mira_rev', A, 'sk_r', { revoked_at: '2026-01-01' }), await cred('mira_lim', A, 'sk_l', { limite_min: 2 })];
  const leads = [
    { id: LA, empresa_id: A, empresa: 'Alfa', status: 'Em andamento', classificacao: 'B', total: 25, ids_externos: { x: '1' }, created_at: '2026-01-02T00:00:00Z', deleted_at: null },
    { id: LB, empresa_id: B, empresa: 'Beta', status: 'Rascunho', classificacao: 'I', total: 0, ids_externos: {}, created_at: '2026-01-03T00:00:00Z', deleted_at: null },
  ];
  const hooks = [], entregas = [], hits = {};
  const repo = {
    achaCredencial: async (id) => creds.find((c) => c.client_id === id) || null,
    toca: async () => {},
    conta: async (id) => { hits[id] = (hits[id] || 0) + 1; return { hits: hits[id], reset: '2026-01-01T00:00:00Z' }; },
    lista: async (emp, f) => { let r = leads.filter((l) => l.empresa_id === emp && !l.deleted_at); if (f.status) r = r.filter((l) => f.status.includes(l.status)); if (f.classificacao) r = r.filter((l) => f.classificacao.includes(l.classificacao)); const ini = (f.pagina - 1) * f.porPagina; return { rows: r.slice(ini, ini + f.porPagina), total: r.length }; },
    pega: async (emp, id) => leads.find((l) => l.id === id && l.empresa_id === emp) || null,
    vendedor: async (emp, email) => (emp === A && email === 'ana@a.com' ? { id: 'u-ana', nome: 'Ana' } : null),
    insere: async (emp, row) => { const l = { id: 'cccccccc-cccc-4ccc-8ccc-' + String(leads.length).padStart(12, '0'), empresa_id: emp, created_at: '2026-02-01T00:00:00Z', ...row }; leads.push(l); return l; },
    atualiza: async (emp, id, patch) => { const l = leads.find((x) => x.id === id && x.empresa_id === emp); if (!l) return null; Object.assign(l, patch); return l; },
    webhooks: async (emp) => hooks.filter((h) => h.empresa_id === emp),
    criaWebhook: async (emp, credId, url, eventos, segredo) => { const h = { id: 'dddddddd-dddd-4ddd-8ddd-' + String(hooks.length).padStart(12, '0'), empresa_id: emp, url, eventos, segredo, ativo: true, created_at: 'x' }; hooks.push(h); return { id: h.id, url, eventos, ativo: true, created_at: 'x' }; },
    apagaWebhook: async (emp, id) => { const i = hooks.findIndex((h) => h.id === id && h.empresa_id === emp); if (i < 0) return false; hooks.splice(i, 1); return true; },
    entregasPendentes: async () => entregas.filter((e) => !e.entregue),
    marcaEntrega: async (id, r) => { const e = entregas.find((x) => x.id === id); Object.assign(e, r, { entregue: r.ok }); },
  };
  const chamadas = [];
  const fetchFn = async (url, init) => { chamadas.push({ url, init }); return new Response('ok', { status: extra.statusWebhook || 200 }); };
  const handle = makeHandler({ repo, cronSecret: 'cron', fetchFn, ...extra.deps });
  const call = (method, path, { auth = ['mira_a', 'sk_a'], body, headers = {} } = {}) => handle(new Request('https://x.co/functions/v1/api-leads' + path, {
    method, headers: { ...(auth ? { Authorization: 'Basic ' + btoa(auth.join(':')) } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }));
  return { call, leads, hooks, entregas, chamadas, handle };
}
const j = async (r) => r.json();

const CRIT = ['perfil', 'complexidade', 'dor', 'momento', 'decisor', 'investimento', 'maturidade', 'porte'];
const notas = (n, ex = {}) => ({ ...Object.fromEntries(CRIT.map((c) => [c, n])), ...ex });

test('classificar espelha o app (cortes 33/23, flags, incompleta)', () => {
  assert.deepEqual([classificar(notas(2), false, false).total, classificar(notas(2), false, false).classificacao], [40, 'A']);
  assert.equal(classificar(notas(1, { dor: 2, decisor: 2, investimento: 2, porte: 2 }), false, false).classificacao, 'B');   // 32
  assert.equal(classificar(notas(1, { dor: 2, decisor: 2, investimento: 2, porte: 2, momento: 2 }), false, false).classificacao, 'A'); // 34
  assert.equal(classificar(notas(1), false, false).classificacao, 'C');   // 20
  assert.equal(classificar(notas(2), true, false).classificacao, 'C');    // corte financeiro
  assert.equal(classificar(notas(2, { dor: null }), false, false).classificacao, 'I');
});

test('autenticação: sem credencial, secret errado e revogada = 401 no formato padrão', async () => {
  const { call } = await mundo();
  for (const auth of [null, ['mira_a', 'errado'], ['inexistente', 'sk_a'], ['mira_rev', 'sk_r']]) {
    const r = await call('GET', '/v1/leads', { auth });
    assert.equal(r.status, 401);
    const b = await j(r); assert.ok(b.error.code && b.error.message);
  }
});

test('autenticação aceita Basic e cabeçalhos X-Mira-Client-*', async () => {
  const { call } = await mundo();
  assert.equal((await call('GET', '/v1/leads')).status, 200);
  const r = await call('GET', '/v1/leads', { auth: null, headers: { 'X-Mira-Client-Id': 'mira_a', 'X-Mira-Client-Secret': 'sk_a' } });
  assert.equal(r.status, 200);
});

test('ISOLAMENTO: cada credencial só enxerga e altera os dados da própria empresa', async () => {
  const { call, leads } = await mundo();
  const la = await j(await call('GET', '/v1/leads')); assert.deepEqual(la.data.map((l) => l.empresa), ['Alfa']);
  const lb = await j(await call('GET', '/v1/leads', { auth: ['mira_b', 'sk_b'] })); assert.deepEqual(lb.data.map((l) => l.empresa), ['Beta']);
  assert.equal((await call('GET', '/v1/leads/' + LB)).status, 404);                                   // lead da empresa B
  assert.equal((await call('PATCH', '/v1/leads/' + LB, { body: { status: 'Em andamento' } })).status, 404);
  assert.equal(leads.find((l) => l.id === LB).status, 'Rascunho');                                    // não mudou
  const criado = await j(await call('POST', '/v1/leads', { body: { empresa: 'Nova A' } }));
  assert.equal(leads.find((l) => l.id === criado.data.id).empresa_id, A);                            // nasce na empresa da credencial
  assert.equal((await call('POST', '/v1/leads', { body: { empresa: 'X', empresa_id: B } })).status, 422); // não aceita empresa_id
});

test('listagem: filtros, paginação e parâmetros inválidos', async () => {
  const { call } = await mundo();
  const r = await j(await call('GET', '/v1/leads?status=Em%20andamento&classificacao=B&por_pagina=10'));
  assert.equal(r.meta.total, 1); assert.equal(r.meta.por_pagina, 10);
  assert.equal((await j(await call('GET', '/v1/leads?classificacao=A'))).meta.total, 0);
  for (const q of ['status=Foo', 'classificacao=Z', 'por_pagina=500', 'pagina=0', 'criado_de=ontem']) assert.equal((await call('GET', '/v1/leads?' + q)).status, 400, q);
});

test('detalhe traz critérios e pontuação; id inválido = 404', async () => {
  const { call } = await mundo();
  const r = await j(await call('GET', '/v1/leads/' + LA));
  assert.equal(r.data.pontuacao.maximo, 40); assert.equal(r.data.pontuacao.corte_a, 33); assert.ok('perfil' in r.data.criterios);
  assert.equal(r.data.empresa_id, undefined);   // campos internos não vazam
  assert.equal((await call('GET', '/v1/leads/nao-e-uuid')).status, 404);
});

test('POST classifica no servidor e valida campos', async () => {
  const { call } = await mundo();
  const ok = await call('POST', '/v1/leads', { body: { empresa: 'Cliente', cnpj: '11.222.333/0001-81', uf: 'sc', criterios: notas(2), vendedor_email: 'ana@a.com', ids_externos: { hubspot_deal_id: '9' } } });
  assert.equal(ok.status, 201); assert.ok(ok.headers.get('Location'));
  const b = (await j(ok)).data; assert.equal(b.classificacao, 'A'); assert.equal(b.total, 40); assert.equal(b.cnpj, '11222333000181'); assert.equal(b.uf, 'SC'); assert.equal(b.vendedor, 'Ana');
  const semCrit = (await j(await call('POST', '/v1/leads', { body: { empresa: 'Sem notas' } }))).data;
  assert.equal(semCrit.classificacao, 'I'); assert.equal(semCrit.status, 'Rascunho'); assert.equal(semCrit.vendedor, 'Integração mira_a');
  const ruim = await call('POST', '/v1/leads', { body: { contato: 'sem empresa', status: 'X', etapa: 'Y', proxima_hora: '25:00', contato_email: 'x', cnpj: '123', criterios: { perfil: 5, foo: 1 }, campo_novo: 1 } });
  assert.equal(ruim.status, 422);
  const campos = (await j(ruim)).error.details.map((d) => d.campo);
  for (const c of ['status', 'etapa', 'proxima_hora', 'contato_email', 'cnpj', 'criterios.perfil', 'criterios.foo', 'campo_novo']) assert.ok(campos.includes(c), c);
  assert.equal((await call('POST', '/v1/leads', { body: { contato: 'x' } })).status, 422);                          // empresa obrigatória
  assert.equal((await call('POST', '/v1/leads', { body: { empresa: 'X', vendedor_email: 'x@y.com' } })).status, 422); // vendedor fora da empresa
  assert.equal((await call('POST', '/v1/leads', { body: { empresa: 'X', status: 'Perdida' } })).status, 422);         // motivo obrigatório
  const inv = await handleRaw();
  async function handleRaw() { const { handle } = await mundo(); return handle(new Request('https://x.co/api-leads/v1/leads', { method: 'POST', headers: { Authorization: 'Basic ' + btoa('mira_a:sk_a') }, body: '{nao json' })); }
  assert.equal(inv.status, 400);
});

test('PATCH: regras de perda, merge de ids_externos e recálculo da classificação', async () => {
  const { call } = await mundo();
  assert.equal((await call('PATCH', '/v1/leads/' + LA, { body: { status: 'Perdida' } })).status, 422);
  const perd = await call('PATCH', '/v1/leads/' + LA, { body: { status: 'Perdida', motivo_perda: 'Preço', ids_externos: { hubspot_deal_id: '77' } } });
  assert.equal(perd.status, 200); const d = (await j(perd)).data;
  assert.deepEqual(d.ids_externos, { x: '1', hubspot_deal_id: '77' }); assert.equal(d.status, 'Perdida');
  const rec = (await j(await call('PATCH', '/v1/leads/' + LA, { body: { criterios: notas(2) } }))).data;
  assert.equal(rec.classificacao, 'A');
  assert.equal((await call('PATCH', '/v1/leads/' + LA, { body: {} })).status, 422);
  assert.equal((await call('PATCH', '/v1/leads/' + LA, { body: { vendedor_email: 'a@a.com' } })).status, 422);
  assert.equal((await call('PATCH', '/v1/leads/' + LA, { body: { total: 99 } })).status, 422);   // não deixa forçar a pontuação
});

test('limite de requisições: cabeçalhos e 429 com Retry-After', async () => {
  const { call } = await mundo();
  const a = await call('GET', '/v1/leads', { auth: ['mira_lim', 'sk_l'] });
  assert.equal(a.headers.get('X-RateLimit-Limit'), '2'); assert.equal(a.headers.get('X-RateLimit-Remaining'), '1'); assert.ok(a.headers.get('X-RateLimit-Reset'));
  await call('GET', '/v1/leads', { auth: ['mira_lim', 'sk_l'] });
  const c = await call('GET', '/v1/leads', { auth: ['mira_lim', 'sk_l'] });
  assert.equal(c.status, 429); assert.ok(c.headers.get('Retry-After')); assert.equal((await j(c)).error.code, 'limite_excedido');
});

test('webhooks: validação de URL, segredo só na criação, isolamento por empresa', async () => {
  const { call } = await mundo();
  for (const url of ['http://x.com/h', 'https://localhost/h', 'https://10.0.0.5/h', 'https://192.168.1.1/h', 'https://169.254.169.254/x', 'nao-url']) assert.equal((await call('POST', '/v1/webhooks', { body: { url } })).status, 422, url);
  assert.equal((await call('POST', '/v1/webhooks', { body: { url: 'https://ok.com/h', eventos: ['foo'] } })).status, 422);
  const c = await j(await call('POST', '/v1/webhooks', { body: { url: 'https://ok.com/h' } }));
  assert.match(c.data.segredo, /^whsec_[0-9a-f]{48}$/);
  const l = await j(await call('GET', '/v1/webhooks')); assert.equal(l.data.length, 1); assert.equal(l.data[0].segredo, undefined);
  assert.equal((await j(await call('GET', '/v1/webhooks', { auth: ['mira_b', 'sk_b'] }))).data.length, 0);
  assert.equal((await call('DELETE', '/v1/webhooks/' + c.data.id, { auth: ['mira_b', 'sk_b'] })).status, 404);   // outra empresa não apaga
  assert.equal((await call('DELETE', '/v1/webhooks/' + c.data.id)).status, 204);
});

test('envio de webhooks: assinatura HMAC válida, proteção do cron e reagendamento em falha', async () => {
  const w = await mundo();
  assert.equal((await w.call('POST', '/v1/_dispatch', { auth: null })).status, 403);
  assert.equal((await w.call('POST', '/v1/_dispatch', { auth: null, headers: { 'x-cron-secret': 'errado' } })).status, 403);
  w.entregas.push({ id: 1, evento: 'lead.status_alterado', payload: { lead_id: LA, evento: 'lead.status_alterado' }, tentativas: 0, url: 'https://ok.com/h', segredo: 'whsec_teste' });
  const r = await j(await w.call('POST', '/v1/_dispatch', { auth: null, headers: { 'x-cron-secret': 'cron' } }));
  assert.deepEqual(r, { processadas: 1, enviadas: 1, falhas: 0 });
  const { init } = w.chamadas[0], h = init.headers;
  assert.equal(h['X-Mira-Event'], 'lead.status_alterado');
  assert.equal(h['X-Mira-Signature'], 'sha256=' + await assina('whsec_teste', h['X-Mira-Timestamp'] + '.' + init.body));
  assert.equal(w.entregas[0].entregue, true);
  const f = await mundo({ statusWebhook: 500 });
  f.entregas.push({ id: 2, evento: 'lead.criado', payload: {}, tentativas: 0, url: 'https://ok.com/h', segredo: 's' });
  const rf = await j(await f.call('POST', '/v1/_dispatch', { auth: null, headers: { 'x-cron-secret': 'cron' } }));
  assert.equal(rf.falhas, 1); assert.equal(f.entregas[0].tentativas, 1); assert.ok(f.entregas[0].proxima);
});

test('rotas e métodos inexistentes seguem o formato de erro', async () => {
  const { call } = await mundo();
  assert.equal((await call('GET', '/v1/nada')).status, 404);
  assert.equal((await call('DELETE', '/v1/leads/' + LA)).status, 405);
  assert.equal((await call('GET', '/outra')).status, 404);
});
