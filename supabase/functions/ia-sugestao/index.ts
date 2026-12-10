// Edge Function: sugere a próxima ação comercial de um lead usando IA (Anthropic).
// A chave fica como secret (ANTHROPIC_API_KEY) — nunca no navegador.
//
// Deploy: Dashboard > Edge Functions > Create a new function > "ia-sugestao" > colar este código > Deploy
// (Verify JWT LIGADO). Depois, em Edge Functions > Secrets, adicionar ANTHROPIC_API_KEY.
// Opcional: IA_MODELO (padrão claude-haiku-5-5).
//
// Privacidade: só vão para a IA dados comerciais do lead (segmento, etapa, pontuação, dores, observações,
// últimos contatos). NÃO vão CNPJ, e-mail, telefone nem nome do contato.
//
// Chamado pelo app via: sb.functions.invoke('ia-sugestao', { body: { leadId } })

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const MODELO = Deno.env.get('IA_MODELO') || 'claude-haiku-5-5';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const corta = (s: unknown, n: number) => String(s ?? '').slice(0, n);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (!ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY não configurada (Edge Functions > Secrets).');
    if (!SUPABASE_URL || !ANON_KEY) throw new Error('Configuração do Supabase ausente.');
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Não autenticado.');
    const { leadId } = await req.json();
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

    const prompt = `Você é um coach de vendas B2B de software de gestão (ERP). Com base nos dados do lead abaixo, sugira A PRÓXIMA AÇÃO comercial.
Responda SOMENTE com um JSON válido, sem texto fora dele, neste formato:
{"acao":"frase curta e objetiva (máx. 120 caracteres) para o campo Próximo passo","motivo":"por que essa ação, em 1-2 frases","prazo_dias":número inteiro de dias úteis até o próximo contato (1 a 14),"mensagem":"rascunho curto de mensagem para o contato (WhatsApp), sem inventar fatos, sem nome do contato, ou string vazia se não fizer sentido"}
Regras: não invente dados que não estão abaixo; se faltarem informações importantes, a ação deve ser coletá-las; seja específico, em português do Brasil.

Dados do lead:
${JSON.stringify(dados)}`;

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODELO, max_tokens: 700, messages: [{ role: 'user', content: prompt }] }),
    });
    const out = await r.json();
    if (!r.ok) throw new Error('IA indisponível: ' + corta(out?.error?.message || r.status, 200));
    const texto: string = (out.content || []).map((p: any) => p.text || '').join('');
    const m = texto.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Resposta da IA fora do formato esperado.');
    const s = JSON.parse(m[0]);
    const prazo = Math.min(14, Math.max(1, Math.round(Number(s.prazo_dias) || 3)));
    return json({ sugestao: { acao: corta(s.acao, 200), motivo: corta(s.motivo, 400), prazo_dias: prazo, mensagem: corta(s.mensagem, 600) } });
  } catch (e) {
    return json({ error: (e as Error).message || 'Erro' }, 400);
  }
});
