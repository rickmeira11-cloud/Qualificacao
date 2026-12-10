// Edge Function: sugere a próxima ação comercial de um lead usando IA.
// Provedores (a chave fica como secret — nunca no navegador). Usa o primeiro configurado, nesta ordem,
// ou o definido em IA_PROVEDOR (gemini | groq | anthropic):
//   GEMINI_API_KEY    -> Google Gemini (tem plano gratuito com limite de uso)   modelo padrão: gemini-2.0-flash
//   GROQ_API_KEY      -> Groq (tem plano gratuito com limite de uso)             modelo padrão: llama-3.3-70b-versatile
//   ANTHROPIC_API_KEY -> Anthropic (pago)                                        modelo padrão: claude-haiku-5-5
// Opcional: IA_MODELO para trocar o modelo do provedor escolhido.
// Por empresa: o gestor pode escolher provedor/modelo (e chave própria) em Equipe > Integrações (tabela empresa_ia).
// 'padrao' usa a configuração da plataforma acima. Requer a migration migration_empresa_ia.sql.
//
// Deploy: Dashboard > Edge Functions > Create a new function > "ia-sugestao" > colar este código > Deploy
// (Verify JWT LIGADO). Depois, em Edge Functions > Secrets, adicionar a chave do provedor escolhido.
//
// Privacidade: só vão para a IA dados comerciais do lead (segmento, etapa, pontuação, dores, observações,
// últimos contatos). NÃO vão CNPJ, e-mail, telefone nem nome do contato.
//
// Chamado pelo app via: sb.functions.invoke('ia-sugestao', { body: { leadId } })

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const KEYS: Record<string, string | undefined> = {
  gemini: Deno.env.get('GEMINI_API_KEY'), groq: Deno.env.get('GROQ_API_KEY'), anthropic: Deno.env.get('ANTHROPIC_API_KEY'),
};
const MODELOS: Record<string, string> = { gemini: 'gemini-2.0-flash', groq: 'llama-3.3-70b-versatile', anthropic: 'claude-haiku-5-5' };
const PROVEDOR = (() => {
  const p = (Deno.env.get('IA_PROVEDOR') || '').toLowerCase();
  if (p && KEYS[p]) return p;
  return ['gemini', 'groq', 'anthropic'].find((k) => KEYS[k]) || '';
})();
const MODELO = Deno.env.get('IA_MODELO') || MODELOS[PROVEDOR] || '';

// Groq troca/desativa modelos com frequência: sem IA_MODELO definido, escolhe o primeiro disponível da lista preferida
// (consulta /models da própria conta); se nenhum da lista existir, usa qualquer modelo de chat.
async function modeloGroq(key: string, escolhido: string, fixo: boolean): Promise<string> {
  if (fixo) return escolhido;
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } });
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

type Cfg = { provedor: string; key: string; modelo: string; fixo: boolean };
async function chamaIA(prompt: string, cfg: Cfg): Promise<string> {
  const { provedor, key, modelo: MODELO } = cfg;
  if (provedor === 'gemini') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELO)}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1500, temperature: 0.2 } }),
    });
    const o = await r.json();
    if (!r.ok) throw new Error('IA indisponível: ' + corta(o?.error?.message || r.status, 200));
    return (o.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
  }
  if (provedor === 'groq') {
    const modelo = await modeloGroq(key, MODELO, cfg.fixo);
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelo, max_tokens: 1500, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
    });
    const o = await r.json();
    if (!r.ok) throw new Error('IA indisponível: ' + corta(o?.error?.message || r.status, 200));
    return o.choices?.[0]?.message?.content || '';
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODELO, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }),
  });
  const o = await r.json();
  if (!r.ok) throw new Error('IA indisponível: ' + corta(o?.error?.message || r.status, 200));
  return (o.content || []).map((p: any) => p.text || '').join('');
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

    // Configuração da empresa (escolhida pelo gestor); 'padrao' = IA da plataforma.
    let cfg: Cfg | null = PROVEDOR ? { provedor: PROVEDOR, key: KEYS[PROVEDOR]!, modelo: MODELO, fixo: !!Deno.env.get('IA_MODELO') } : null;
    if (SERVICE_ROLE_KEY && lead.empresa_id) {
      const adm = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const ec = await adm.from('empresa_ia').select('provedor,modelo,api_key').eq('empresa_id', lead.empresa_id).maybeSingle();
      const e = ec.data;
      if (e && e.provedor && e.provedor !== 'padrao') {
        const key = e.api_key || KEYS[e.provedor];
        if (!key) throw new Error('A IA escolhida pela empresa (' + e.provedor + ') está sem chave. Informe a chave em Equipe > Integrações ou escolha o padrão da plataforma.');
        cfg = { provedor: e.provedor, key, modelo: e.modelo || MODELOS[e.provedor], fixo: !!e.modelo };
      }
    }
    if (!cfg) throw new Error('Nenhuma IA configurada (defina GEMINI_API_KEY, GROQ_API_KEY ou ANTHROPIC_API_KEY em Edge Functions > Secrets, ou uma IA própria em Equipe > Integrações).');
    const texto = await chamaIA(prompt, cfg);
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
