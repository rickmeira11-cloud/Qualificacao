// Lógica de chamada a provedores de IA com timeout, retry e fallback em cadeia —
// extraída de index.ts para ser testável sem subir o Deno.serve nem depender do Supabase
// (ver ia-fallback.test.ts e .claude/skills/verify/SKILL.md).
//
// Nada aqui faz I/O com o Supabase; só HTTP para os provedores de IA via `fetch` global,
// o que permite testar substituindo `globalThis.fetch` por um mock nos testes.

export type Provedor = 'anthropic' | 'openai' | 'gemini' | 'groq';

export const MODELOS: Record<Provedor, string> = {
  anthropic: 'claude-haiku-5-5',
  openai: 'gpt-4.1',
  gemini: 'gemini-2.0-flash',
  groq: 'llama-3.3-70b-versatile',
};

// Ordem da cascata automática da plataforma (quando a empresa não fixou um provedor).
// Groq entra como último recurso — só se anthropic/openai/gemini falharem todas as tentativas.
export const ORDEM_FALLBACK: Provedor[] = ['anthropic', 'openai', 'gemini', 'groq'];

// PRIVACIDADE: anthropic é o provedor padrão da plataforma desde sempre (dados do lead já
// vão pra ele por padrão). Os demais (openai, gemini, groq) só entram na cascata automática
// se IA_FALLBACK_EXTERNO=true — sem isso, falha no anthropic não propaga os dados do lead
// pra mais provedores, e a chamada simplesmente falha. Não afeta o provedor fixo escolhido
// pela empresa (cfgFixo) nem o cenário de IA_PROVEDOR forçado: ali a escolha já é explícita.
export function fallbackExternoAtivo(env: Record<string, string | undefined>): boolean {
  return String(env.IA_FALLBACK_EXTERNO || '').trim().toLowerCase() === 'true';
}

export const TIMEOUT_MS = 20_000;
export const MAX_TENTATIVAS = 3; // por provedor

export class ErroIA extends Error {
  retryable: boolean;
  esperaMs?: number;
  constructor(msg: string, retryable: boolean, esperaMs?: number) {
    super(msg);
    this.retryable = retryable;
    this.esperaMs = esperaMs;
  }
}

export function corta(s: unknown, n: number): string {
  return String(s ?? '').slice(0, n);
}

export function dormir(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchComTimeout(url: string, opts: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new ErroIA('tempo limite da IA excedido', true);
    throw new ErroIA('falha de rede ao chamar a IA: ' + corta((e as Error).message, 150), true);
  } finally {
    clearTimeout(t);
  }
}

export function lerRetryAfterMs(r: Response): number | undefined {
  const ra = r.headers.get('retry-after');
  if (!ra) return undefined;
  const segs = Number(ra);
  if (Number.isFinite(segs)) return Math.max(0, segs * 1000);
  const t = new Date(ra).getTime();
  return Number.isFinite(t) ? Math.max(0, t - Date.now()) : undefined;
}

// Classifica a resposta de erro de um provedor: 429 e 5xx são temporários (repetir/cair para o
// próximo provedor); os demais 4xx (chave inválida, requisição malformada etc.) não são repetidos.
export function classificaErro(r: Response, msg: unknown): ErroIA {
  const texto = corta(msg ?? r.status, 200);
  if (r.status === 429) return new ErroIA('limite de requisições da IA atingido: ' + texto, true, lerRetryAfterMs(r));
  if (r.status >= 500) return new ErroIA('IA indisponível (' + r.status + '): ' + texto, true);
  return new ErroIA('IA retornou erro (' + r.status + '): ' + texto, false);
}

// Groq troca/desativa modelos com frequência: sem IA_MODELO definido, escolhe o primeiro disponível da lista preferida
// (consulta /models da própria conta); se nenhum da lista existir, usa qualquer modelo de chat.
export async function modeloGroq(key: string, escolhido: string, fixo: boolean): Promise<string> {
  if (fixo) return escolhido;
  try {
    const r = await fetchComTimeout('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } }, 8_000);
    const o = await r.json();
    const ids: string[] = (o.data || []).map((m: any) => m.id);
    const pref = ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3-32b'];
    const achou = pref.find((p) => ids.includes(p));
    if (achou) return achou;
    const chat = ids.find((i) => !/whisper|guard|tts|orpheus|playai|prompt/i.test(i));
    if (chat) return chat;
  } catch (_) { /* usa o padrão */ }
  return escolhido;
}

export type Cfg = { provedor: Provedor; key: string; modelo: string; fixo: boolean };

export async function chamaGemini(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.modelo)}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1500, temperature: 0.2 } }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return (o.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
}

export async function chamaGroq(prompt: string, cfg: Cfg): Promise<string> {
  const modelo = await modeloGroq(cfg.key, cfg.modelo, cfg.fixo);
  const r = await fetchComTimeout('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: modelo, max_tokens: 1500, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return o.choices?.[0]?.message?.content || '';
}

export async function chamaOpenAI(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: cfg.modelo, max_tokens: 1500, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return o.choices?.[0]?.message?.content || '';
}

export async function chamaAnthropic(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: cfg.modelo, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return (o.content || []).map((p: any) => p.text || '').join('');
}

export async function chamaProvedor(prompt: string, cfg: Cfg): Promise<string> {
  if (cfg.provedor === 'gemini') return chamaGemini(prompt, cfg);
  if (cfg.provedor === 'groq') return chamaGroq(prompt, cfg);
  if (cfg.provedor === 'openai') return chamaOpenAI(prompt, cfg);
  return chamaAnthropic(prompt, cfg);
}

// Tenta um único provedor até MAX_TENTATIVAS vezes, com espera exponencial + jitter entre
// tentativas (ou o Retry-After do provedor, quando informado), só para erros temporários.
export async function chamaComRetry(prompt: string, cfg: Cfg): Promise<string> {
  let ultimoErro: Error = new Error('erro desconhecido ao chamar a IA');
  for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
    try {
      return await chamaProvedor(prompt, cfg);
    } catch (e) {
      ultimoErro = e as Error;
      const retryable = e instanceof ErroIA ? e.retryable : true; // falha inesperada: vale repetir
      if (!retryable || tentativa === MAX_TENTATIVAS - 1) break;
      // Bug real pego pelo teste de verify: "e.esperaMs || backoff" tratava Retry-After: 0
      // (válido — "tente de novo imediatamente") como ausente e caía no backoff exponencial.
      const esperaDoProvedor = e instanceof ErroIA ? e.esperaMs : undefined;
      const espera = esperaDoProvedor !== undefined ? esperaDoProvedor : Math.min(8_000, 400 * 2 ** tentativa) + Math.round(Math.random() * 250);
      await dormir(espera);
    }
  }
  throw ultimoErro;
}

// Orquestra a chamada: se a empresa (ou IA_PROVEDOR) fixou um provedor, só repete nele
// (ignora IA_FALLBACK_EXTERNO — é uma escolha explícita, não a cascata automática).
// Caso contrário, percorre a cascata automática e cai para o próximo provedor configurado
// quando o anterior esgota as tentativas — mas só passa de anthropic pros demais provedores
// (openai, gemini, groq) se IA_FALLBACK_EXTERNO=true (ver fallbackExternoAtivo acima).
export async function chamaIAComFallback(
  prompt: string,
  cfgFixo: Cfg | null,
  keys: Record<Provedor, string | undefined>,
  env: Record<string, string | undefined>,
): Promise<{ texto: string; provedor: string }> {
  if (cfgFixo) return { texto: await chamaComRetry(prompt, cfgFixo), provedor: cfgFixo.provedor };
  const ordem = fallbackExternoAtivo(env) ? ORDEM_FALLBACK : ORDEM_FALLBACK.slice(0, 1);
  const erros: string[] = [];
  for (const provedor of ordem) {
    const key = keys[provedor];
    if (!key) continue;
    try {
      const texto = await chamaComRetry(prompt, { provedor, key, modelo: MODELOS[provedor], fixo: false });
      return { texto, provedor };
    } catch (e) {
      erros.push(provedor + ': ' + (e as Error).message);
    }
  }
  throw new Error('Nenhum provedor de IA respondeu. ' + (erros.join(' | ') || 'Nenhuma chave configurada.'));
}
