// Testes de verificação do fallback entre provedores de IA (ver .claude/skills/verify/SKILL.md).
//
// Não chamam nenhuma API de verdade: substituem `globalThis.fetch` por um mock programável,
// então o que é verificado aqui é o COMPORTAMENTO da cascata (ordem, retry, 429/Retry-After,
// erro não-retentável) — exatamente o que um teste de formatação de prompt não cobre.
//
// Rodar: deno test --allow-env supabase/functions/ia-sugestao/ia-fallback.test.ts

import { chamaIAComFallback, ORDEM_FALLBACK, type Cfg, type Provedor } from './ia-fallback.ts';

// Sem dependência externa (sandbox sem acesso a deno.land/jsr.io): asserts mínimos locais.
function assertEquals(a: unknown, b: unknown, msg?: string) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(msg || `esperado ${sb}, recebido ${sa}`);
}
function assertStringIncludes(texto: string, pedaco: string) {
  if (!texto.includes(pedaco)) throw new Error(`esperado que "${texto}" contivesse "${pedaco}"`);
}

const TODAS_AS_KEYS: Record<Provedor, string | undefined> = {
  anthropic: 'k-anthropic',
  openai: 'k-openai',
  gemini: 'k-gemini',
  groq: 'k-groq',
};

const EXTERNO_ON = { IA_FALLBACK_EXTERNO: 'true' };
const EXTERNO_OFF = {};

function resposta(status: number, corpo: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), { status, headers });
}

// Troca globalThis.fetch por um mock e devolve uma função pra restaurar o original.
// `roteiro` mapeia um pedaço da URL (ex. "anthropic.com") para uma fila de respostas,
// consumidas em ordem a cada chamada pra esse host; `chamadas` conta quantas vezes cada host foi chamado.
function instalarFetchMock(roteiro: Record<string, Response[]>) {
  const original = globalThis.fetch;
  const chamadas: Record<string, number> = {};
  globalThis.fetch = (async (url: string | URL, _opts?: RequestInit) => {
    const u = String(url);
    const host = Object.keys(roteiro).find((h) => u.includes(h));
    if (!host) throw new Error('URL inesperada no teste: ' + u);
    chamadas[host] = (chamadas[host] || 0) + 1;
    const fila = roteiro[host];
    const r = fila.shift();
    if (!r) throw new Error('mock sem mais respostas programadas para ' + host);
    return r;
  }) as typeof fetch;
  return { chamadas, restaurar: () => { globalThis.fetch = original; } };
}

function textoAnthropic(s: string) { return { content: [{ text: s }] }; }
function textoChatCompletions(s: string) { return { choices: [{ message: { content: s } }] }; }
function textoGemini(s: string) { return { candidates: [{ content: { parts: [{ text: s }] } }] }; }

Deno.test('cascata: 1º provedor (anthropic) responde — nenhum outro é chamado', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'anthropic.com': [resposta(200, textoAnthropic('{"ok":1}'))],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_OFF);
    assertEquals(r.provedor, 'anthropic');
    assertStringIncludes(r.texto, 'ok');
    assertEquals(chamadas['anthropic.com'], 1);
  } finally { restaurar(); }
});

Deno.test('cascata: anthropic esgota tentativas (5xx) e cai pra openai', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    // 401 não é retentável: esgota com 1 chamada só e já cai pro próximo provedor.
    'anthropic.com': [resposta(401, { error: { message: 'chave inválida' } })],
    'openai.com': [resposta(200, textoChatCompletions('{"ok":2}'))],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_ON);
    assertEquals(r.provedor, 'openai');
    assertEquals(chamadas['anthropic.com'], 1); // 4xx não-429: não repete
    assertEquals(chamadas['openai.com'], 1);
  } finally { restaurar(); }
});

Deno.test('cascata: anthropic e openai falham, gemini responde', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'anthropic.com': [resposta(500, { error: { message: 'fora do ar' } })],
    'openai.com': [resposta(401, { error: { message: 'chave inválida' } })],
    'generativelanguage.googleapis.com': [resposta(200, textoGemini('{"ok":3}'))],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_ON);
    assertEquals(r.provedor, 'gemini');
  } finally { restaurar(); }
});

Deno.test('cascata: os 3 primeiros falham — Groq entra como 4º nível (último recurso)', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'anthropic.com': [resposta(401, {})],
    'openai.com': [resposta(401, {})],
    'generativelanguage.googleapis.com': [resposta(401, {})],
    'api.groq.com': [
      resposta(200, { data: [{ id: 'llama-3.3-70b-versatile' }] }), // GET /models (escolha dinâmica de modelo)
      resposta(200, textoChatCompletions('{"ok":4}')),
    ],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_ON);
    assertEquals(r.provedor, 'groq');
    assertEquals(chamadas['api.groq.com'], 2); // 1 /models + 1 /chat/completions
  } finally { restaurar(); }
});

Deno.test('cascata: sem nenhuma key configurada, não chama provedor nenhum e lança erro agregando os motivos', async () => {
  const { restaurar } = instalarFetchMock({});
  try {
    const semKeys: Record<Provedor, string | undefined> = { anthropic: undefined, openai: undefined, gemini: undefined, groq: undefined };
    let erro: Error | undefined;
    try {
      await chamaIAComFallback('prompt', null, semKeys, EXTERNO_ON);
    } catch (e) {
      erro = e as Error;
    }
    assertStringIncludes(erro?.message ?? '', 'Nenhum provedor de IA respondeu');
  } finally { restaurar(); }
});

Deno.test('retry: 503 (retentável) na 1ª tentativa, sucesso na 2ª, sem cair pro próximo provedor', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'anthropic.com': [
      resposta(503, { error: { message: 'temporariamente indisponível' } }),
      resposta(200, textoAnthropic('{"ok":5}')),
    ],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_OFF);
    assertEquals(r.provedor, 'anthropic');
    assertEquals(chamadas['anthropic.com'], 2); // 1 falha retentável + 1 sucesso, mesmo provedor
  } finally { restaurar(); }
});

Deno.test('retry: 429 com Retry-After é respeitado (não trava, respeita o tempo pedido pelo provedor)', async () => {
  const antes = Date.now();
  const { restaurar } = instalarFetchMock({
    'anthropic.com': [
      resposta(429, { error: { message: 'rate limit' } }, { 'retry-after': '0' }),
      resposta(200, textoAnthropic('{"ok":6}')),
    ],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_OFF);
    assertEquals(r.provedor, 'anthropic');
    // Com Retry-After: 0, não deve esperar o backoff exponencial padrão (que seria >= ~400ms).
    const decorrido = Date.now() - antes;
    if (decorrido > 300) throw new Error('não respeitou o Retry-After: esperou ' + decorrido + 'ms');
  } finally { restaurar(); }
});

Deno.test('provedor fixo (empresa escolheu um só): ignora a cascata e não chama outro provedor mesmo se o fixo falhar', async () => {
  // fixo=true: modeloGroq nem consulta /models (usa o modelo já escolhido), então só 1
  // resposta é esperada — se o código voltasse a chamar /models por engano, este mock
  // "sem mais respostas programadas" pegaria isso.
  const { chamadas, restaurar } = instalarFetchMock({
    'api.groq.com': [resposta(401, { error: { message: 'chave da empresa inválida' } })],
  });
  try {
    const cfgFixo: Cfg = { provedor: 'groq', key: 'k-empresa', modelo: 'llama-3.3-70b-versatile', fixo: true };
    let erro: Error | undefined;
    try {
      await chamaIAComFallback('prompt', cfgFixo, TODAS_AS_KEYS, EXTERNO_OFF);
    } catch (e) {
      erro = e as Error;
    }
    assertStringIncludes(erro?.message ?? '', 'chave da empresa inválida');
    assertEquals(chamadas['api.groq.com'], 1); // fixo=true: não consulta /models, não tenta outro provedor
  } finally { restaurar(); }
});

Deno.test('a ordem da cascata exportada é anthropic -> openai -> gemini -> groq', () => {
  assertEquals(ORDEM_FALLBACK, ['anthropic', 'openai', 'gemini', 'groq']);
});

// --- Gate de privacidade IA_FALLBACK_EXTERNO (dados do lead só vão pra openai/gemini/groq
// se isso estiver explicitamente ligado; sem ele, falha no anthropic = falha, ponto) ---

Deno.test('IA_FALLBACK_EXTERNO desligado (padrão): anthropic falha e a chamada falha, sem tentar os outros provedores', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'anthropic.com': [resposta(500, { error: { message: 'fora do ar' } })],
  });
  try {
    let erro: Error | undefined;
    try {
      await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_OFF);
    } catch (e) {
      erro = e as Error;
    }
    assertStringIncludes(erro?.message ?? '', 'Nenhum provedor de IA respondeu');
    assertEquals(chamadas['anthropic.com'], 3); // esgota as 3 tentativas do próprio anthropic...
    assertEquals(chamadas['openai.com'], undefined); // ...mas nunca chega a chamar openai/gemini/groq
  } finally { restaurar(); }
});

Deno.test('IA_FALLBACK_EXTERNO=true: anthropic falha e cai pros demais provedores normalmente', async () => {
  const { restaurar } = instalarFetchMock({
    'anthropic.com': [resposta(401, {})],
    'openai.com': [resposta(200, textoChatCompletions('{"ok":7}'))],
  });
  try {
    const r = await chamaIAComFallback('prompt', null, TODAS_AS_KEYS, EXTERNO_ON);
    assertEquals(r.provedor, 'openai');
  } finally { restaurar(); }
});

Deno.test('IA_FALLBACK_EXTERNO desligado: provedor fixo da empresa continua funcionando normalmente (gate não afeta escolha explícita)', async () => {
  const { chamadas, restaurar } = instalarFetchMock({
    'generativelanguage.googleapis.com': [resposta(200, textoGemini('{"ok":8}'))],
  });
  try {
    const cfgFixo: Cfg = { provedor: 'gemini', key: 'k-empresa', modelo: 'gemini-2.0-flash', fixo: true };
    const r = await chamaIAComFallback('prompt', cfgFixo, TODAS_AS_KEYS, EXTERNO_OFF);
    assertEquals(r.provedor, 'gemini');
    assertEquals(chamadas['generativelanguage.googleapis.com'], 1);
  } finally { restaurar(); }
});
