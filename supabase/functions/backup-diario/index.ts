// Edge Function: backup diário das tabelas do app em JSON no Storage (bucket privado "backups").
// Chamada por pg_cron (ver migration_backup.sql) com o header x-cron-secret. Mantém os últimos 30 dias.
//
// Deploy:
//   supabase functions deploy backup-diario --no-verify-jwt
//   (usa o secret CRON_SECRET que já existe)

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET');
const TABELAS = ['empresas', 'empresa_membros', 'lista_opcoes', 'leads', 'lead_contatos', 'lead_etapa_hist', 'lead_audit', 'lead_arquivos', 'metas', 'config_comercial'];
const RETENCAO_DIAS = 30;

Deno.serve(async (req) => {
  try {
    if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return new Response('forbidden', { status: 403 });
    const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const dados: Record<string, unknown[]> = {};
    const contagem: Record<string, number> = {};
    for (const t of TABELAS) {
      const linhas: unknown[] = [];
      for (let ini = 0; ; ini += 1000) {
        const r = await sb.from(t).select('*').range(ini, ini + 999);
        if (r.error) { if (/does not exist|schema cache/i.test(r.error.message)) break; throw new Error(t + ': ' + r.error.message); }
        linhas.push(...(r.data || []));
        if (!r.data || r.data.length < 1000) break;
      }
      dados[t] = linhas; contagem[t] = linhas.length;
    }
    const agora = new Date();
    const dia = new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10); // America/Sao_Paulo
    const corpo = JSON.stringify({ geradoEm: agora.toISOString(), contagem, dados });
    const up = await sb.storage.from('backups').upload(dia + '.json', new Blob([corpo], { type: 'application/json' }), { upsert: true, contentType: 'application/json' });
    if (up.error) throw new Error('upload: ' + up.error.message);

    // Retenção: apaga arquivos mais antigos que RETENCAO_DIAS.
    const lista = await sb.storage.from('backups').list('', { limit: 1000 });
    const corte = new Date(agora.getTime() - RETENCAO_DIAS * 86400e3).toISOString().slice(0, 10);
    const velhos = (lista.data || []).map((f) => f.name).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) && n.slice(0, 10) < corte);
    if (velhos.length) await sb.storage.from('backups').remove(velhos);
    return Response.json({ arquivo: dia + '.json', bytes: corpo.length, contagem, removidos: velhos.length });
  } catch (e) {
    return new Response(String((e as Error).message || e), { status: 500 });
  }
});
