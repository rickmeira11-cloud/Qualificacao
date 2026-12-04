// Edge Function: push diário no celular (Web Push) com os follow-ups do dia de cada usuário.
// Chamada por pg_cron (ver migration_push.sql) com o header x-cron-secret.
//
// Deploy:
//   supabase functions deploy push-diario --no-verify-jwt
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@empresa.com CRON_SECRET=...
// Chaves: npx web-push generate-vapid-keys

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET');
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY');
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY');
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@example.com';

Deno.serve(async (req) => {
  try {
    if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return new Response('forbidden', { status: 403 });
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) throw new Error('VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY não configurados.');
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const subsRes = await sb.from('push_subs').select('*');
    if (subsRes.error) throw new Error(subsRes.error.message);
    const subs = subsRes.data || [];
    if (!subs.length) return Response.json({ enviados: 0, motivo: 'sem inscrições' });

    const leadsRes = await sb.from('leads').select('vendedor,proxima_contato,created_at,tentativas').is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').limit(5000);
    if (leadsRes.error) throw new Error(leadsRes.error.message);
    const rows = leadsRes.data || [];
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // America/Sao_Paulo (UTC-3)

    // SLA (gestor): sem 1º contato há mais de 24h ou contato atrasado há mais de 2 dias (mesmas regras do app).
    const limAtraso = new Date(Date.parse(hoje + 'T00:00:00Z') - 2 * 86400e3).toISOString().slice(0, 10);
    const slaVencido = rows.filter((r: any) =>
      (!(Number(r.tentativas) > 0) && r.created_at && Date.now() - Date.parse(r.created_at) > 24 * 3600e3) ||
      (r.proxima_contato && r.proxima_contato < limAtraso)).length;

    const us = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
    const porId = new Map((us.data?.users || []).map((u) => [u.id, u]));
    const primeiro = (e: string) => { const f = (e.split('@')[0] || '').split(/[._\-+]+/)[0] || ''; return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : ''; };

    let enviados = 0, removidos = 0;
    for (const s of subs) {
      const u = porId.get(s.user_id);
      if (!u) continue;
      const gestor = (u.app_metadata as any)?.role === 'gestor';
      const meus = gestor ? rows : rows.filter((r) => (r.vendedor || '') === primeiro(u.email || ''));
      const atrasados = meus.filter((r) => r.proxima_contato && r.proxima_contato < hoje).length;
      const deHoje = meus.filter((r) => r.proxima_contato === hoje).length;
      const sla = gestor ? slaVencido : 0;
      if (!atrasados && !deHoje && !sla) continue;
      const partes = [];
      if (deHoje) partes.push(`${deHoje} para hoje`);
      if (atrasados) partes.push(`${atrasados} atrasado(s)`);
      if (sla) partes.push(`${sla} com SLA vencido`);
      const payload = JSON.stringify({ title: 'Follow-ups do dia', body: partes.join(' · ') + '. Toque para abrir.', url: '/#/hoje' });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        enviados++;
      } catch (e) {
        const code = (e as any)?.statusCode;
        if (code === 404 || code === 410) { await sb.from('push_subs').delete().eq('id', s.id); removidos++; }
        else console.error('push falhou', code);
      }
    }
    return Response.json({ enviados, removidos });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: String((e as Error).message || e) }, { status: 500 });
  }
});
