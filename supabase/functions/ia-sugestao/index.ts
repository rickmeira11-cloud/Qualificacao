// Edge Function: sugere a próxima ação comercial de um lead usando IA.
// Provedores (a chave fica como secret — nunca no navegador).
//
// Fallback automático da plataforma (quando a empresa não escolheu um provedor fixo em
// Equipe > Integrações, e IA_PROVEDOR não foi definido): tenta, nesta ordem, o primeiro
// provedor com chave configurada e, se ele falhar (erro temporário, limite de requisições
// ou indisponibilidade) mesmo após as tentativas com espera crescente, cai para o próximo:
//   1) ANTHROPIC_API_KEY -> Anthropic (pago)        modelo padrão: claude-haiku-5-5
//   2) OPENAI_API_KEY    -> OpenAI (pago)            modelo padrão: gpt-4.1
//      (OpenAI não tinha integração nesta função antes; gpt-4.1 é o modelo de chat
//      "flagship" de uso geral da OpenAI no momento em que isto foi escrito — troque
//      IA_MODELO/MODELOS.openai abaixo se preferir outro.)
//   3) GEMINI_API_KEY    -> Google Gemini (tem plano gratuito com limite de uso)  modelo padrão: gemini-2.0-flash
//   4) GROQ_API_KEY       -> Groq (último recurso)    modelo: escolhido dinamicamente (ver modeloGroq)
//      (Groq só entra aqui se 1-3 falharem todas; por padrão de qualidade de texto ele
//      continua fora da frente da cascata. Para usá-lo como provedor PRINCIPAL de uma
//      empresa específica, continue usando IA_PROVEDOR=groq ou a escolha em Equipe > Integrações,
//      que ignora esta ordem e chama só o Groq.)
//
// IA_PROVEDOR (anthropic | openai | gemini | groq): força um único provedor (sem cascata),
// só com novas tentativas em caso de erro temporário. IA_MODELO: troca o modelo desse provedor forçado.
// Por empresa: o gestor pode escolher provedor/modelo (e chave própria) em Equipe > Integrações (tabela empresa_ia).
// 'padrao' usa a cascata da plataforma acima. Requer a migration migration_empresa_ia.sql
// (+ migration_empresa_ia_openai.sql para liberar 'openai' como opção).
//
// Confiabilidade: cada chamada tem timeout (20s), até 3 tentativas com espera exponencial +
// jitter em erro temporário (5xx, timeout, falha de rede) e respeita o cabeçalho Retry-After
// quando o provedor retorna 429 (limite de requisições). Erros de configuração/chave (4xx que
// não seja 429) não são repetidos — nesses casos a cascata já pula direto para o próximo provedor.
//
// Deploy: Dashboard > Edge Functions > Create a new function > "ia-sugestao" > colar este código > Deploy
// (Verify JWT LIGADO). Depois, em Edge Functions > Secrets, adicionar a(s) chave(s) do(s) provedor(es) escolhido(s).
//
// Privacidade: só vão para a IA dados comerciais do lead (segmento, etapa, pontuação, dores, observações,
// últimos contatos). NÃO vão CNPJ, e-mail, telefone nem nome do contato.
//
// Chamado pelo app via: sb.functions.invoke('ia-sugestao', { body: { leadId } })

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

type Provedor = 'anthropic' | 'openai' | 'gemini' | 'groq';

const KEYS: Record<Provedor, string | undefined> = {
  anthropic: Deno.env.get('ANTHROPIC_API_KEY'),
  openai: Deno.env.get('OPENAI_API_KEY'),
  gemini: Deno.env.get('GEMINI_API_KEY'),
  groq: Deno.env.get('GROQ_API_KEY'),
};
const MODELOS: Record<Provedor, string> = {
  anthropic: 'claude-haiku-5-5',
  openai: 'gpt-4.1',
  gemini: 'gemini-2.0-flash',
  groq: 'llama-3.3-70b-versatile',
};
// Ordem da cascata automática da plataforma (ver comentário no topo do arquivo).
// Groq entra como último recurso (só se anthropic/openai/gemini falharem todas as tentativas).
const ORDEM_FALLBACK: Provedor[] = ['anthropic', 'openai', 'gemini', 'groq'];

const TIMEOUT_MS = 20_000;
const MAX_TENTATIVAS = 3; // por provedor

class ErroIA extends Error {
  retryable: boolean;
  esperaMs?: number;
  constructor(msg: string, retryable: boolean, esperaMs?: number) {
    super(msg);
    this.retryable = retryable;
    this.esperaMs = esperaMs;
  }
}

function dormir(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchComTimeout(url: string, opts: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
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

function lerRetryAfterMs(r: Response): number | undefined {
  const ra = r.headers.get('retry-after');
  if (!ra) return undefined;
  const segs = Number(ra);
  if (Number.isFinite(segs)) return Math.max(0, segs * 1000);
  const t = new Date(ra).getTime();
  return Number.isFinite(t) ? Math.max(0, t - Date.now()) : undefined;
}

// Classifica a resposta de erro de um provedor: 429 e 5xx são temporários (repetir/cair para o
// próximo provedor); os demais 4xx (chave inválida, requisição malformada etc.) não são repetidos.
function classificaErro(r: Response, msg: unknown): ErroIA {
  const texto = corta(msg ?? r.status, 200);
  if (r.status === 429) return new ErroIA('limite de requisições da IA atingido: ' + texto, true, lerRetryAfterMs(r));
  if (r.status >= 500) return new ErroIA('IA indisponível (' + r.status + '): ' + texto, true);
  return new ErroIA('IA retornou erro (' + r.status + '): ' + texto, false);
}

// Groq troca/desativa modelos com frequência: sem IA_MODELO definido, escolhe o primeiro disponível da lista preferida
// (consulta /models da própria conta); se nenhum da lista existir, usa qualquer modelo de chat.
async function modeloGroq(key: string, escolhido: string, fixo: boolean): Promise<string> {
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

type Cfg = { provedor: Provedor; key: string; modelo: string; fixo: boolean };

async function chamaGemini(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.modelo)}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1500, temperature: 0.2 } }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return (o.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
}

async function chamaGroq(prompt: string, cfg: Cfg): Promise<string> {
  const modelo = await modeloGroq(cfg.key, cfg.modelo, cfg.fixo);
  const r = await fetchComTimeout('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: modelo, max_tokens: 1500, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return o.choices?.[0]?.message?.content || '';
}

async function chamaOpenAI(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: cfg.modelo, max_tokens: 1500, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return o.choices?.[0]?.message?.content || '';
}

async function chamaAnthropic(prompt: string, cfg: Cfg): Promise<string> {
  const r = await fetchComTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: cfg.modelo, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw classificaErro(r, o?.error?.message);
  return (o.content || []).map((p: any) => p.text || '').join('');
}

async function chamaProvedor(prompt: string, cfg: Cfg): Promise<string> {
  if (cfg.provedor === 'gemini') return chamaGemini(prompt, cfg);
  if (cfg.provedor === 'groq') return chamaGroq(prompt, cfg);
  if (cfg.provedor === 'openai') return chamaOpenAI(prompt, cfg);
  return chamaAnthropic(prompt, cfg);
}

// Tenta um único provedor até MAX_TENTATIVAS vezes, com espera exponencial + jitter entre
// tentativas (ou o Retry-After do provedor, quando informado), só para erros temporários.
async function chamaComRetry(prompt: string, cfg: Cfg): Promise<string> {
  let ultimoErro: Error = new Error('erro desconhecido ao chamar a IA');
  for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
    try {
      return await chamaProvedor(prompt, cfg);
    } catch (e) {
      ultimoErro = e as Error;
      const retryable = e instanceof ErroIA ? e.retryable : true; // falha inesperada: vale repetir
      if (!retryable || tentativa === MAX_TENTATIVAS - 1) break;
      const espera = (e instanceof ErroIA && e.esperaMs) || Math.min(8_000, 400 * 2 ** tentativa) + Math.round(Math.random() * 250);
      await dormir(espera);
    }
  }
  throw ultimoErro;
}

// Orquestra a chamada: se a empresa (ou IA_PROVEDOR) fixou um provedor, só repete nele.
// Caso contrário, percorre ORDEM_FALLBACK e cai para o próximo provedor configurado quando
// o anterior esgota as tentativas.
async function chamaIAComFallback(prompt: string, cfgFixo: Cfg | null): Promise<{ texto: string; provedor: string }> {
  if (cfgFixo) return { texto: await chamaComRetry(prompt, cfgFixo), provedor: cfgFixo.provedor };
  const erros: string[] = [];
  for (const provedor of ORDEM_FALLBACK) {
    const key = KEYS[provedor];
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

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const corta = (s: unknown, n: number) => String(s ?? '').slice(0, n);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (!SUPABASE_URL || !ANON_KEY) throw new Error('Configuração do Supabase ausente.');
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Não autenticado.');
    const body = await req.json();
    const leadId = body.leadId, modoMsg = body.modo === 'mensagem', modoResumo = body.modo === 'resumo';
    if (!leadId) throw new Error('leadId é obrigatório.');

    // O lead é lido COM O LOGIN de quem chamou: o RLS decide se pode ver.
    const sb = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
    const l = await sb.from('leads').select('*').eq('id', leadId).is('deleted_at', null).single();
    if (l.error || !l.data) throw new Error('Lead não encontrado.');
    const lead = l.data;
    const c = await sb.from('lead_contatos').select('texto,created_at').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(5);
    const contatos = (c.data || []).map((x: any) => `${String(x.created_at).slice(0, 10)}: ${corta(x.texto, 300)}`);

    const hoje = new Date().toISOString().slice(0, 10);
    const dados = {
      hoje,
      segmento: lead.segmento, produto: lead.produto, canal: lead.canal, cargo_do_contato: lead.cargo,
      status: lead.status, etapa: lead.etapa, classificacao: lead.classificacao_label || lead.classificacao, pontuacao: lead.total,
      valor_oportunidade: lead.valor_oportunidade, tentativas_de_contato: lead.tentativas,
      proximo_contato_agendado: lead.proxima_contato, proximo_passo_atual: lead.proximo_passo,
      concorrencia: lead.concorrencia, erp_atual: lead.erp, prazo_de_compra: lead.timeline,
      gatilho_de_compra: lead.gatilho, pendencia_interna: lead.pendencia_interna, risco: lead.risco_motivo,
      observacoes: corta(lead.obs, 800), ultimos_contatos: contatos,
    };

    const assina = [corta(body.vendedor, 60), corta(body.marca, 60)].filter(Boolean).join(', da ');
    const promptMsg = `Você é um SDR/vendedor B2B de software de gestão (ERP) escrevendo uma mensagem de WhatsApp para um contato de um lead.
Escreva UMA mensagem curta (3 a 5 linhas, tom profissional e cordial, português do Brasil), coerente com a etapa e o histórico abaixo, com um único próximo passo claro (pergunta ou convite com prazo).
Regras: comece com "Olá!" (o nome do contato será inserido depois); não invente fatos, valores, prazos ou condições que não estão nos dados; não use emojis em excesso; ${assina ? 'assine com "' + assina + '"' : 'não assine'}; sem markdown.
Objetivo/etapa da mensagem: ${corta(body.etapa, 60) || lead.etapa || 'geral'}.
Responda SOMENTE com um JSON válido: {"mensagem":"texto"}

Dados do lead:
${JSON.stringify(dados)}`;
    const promptResumo = `Você é um assistente de vendas B2B. Resuma o lead abaixo para o vendedor ler em 10 segundos antes de ligar.
Responda SOMENTE com um JSON válido: {"resumo":["3 a 4 tópicos curtos (máx. 110 caracteres cada) com o que mais importa: quem é o lead, situação atual/etapa, dores ou gatilho de compra, último contato"],"atencao":"1 frase sobre o principal risco ou pendência, ou string vazia se não houver"}
Regras: use SOMENTE os dados abaixo, não invente nada; se faltar informação relevante, diga isso em um dos tópicos; português do Brasil; não use aspas duplas nem quebras de linha dentro dos textos.

Dados do lead:
${JSON.stringify(dados)}`;
    const prompt = modoResumo ? promptResumo : modoMsg ? promptMsg : `Você é um coach de vendas B2B de software de gestão (ERP). Com base nos dados do lead abaixo, sugira A PRÓXIMA AÇÃO comercial.
Responda SOMENTE com um JSON válido, sem texto fora dele, neste formato:
{"acao":"frase curta e objetiva (máx. 120 caracteres) para o campo Próximo passo","motivo":"por que essa ação, em 1-2 frases","prazo_dias":número inteiro de dias úteis até o próximo contato (1 a 14),"mensagem":"rascunho curto de mensagem para o contato (WhatsApp), sem inventar fatos, sem nome do contato, ou string vazia se não fizer sentido"}
Regras: não invente dados que não estão abaixo; se faltarem informações importantes, a ação deve ser coletá-las; seja específico, em português do Brasil.

Dados do lead:
${JSON.stringify(dados)}`;

    // Configuração da empresa (escolhida pelo gestor) ou de IA_PROVEDOR: fixa um único provedor,
    // sem cascata (só novas tentativas no mesmo provedor). 'padrao'/nada = cascata automática.
    const provedorForcado = (Deno.env.get('IA_PROVEDOR') || '').toLowerCase() as Provedor | '';
    let cfgFixo: Cfg | null = (provedorForcado && KEYS[provedorForcado])
      ? { provedor: provedorForcado, key: KEYS[provedorForcado]!, modelo: Deno.env.get('IA_MODELO') || MODELOS[provedorForcado], fixo: !!Deno.env.get('IA_MODELO') }
      : null;
    if (SERVICE_ROLE_KEY && lead.empresa_id) {
      const adm = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const ec = await adm.from('empresa_ia').select('provedor,modelo,api_key').eq('empresa_id', lead.empresa_id).maybeSingle();
      const e = ec.data;
      if (e && e.provedor && e.provedor !== 'padrao') {
        const prov = e.provedor as Provedor;
        const key = e.api_key || KEYS[prov];
        if (!key) throw new Error('A IA escolhida pela empresa (' + e.provedor + ') está sem chave. Informe a chave em Equipe > Integrações ou escolha o padrão da plataforma.');
        cfgFixo = { provedor: prov, key, modelo: e.modelo || MODELOS[prov], fixo: !!e.modelo };
      }
    }
    if (!cfgFixo && !ORDEM_FALLBACK.some((p) => KEYS[p])) {
      throw new Error('Nenhuma IA configurada (defina ANTHROPIC_API_KEY, OPENAI_API_KEY e/ou GEMINI_API_KEY em Edge Functions > Secrets — a plataforma tenta nessa ordem automaticamente —, ou uma IA própria em Equipe > Integrações).');
    }
    const { texto } = await chamaIAComFallback(prompt, cfgFixo);
    const m = texto.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Resposta da IA fora do formato esperado.');
    const s = JSON.parse(m[0]);
    if (modoResumo) {
      const itens = (Array.isArray(s.resumo) ? s.resumo : []).map((x: unknown) => corta(x, 160)).filter(Boolean).slice(0, 5);
      if (!itens.length) throw new Error('A IA não retornou o resumo.');
      return json({ resumo: itens, atencao: corta(s.atencao, 240) });
    }
    if (modoMsg) { if (!s.mensagem) throw new Error('A IA não retornou a mensagem.'); return json({ mensagem: corta(s.mensagem, 900) }); }
    const prazo = Math.min(14, Math.max(1, Math.round(Number(s.prazo_dias) || 3)));
    return json({ sugestao: { acao: corta(s.acao, 200), motivo: corta(s.motivo, 400), prazo_dias: prazo, mensagem: corta(s.mensagem, 600) } });
  } catch (e) {
    return json({ error: (e as Error).message || 'Erro' }, 400);
  }
});
