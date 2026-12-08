// Acesso ao banco (service role). TODA consulta de leads/webhooks é presa a empresa_id: a service role ignora o RLS,
// então este arquivo é a barreira de isolamento entre empresas.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import type { Repo, Filtros } from './handler.ts';

export function makeRepo(url: string, serviceKey: string): Repo {
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
  return {
    async achaCredencial(clientId) {
      const r = await sb.from('api_keys').select('id,empresa_id,key_hash,limite_min,nome,ativo,revoked_at').eq('client_id', clientId).maybeSingle();
      falha(r.error); return r.data;
    },
    async toca(id) { await sb.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', id); },
    async conta(id) {
      const r = await sb.rpc('api_hit', { p_key: id }); falha(r.error);
      const x = Array.isArray(r.data) ? r.data[0] : r.data; return { hits: x.hits, reset: x.janela_ini };
    },
    async lista(empresa, f: Filtros) {
      let q = sb.from('leads').select('*', { count: 'exact' }).eq('empresa_id', empresa).is('deleted_at', null);
      if (f.status) q = q.in('status', f.status);
      if (f.classificacao) q = q.in('classificacao', f.classificacao);
      if (f.criadoDe) q = q.gte('created_at', f.criadoDe);
      if (f.criadoAte) q = q.lt('created_at', new Date(Date.parse(f.criadoAte) + 86400000).toISOString());
      if (f.atualizadoDesde) q = q.gte('updated_at', f.atualizadoDesde);
      if (f.q) q = q.or(`empresa.ilike.%${f.q}%,contato.ilike.%${f.q}%`);
      const ini = (f.pagina - 1) * f.porPagina;
      const r = await q.order('created_at', { ascending: false }).range(ini, ini + f.porPagina - 1);
      falha(r.error); return { rows: r.data || [], total: r.count || 0 };
    },
    async pega(empresa, id) {
      const r = await sb.from('leads').select('*').eq('empresa_id', empresa).eq('id', id).is('deleted_at', null).maybeSingle();
      falha(r.error); return r.data;
    },
    async vendedor(empresa, email) {
      const r = await sb.rpc('api_resolver_vendedor', { p_empresa: empresa, p_email: email }); falha(r.error);
      const x = Array.isArray(r.data) ? r.data[0] : r.data; return x ? { id: x.id, nome: x.nome } : null;
    },
    async insere(empresa, row) {
      const r = await sb.from('leads').insert({ ...row, empresa_id: empresa }).select('*').single(); falha(r.error); return r.data;
    },
    async atualiza(empresa, id, patch) {
      const r = await sb.from('leads').update(patch).eq('empresa_id', empresa).eq('id', id).is('deleted_at', null).select('*').maybeSingle();
      falha(r.error); return r.data;
    },
    async webhooks(empresa) {
      const r = await sb.from('api_webhooks').select('id,url,eventos,ativo,created_at').eq('empresa_id', empresa).order('created_at'); falha(r.error); return r.data || [];
    },
    async criaWebhook(empresa, credId, url, eventos, segredo) {
      const r = await sb.from('api_webhooks').insert({ empresa_id: empresa, api_key_id: credId, url, eventos, segredo }).select('id,url,eventos,ativo,created_at').single();
      falha(r.error); return r.data;
    },
    async apagaWebhook(empresa, id) {
      const r = await sb.from('api_webhooks').delete().eq('empresa_id', empresa).eq('id', id).select('id'); falha(r.error); return (r.data || []).length > 0;
    },
    async entregasPendentes(limite) {
      const r = await sb.from('api_webhook_entregas').select('id,evento,payload,tentativas,api_webhooks!inner(url,segredo,ativo)')
        .is('entregue_em', null).lt('tentativas', 6).lte('proxima_tentativa', new Date().toISOString()).eq('api_webhooks.ativo', true)
        .order('id').limit(limite);
      falha(r.error);
      return (r.data || []).map((e: any) => ({ id: e.id, evento: e.evento, payload: e.payload, tentativas: e.tentativas, url: e.api_webhooks.url, segredo: e.api_webhooks.segredo }));
    },
    async marcaEntrega(id, r) {
      await sb.from('api_webhook_entregas').update({
        tentativas: r.tentativas, ultimo_status: r.status, ultimo_erro: r.erro,
        entregue_em: r.ok ? new Date().toISOString() : null,
        proxima_tentativa: r.proxima ?? new Date(Date.now() + 365 * 86400000).toISOString(),
      }).eq('id', id);
    },
  };
}
