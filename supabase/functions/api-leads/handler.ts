// Lógica da API pública do Mira (/v1). Sem dependências externas: o acesso ao banco entra por `repo`
// (ver repo.ts), o que permite testar tudo em memória (tests/api.test.mjs).

export const ETAPAS = ['Primeiro contato', 'Diagnóstico', 'Demonstração', 'Negociação', 'Proposta enviada', 'Aguardando assinatura'];
export const STATUS = ['Rascunho', 'Em andamento', 'Aguardando retorno cliente', 'Em nutrição', 'Ganha', 'Perdida', 'Descartada'];
export const FECHADOS = ['Perdida', 'Descartada'];
const TIPOS_CONTATO = ['Visita', 'Qualificação', 'Demonstração', 'Ligação', 'Reunião online', 'Outro'];
const FLUXOS = ['Inbound', 'Outbound'];
const GATILHOS = ['Expansão / crescimento', 'Troca de ERP', 'Sucessão', 'Dificuldade operacional', 'Fim de contrato ou licença', 'Nenhum por enquanto'];
export const EVENTOS = ['lead.criado', 'lead.classificacao_alterada', 'lead.status_alterado'];

// Espelho da classificação do app (src/01-config-login.js e src/03-ficha-score.js): notas 0-2 por critério.
export const CRITERIOS: Record<string, number> = { perfil: 2, complexidade: 2, dor: 3, momento: 2, decisor: 3, investimento: 3, maturidade: 2, porte: 3 };
export const CUT_A = 33, CUT_B = 23;
export const MAX_SCORE = Object.values(CRITERIOS).reduce((s, w) => s + 2 * w, 0);

export function classificar(crit: Record<string, number | null | undefined>, financeiro: boolean, aderencia: boolean) {
  let total = 0, naoAvaliados = 0;
  for (const c of Object.keys(CRITERIOS)) {
    const v = crit[c];
    if (v == null) naoAvaliados++; else total += v * CRITERIOS[c];
  }
  if (financeiro || aderencia) return { total, classificacao: 'C', classificacao_label: 'Desqualificado' };
  if (naoAvaliados > 0) return { total, classificacao: 'I', classificacao_label: 'Incompleta' };
  if (total >= CUT_A) return { total, classificacao: 'A', classificacao_label: 'Qualificado — prioridade' };
  if (total >= CUT_B) return { total, classificacao: 'B', classificacao_label: 'Em maturação' };
  return { total, classificacao: 'C', classificacao_label: 'Desqualificado' };
}

// Campos que a API aceita (nome externo = coluna). Outros campos são rejeitados com 422.
type Tipo = 'texto' | 'numero' | 'inteiro' | 'data' | 'hora' | 'bool' | 'json';
const CAMPOS: Record<string, { t: Tipo; enum?: string[]; max?: number }> = {
  empresa: { t: 'texto', max: 200 }, contato: { t: 'texto', max: 200 }, contato_email: { t: 'texto', max: 200 }, contato_telefone: { t: 'texto', max: 40 },
  cargo: { t: 'texto', max: 120 }, cidade: { t: 'texto', max: 120 }, uf: { t: 'texto', max: 2 }, cnpj: { t: 'texto', max: 18 }, canal: { t: 'texto', max: 80 },
  fluxo: { t: 'texto', enum: FLUXOS }, segmento: { t: 'texto', max: 120 }, erp: { t: 'texto', max: 120 }, concorrente: { t: 'texto', max: 120 },
  produto: { t: 'texto', max: 120 }, timeline: { t: 'texto', max: 120 }, faturamento_faixa: { t: 'texto', max: 60 }, num_usuarios: { t: 'inteiro' },
  obs: { t: 'texto', max: 4000 }, tags: { t: 'texto', max: 500 }, valor_oportunidade: { t: 'numero' },
  status: { t: 'texto', enum: STATUS }, etapa: { t: 'texto', enum: ETAPAS }, motivo_perda: { t: 'texto', max: 120 },
  proxima_contato: { t: 'data' }, proxima_tipo: { t: 'texto', enum: TIPOS_CONTATO }, proxima_hora: { t: 'hora' }, proximo_passo: { t: 'texto', max: 200 },
  gatilho: { t: 'texto', enum: GATILHOS }, consentimento: { t: 'texto', enum: ['concedido', 'negado'] }, consentimento_em: { t: 'data' }, consentimento_origem: { t: 'texto', max: 80 }, flag_financeiro: { t: 'bool' }, flag_aderencia: { t: 'bool' }, ids_externos: { t: 'json' },
};
const SO_CRIACAO = ['vendedor_email'];
const SAIDA = ['id', 'empresa', 'contato', 'contato_email', 'contato_telefone', 'cargo', 'cidade', 'uf', 'cnpj', 'canal', 'fluxo', 'segmento', 'erp', 'concorrente',
  'produto', 'timeline', 'faturamento_faixa', 'num_usuarios', 'obs', 'tags', 'valor_oportunidade', 'status', 'etapa', 'motivo_perda', 'proxima_contato',
  'proxima_tipo', 'proxima_hora', 'proximo_passo', 'gatilho', 'consentimento', 'consentimento_em', 'consentimento_origem', 'vendedor', 'total', 'classificacao', 'classificacao_label', 'flag_financeiro', 'flag_aderencia',
  'dores', 'ids_externos', 'created_at', 'updated_at'];
export const COLUNAS_CRITERIOS = Object.keys(CRITERIOS).map((c) => 'crit_' + c);

export interface Credencial { id: string; empresa_id: string; key_hash: string; limite_min: number; nome: string; ativo: boolean; revoked_at: string | null }
export interface Repo {
  achaCredencial(clientId: string): Promise<Credencial | null>;
  toca(credId: string): Promise<void>;
  conta(credId: string): Promise<{ hits: number; reset: string }>;
  lista(empresa: string, f: Filtros): Promise<{ rows: any[]; total: number }>;
  pega(empresa: string, id: string): Promise<any | null>;
  vendedor(empresa: string, email: string): Promise<{ id: string; nome: string } | null>;
  insere(empresa: string, row: any): Promise<any>;
  atualiza(empresa: string, id: string, patch: any): Promise<any | null>;
  webhooks(empresa: string): Promise<any[]>;
  criaWebhook(empresa: string, credId: string, url: string, eventos: string[], segredo: string): Promise<any>;
  apagaWebhook(empresa: string, id: string): Promise<boolean>;
  entregasPendentes(limite: number): Promise<any[]>;
  marcaEntrega(id: number, r: { ok: boolean; status: number | null; erro: string | null; tentativas: number; proxima: string | null }): Promise<void>;
}
export interface Filtros { status?: string[]; classificacao?: string[]; criadoDe?: string; criadoAte?: string; atualizadoDesde?: string; q?: string; pagina: number; porPagina: number }
export interface Deps { repo: Repo; cronSecret?: string; fetchFn?: typeof fetch; agora?: () => Date }

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export async function assina(segredo: string, texto: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
function iguais(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const rand = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)).buffer);

class ApiErro extends Error {
  status: number; code: string; details?: unknown; headers?: Record<string, string>;
  constructor(status: number, code: string, message: string, details?: unknown, headers?: Record<string, string>) { super(message); this.status = status; this.code = code; this.details = details; this.headers = headers; }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function credenciais(req: Request): { id: string; secret: string } | null {
  const h = req.headers.get('authorization') || '';
  if (/^basic /i.test(h)) {
    try { const [id, ...r] = atob(h.slice(6).trim()).split(':'); if (id && r.length) return { id, secret: r.join(':') }; } catch (_) { /* inválido */ }
    return null;
  }
  const id = req.headers.get('x-mira-client-id'), secret = req.headers.get('x-mira-client-secret');
  return id && secret ? { id, secret } : null;
}

function valida(corpo: any, permitidos: string[], criacao: boolean) {
  const erros: { campo: string; problema: string }[] = [], out: Record<string, unknown> = {};
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ApiErro(400, 'corpo_invalido', 'O corpo deve ser um objeto JSON.');
  for (const [k, v] of Object.entries(corpo)) {
    if (k === 'criterios' || k === 'vendedor_email') continue;
    const def = CAMPOS[k];
    if (!def || !permitidos.includes(k)) { erros.push({ campo: k, problema: 'campo desconhecido ou não editável' }); continue; }
    if (v === null || v === '') { out[k] = null; continue; }
    switch (def.t) {
      case 'texto': if (typeof v !== 'string') erros.push({ campo: k, problema: 'deve ser texto' }); else if (def.max && v.length > def.max) erros.push({ campo: k, problema: `máximo ${def.max} caracteres` }); else if (def.enum && !def.enum.includes(v)) erros.push({ campo: k, problema: 'valor inválido; use um de: ' + def.enum.join(', ') }); else out[k] = v.trim(); break;
      case 'numero': if (typeof v !== 'number' || !isFinite(v) || v < 0) erros.push({ campo: k, problema: 'deve ser número >= 0' }); else out[k] = v; break;
      case 'inteiro': if (!Number.isInteger(v) || (v as number) < 0) erros.push({ campo: k, problema: 'deve ser inteiro >= 0' }); else out[k] = v; break;
      case 'data': if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) erros.push({ campo: k, problema: 'use AAAA-MM-DD' }); else out[k] = v; break;
      case 'hora': if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) erros.push({ campo: k, problema: 'use HH:MM' }); else out[k] = v; break;
      case 'bool': if (typeof v !== 'boolean') erros.push({ campo: k, problema: 'deve ser true/false' }); else out[k] = v; break;
      case 'json': if (typeof v !== 'object' || Array.isArray(v)) erros.push({ campo: k, problema: 'deve ser um objeto' }); else out[k] = v; break;
    }
  }
  if (typeof out.uf === 'string') out.uf = out.uf.toUpperCase();
  if (typeof out.cnpj === 'string') { const d = out.cnpj.replace(/\D/g, ''); if (d.length !== 14) erros.push({ campo: 'cnpj', problema: 'deve ter 14 dígitos' }); else out.cnpj = d; }
  if (out.contato_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(out.contato_email))) erros.push({ campo: 'contato_email', problema: 'e-mail inválido' });
  const st = out.status as string | undefined;
  if (st && FECHADOS.includes(st) && !out.motivo_perda && criacao) erros.push({ campo: 'motivo_perda', problema: 'obrigatório quando status é Perdida ou Descartada' });
  if (corpo.criterios !== undefined) {
    const c = corpo.criterios;
    if (!c || typeof c !== 'object' || Array.isArray(c)) erros.push({ campo: 'criterios', problema: 'deve ser um objeto' });
    else for (const [k, v] of Object.entries(c)) {
      if (!(k in CRITERIOS)) erros.push({ campo: 'criterios.' + k, problema: 'critério desconhecido; use: ' + Object.keys(CRITERIOS).join(', ') });
      else if (v !== null && v !== 0 && v !== 1 && v !== 2) erros.push({ campo: 'criterios.' + k, problema: 'nota deve ser 0, 1, 2 ou null' });
      else out['crit_' + k] = v;
    }
  }
  if (erros.length) throw new ApiErro(422, 'validacao', 'Dados inválidos.', erros);
  return out;
}

function recalcula(base: any, mudanca: Record<string, unknown>) {
  const mixed = { ...base, ...mudanca } as any;
  const crit: Record<string, number | null> = {};
  for (const c of Object.keys(CRITERIOS)) crit[c] = mixed['crit_' + c] ?? null;
  return classificar(crit, !!mixed.flag_financeiro, !!mixed.flag_aderencia);
}

const saida = (r: any, detalhe = false) => {
  const o: Record<string, unknown> = {};
  for (const k of SAIDA) if (k in r) o[k] = r[k];
  if (detalhe) {
    const criterios: Record<string, number | null> = {};
    for (const c of Object.keys(CRITERIOS)) criterios[c] = r['crit_' + c] ?? null;
    o.criterios = criterios;
    o.pontuacao = { total: r.total ?? 0, maximo: MAX_SCORE, classificacao: r.classificacao ?? null, rotulo: r.classificacao_label ?? null, corte_a: CUT_A, corte_b: CUT_B };
  }
  return o;
};

const json = (status: number, corpo: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

function filtros(u: URL): Filtros {
  const lista = (k: string, ok: string[]) => {
    const v = u.searchParams.get(k); if (!v) return undefined;
    const itens = v.split(',').map((x) => x.trim()).filter(Boolean);
    const ruim = itens.filter((x) => !ok.includes(x));
    if (ruim.length) throw new ApiErro(400, 'parametro_invalido', `${k}: valor(es) inválido(s): ${ruim.join(', ')}. Use: ${ok.join(', ')}.`);
    return itens;
  };
  const dia = (k: string) => { const v = u.searchParams.get(k); if (!v) return undefined; if (isNaN(Date.parse(v))) throw new ApiErro(400, 'parametro_invalido', `${k}: use data ISO (AAAA-MM-DD).`); return v; };
  const num = (k: string, pad: number, min: number, max: number) => {
    const v = u.searchParams.get(k); if (v == null) return pad;
    const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new ApiErro(400, 'parametro_invalido', `${k}: inteiro entre ${min} e ${max}.`); return n;
  };
  const q = (u.searchParams.get('q') || '').replace(/[%,()*\\]/g, ' ').trim().slice(0, 80);
  return { status: lista('status', STATUS), classificacao: lista('classificacao', ['A', 'B', 'C', 'I']), criadoDe: dia('criado_de'), criadoAte: dia('criado_ate'),
    atualizadoDesde: dia('atualizado_desde'), q: q || undefined, pagina: num('pagina', 1, 1, 100000), porPagina: num('por_pagina', 25, 1, 100) };
}

export function makeHandler(deps: Deps) {
  const { repo } = deps, agora = deps.agora || (() => new Date()), fetchFn = deps.fetchFn || fetch;

  async function entregaWebhooks(limite = 50) {
    const itens = await repo.entregasPendentes(limite);
    let enviados = 0, falhas = 0;
    for (const e of itens) {
      const corpo = JSON.stringify(e.payload), ts = String(Math.floor(agora().getTime() / 1000));
      const sig = await assina(e.segredo, `${ts}.${corpo}`);
      let status: number | null = null, erro: string | null = null;
      try {
        const r = await fetchFn(e.url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mira-Webhooks/1', 'X-Mira-Event': e.evento, 'X-Mira-Delivery': String(e.id), 'X-Mira-Timestamp': ts, 'X-Mira-Signature': 'sha256=' + sig },
          body: corpo });
        status = r.status; if (!r.ok) erro = 'HTTP ' + r.status;
      } catch (x) { erro = String((x as Error).message || x).slice(0, 200); }
      const tentativas = e.tentativas + 1, ok = erro === null;
      const esperaMin = [1, 5, 15, 60, 240][Math.min(tentativas - 1, 4)];
      await repo.marcaEntrega(e.id, { ok, status, erro, tentativas, proxima: ok || tentativas >= 6 ? null : new Date(agora().getTime() + esperaMin * 60000).toISOString() });
      ok ? enviados++ : falhas++;
    }
    return { processadas: itens.length, enviadas: enviados, falhas };
  }

  return async function handle(req: Request): Promise<Response> {
    try {
      const u = new URL(req.url);
      const i = u.pathname.lastIndexOf('/v1/');   // a URL do Supabase já contém /functions/v1/; a rota da API é o último /v1/
      const rota = i >= 0 ? u.pathname.slice(i + 3).replace(/\/+$/, '') : (u.pathname.endsWith('/v1') ? '' : null);
      if (rota === null) throw new ApiErro(404, 'rota_inexistente', 'Use as rotas em /v1/. Veja docs/api/openapi.yaml.');
      const m = req.method;

      if (rota === '/_dispatch') {   // chamado pelo pg_cron (migration_api_webhooks_cron.sql)
        if (m !== 'POST') throw new ApiErro(405, 'metodo_nao_permitido', 'Use POST.');
        if (!deps.cronSecret || !iguais(req.headers.get('x-cron-secret') || '', deps.cronSecret)) throw new ApiErro(403, 'proibido', 'Acesso negado.');
        return json(200, await entregaWebhooks());
      }

      // Autenticação: client_id + client_secret (Basic ou cabeçalhos X-Mira-Client-Id / X-Mira-Client-Secret).
      const c = credenciais(req);
      if (!c) throw new ApiErro(401, 'nao_autenticado', 'Envie client_id e client_secret (Authorization: Basic ou X-Mira-Client-Id / X-Mira-Client-Secret).', undefined, { 'WWW-Authenticate': 'Basic realm="Mira API"' });
      const cred = await repo.achaCredencial(c.id);
      const hashEnviado = await sha256Hex(c.secret);
      if (!cred || !iguais(cred.key_hash, hashEnviado) || !cred.ativo || cred.revoked_at) throw new ApiErro(401, 'credencial_invalida', 'client_id ou client_secret inválidos, ou credencial revogada.');
      const empresa = cred.empresa_id;   // TODA consulta abaixo é presa a esta empresa

      const rl = await repo.conta(cred.id);
      const reset = Math.floor(new Date(rl.reset).getTime() / 1000) + 60;
      const rlh: Record<string, string> = { 'X-RateLimit-Limit': String(cred.limite_min), 'X-RateLimit-Remaining': String(Math.max(0, cred.limite_min - rl.hits)), 'X-RateLimit-Reset': String(reset) };
      if (rl.hits > cred.limite_min) throw new ApiErro(429, 'limite_excedido', `Limite de ${cred.limite_min} requisições por minuto excedido.`, undefined, { ...rlh, 'Retry-After': String(Math.max(1, reset - Math.floor(agora().getTime() / 1000))) });
      repo.toca(cred.id).catch(() => {});
      const resp = (status: number, corpo: unknown, extra: Record<string, string> = {}) => json(status, corpo, { ...rlh, ...extra });

      let mm: RegExpMatchArray | null;
      if (rota === '/leads' && m === 'GET') {
        const f = filtros(u), { rows, total } = await repo.lista(empresa, f);
        return resp(200, { data: rows.map((r) => saida(r)), meta: { pagina: f.pagina, por_pagina: f.porPagina, total, paginas: Math.max(1, Math.ceil(total / f.porPagina)) } });
      }
      if (rota === '/leads' && m === 'POST') {
        const corpo = await req.json().catch(() => { throw new ApiErro(400, 'json_invalido', 'Corpo não é um JSON válido.'); });
        const dados = valida(corpo, Object.keys(CAMPOS), true);
        if (!dados.empresa) throw new ApiErro(422, 'validacao', 'Dados inválidos.', [{ campo: 'empresa', problema: 'obrigatório' }]);
        const row: any = { ...dados, status: dados.status ?? 'Rascunho', ...recalcula({}, dados), vendedor: cred.nome, ids_externos: dados.ids_externos ?? {} };
        if (corpo.vendedor_email) {
          const v = await repo.vendedor(empresa, String(corpo.vendedor_email));
          if (!v) throw new ApiErro(422, 'validacao', 'Dados inválidos.', [{ campo: 'vendedor_email', problema: 'não é membro ativo desta empresa' }]);
          row.created_by = v.id; row.vendedor = v.nome;
        }
        const criado = await repo.insere(empresa, row);
        return resp(201, { data: saida(criado, true) }, { Location: `${u.pathname.replace(/\/leads$/, '')}/leads/${criado.id}` });
      }
      if ((mm = rota.match(/^\/leads\/([^/]+)$/))) {
        const id = mm[1];
        if (!UUID.test(id)) throw new ApiErro(404, 'nao_encontrado', 'Lead não encontrado.');
        if (m === 'GET') {
          const r = await repo.pega(empresa, id); if (!r) throw new ApiErro(404, 'nao_encontrado', 'Lead não encontrado.');
          return resp(200, { data: saida(r, true) });
        }
        if (m === 'PATCH') {
          const corpo = await req.json().catch(() => { throw new ApiErro(400, 'json_invalido', 'Corpo não é um JSON válido.'); });
          if (corpo && corpo.vendedor_email !== undefined) throw new ApiErro(422, 'validacao', 'Dados inválidos.', [{ campo: 'vendedor_email', problema: 'só na criação; reatribua pelo app' }]);
          const atual = await repo.pega(empresa, id); if (!atual) throw new ApiErro(404, 'nao_encontrado', 'Lead não encontrado.');
          const dados = valida(corpo, Object.keys(CAMPOS), false);
          if (!Object.keys(dados).length) throw new ApiErro(422, 'validacao', 'Nenhum campo para atualizar.');
          const st = (dados.status ?? atual.status) as string;
          if (FECHADOS.includes(st) && !(dados.motivo_perda ?? atual.motivo_perda)) throw new ApiErro(422, 'validacao', 'Dados inválidos.', [{ campo: 'motivo_perda', problema: 'obrigatório quando status é Perdida ou Descartada' }]);
          if (dados.ids_externos) dados.ids_externos = { ...(atual.ids_externos || {}), ...(dados.ids_externos as object) };
          const patch: any = { ...dados, updated_at: agora().toISOString() };
          if (Object.keys(dados).some((k) => k.startsWith('crit_') || k === 'flag_financeiro' || k === 'flag_aderencia')) Object.assign(patch, recalcula(atual, dados));
          const novo = await repo.atualiza(empresa, id, patch);
          if (!novo) throw new ApiErro(404, 'nao_encontrado', 'Lead não encontrado.');
          return resp(200, { data: saida(novo, true) });
        }
        throw new ApiErro(405, 'metodo_nao_permitido', 'Use GET ou PATCH.');
      }
      if (rota === '/webhooks' && m === 'GET') return resp(200, { data: (await repo.webhooks(empresa)).map(({ segredo: _s, ...w }) => w) });
      if (rota === '/webhooks' && m === 'POST') {
        const corpo = await req.json().catch(() => { throw new ApiErro(400, 'json_invalido', 'Corpo não é um JSON válido.'); });
        const erros: { campo: string; problema: string }[] = [];
        let url: URL | null = null; try { url = new URL(String(corpo?.url || '')); } catch (_) { /* inválida */ }
        if (!url || url.protocol !== 'https:') erros.push({ campo: 'url', problema: 'obrigatória e deve ser https://' });
        else if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/.test(url.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(url.hostname) || url.hostname.endsWith('.internal') || url.hostname.endsWith('.local')) erros.push({ campo: 'url', problema: 'endereço interno não permitido' });
        const eventos = corpo?.eventos ?? EVENTOS;
        if (!Array.isArray(eventos) || !eventos.length || eventos.some((e: string) => !EVENTOS.includes(e))) erros.push({ campo: 'eventos', problema: 'use uma lista com: ' + EVENTOS.join(', ') });
        if (erros.length) throw new ApiErro(422, 'validacao', 'Dados inválidos.', erros);
        const segredo = 'whsec_' + rand(24);
        const w = await repo.criaWebhook(empresa, cred.id, url!.toString(), eventos, segredo);
        return resp(201, { data: { ...w, segredo } });   // o segredo só aparece aqui
      }
      if ((mm = rota.match(/^\/webhooks\/([^/]+)$/)) && m === 'DELETE') {
        if (!UUID.test(mm[1]) || !(await repo.apagaWebhook(empresa, mm[1]))) throw new ApiErro(404, 'nao_encontrado', 'Webhook não encontrado.');
        return new Response(null, { status: 204, headers: rlh });
      }
      if (['/leads', '/webhooks'].includes(rota) || /^\/(leads|webhooks)\/[^/]+$/.test(rota)) throw new ApiErro(405, 'metodo_nao_permitido', 'Método não permitido nesta rota.');
      throw new ApiErro(404, 'rota_inexistente', 'Rota inexistente. Veja docs/api/openapi.yaml.');
    } catch (e) {
      if (e instanceof ApiErro) return json(e.status, { error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } }, e.headers || {});
      console.error(e);
      return json(500, { error: { code: 'erro_interno', message: 'Erro interno. Tente novamente.' } });
    }
  };
}
