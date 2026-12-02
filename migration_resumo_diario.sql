-- Agenda o resumo diário (seg-sex, 8h de Brasília = 11:00 UTC) chamando a Edge Function.
-- Pré-requisitos: extensões pg_cron e pg_net habilitadas; function "resumo-diario" implantada
-- com --no-verify-jwt; secrets definidos (RESEND_API_KEY, CRON_SECRET, GESTOR_EMAIL).
-- Troque <PROJECT_REF> e <CRON_SECRET> (o mesmo valor do secret da function) antes de rodar.

create extension if not exists pg_net;

select cron.unschedule('resumo-diario') where exists (select 1 from cron.job where jobname = 'resumo-diario');

select cron.schedule(
  'resumo-diario',
  '0 11 * * 1-5',
  $$ select net.http_post(
       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/resumo-diario',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     ); $$
);
