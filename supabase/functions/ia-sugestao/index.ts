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
// IA_FALLBACK_EXTERNO=true: sem isso (padrão), a cascata automática NÃO passa de anthropic
// pros demais — se ele falhar, a chamada falha, sem mandar os dados do lead pra mais
// provedores. Com IA_FALLBACK_EXTERNO=true, a cascata completa (1-4 acima) entra em ação.
// Não afeta o provedor fixo da empresa nem IA_PROVEDOR (são escolha explícita).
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
// Isso vale pra qualquer provedor da cascata — por isso IA_FALLBACK_EXTERNO continua opt-in:
// controla quantos provedores recebem esses dados, não o que é enviado a cada um.
//
// Chamado pelo app via: sb.functions.invoke('ia-sugestao', { body: { leadId } })

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { type Provedor, type Cfg, MODELOS, ORDEM_FALLBACK, corta, chamaIAComFallback, fallbackExternoAtivo } from './ia-fallback.ts';

const KEYS: Record<Provedor, string | undefined> = {
  anthropic: Deno.env.get('ANTHROPIC_API_KEY'),
  openai: Deno.env.get('OPENAI_API_KEY'),
  gemini: Deno.env.get('GEMINI_API_KEY'),
  groq: Deno.env.get('GROQ_API_KEY'),
};
const ENV = { IA_FALLBACK_EXTERNO: Deno.env.get('IA_FALLBACK_EXTERNO') };

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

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
    const ordemDisponivel = fallbackExternoAtivo(ENV) ? ORDEM_FALLBACK : ORDEM_FALLBACK.slice(0, 1);
    if (!cfgFixo && !ordemDisponivel.some((p) => KEYS[p])) {
      const dica = fallbackExternoAtivo(ENV)
        ? 'defina ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY e/ou GROQ_API_KEY em Edge Functions > Secrets — a plataforma tenta nessa ordem automaticamente'
        : 'defina ANTHROPIC_API_KEY em Edge Functions > Secrets (ou IA_FALLBACK_EXTERNO=true pra liberar os demais provedores como fallback)';
      throw new Error('Nenhuma IA configurada (' + dica + '), ou uma IA própria em Equipe > Integrações.');
    }
    const { texto } = await chamaIAComFallback(prompt, cfgFixo, KEYS, ENV);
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
