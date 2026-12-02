// Edge Function: resumo diário por e-mail para o gestor (via Resend).
// Chamada por pg_cron (ver migration_resumo_diario.sql) com o header x-cron-secret.
//
// Deploy:
//   supabase functions deploy resumo-diario --no-verify-jwt
//   supabase secrets set RESEND_API_KEY=... CRON_SECRET=... GESTOR_EMAIL=... [RESEND_FROM=...]
// Sem domínio verificado no Resend, use RESEND_FROM="onboarding@resend.dev" (padrão) e
// GESTOR_EMAIL igual ao e-mail da conta Resend.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const CRON_SECRET = Deno.env.get('CRON_SECRET');
const GESTOR_EMAIL = Deno.env.get('GESTOR_EMAIL');
const RESEND_FROM = Deno.env.get('RESEND_FROM') || 'Qualificação Systêxtil <onboarding@resend.dev>';
const APP_URL = Deno.env.get('APP_URL') || 'https://qualificacaosys.vercel.app';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fmtDay = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

Deno.serve(async (req) => {
  try {
    if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return new Response('forbidden', { status: 403 });
    if (!RESEND_API_KEY || !GESTOR_EMAIL) throw new Error('RESEND_API_KEY/GESTOR_EMAIL não configurados.');

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const res = await sb.from('leads').select('*').is('deleted_at', null)
      .not('status', 'in', '(Ganha,Perdida,Descartada)').limit(5000);
    if (res.error) throw new Error(res.error.message);
    const rows = res.data || [];

    const now = new Date();
    const hoje = new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10); // America/Sao_Paulo (UTC-3)
    const dias = (r: any) => Math.floor((now.getTime() - new Date(r.updated_at || r.created_at).getTime()) / 86400e3);

    const atrasados = rows.filter((r) => r.proxima_contato && r.proxima_contato < hoje);
    const deHoje = rows.filter((r) => r.proxima_contato === hoje);
    const semRetorno = rows.filter((r) => dias(r) >= 7);
    const riscos = rows.filter((r) => r.risco_motivo);
    const pend = rows.filter((r) => r.pendencia_interna);
    const valor = rows.reduce((a, r) => a + (Number(r.valor_oportunidade) || 0), 0);

    if (!atrasados.length && !deHoje.length && !semRetorno.length && !riscos.length && !pend.length) {
      return Response.json({ enviado: false, motivo: 'nada pendente' });
    }

    const lista = (titulo: string, itens: any[], txt: (r: any) => string) => itens.length
      ? `<h3 style="margin:18px 0 6px;color:#6E2E8E">${esc(titulo)} (${itens.length})</h3><ul style="margin:0;padding-left:18px">` +
        itens.slice(0, 15).map((r) => `<li><b>${esc(r.empresa || 'Sem nome')}</b> — ${esc(txt(r))}${r.vendedor ? ' · ' + esc(r.vendedor) : ''}</li>`).join('') +
        (itens.length > 15 ? `<li>… e mais ${itens.length - 15}</li>` : '') + '</ul>'
      : '';

    const html = `<div style="font-family:Arial,sans-serif;color:#1F1B24;max-width:640px">
      <h2 style="color:#6E2E8E;margin:0 0 4px">Resumo comercial do dia</h2>
      <p style="margin:0;color:#6B6670">${rows.length} fichas em aberto · ${esc(brl(valor))} em pipeline</p>
      ${lista('Contatos atrasados', atrasados, (r) => 'previsto para ' + fmtDay(r.proxima_contato))}
      ${lista('Contatos de hoje', deHoje, (r) => r.proximo_passo || 'contato agendado')}
      ${lista('Sem retorno há 7+ dias', semRetorno, (r) => dias(r) + ' dias')}
      ${lista('Riscos', riscos, (r) => r.risco_motivo)}
      ${lista('Pendências internas', pend, (r) => r.pendencia_interna)}
      <p style="margin-top:22px"><a href="${esc(APP_URL)}/#/comercial" style="background:#6E2E8E;color:#fff;padding:9px 16px;border-radius:8px;text-decoration:none">Abrir Dashboard Comercial</a></p>
    </div>`;

    const mail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: RESEND_FROM, to: [GESTOR_EMAIL], subject: `Resumo comercial — ${fmtDay(hoje)}`, html }),
    });
    if (!mail.ok) throw new Error('Resend: ' + mail.status + ' ' + (await mail.text()));
    return Response.json({ enviado: true });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: String((e as Error).message || e) }, { status: 500 });
  }
});
