-- Agenda o envio dos webhooks da API (a cada minuto) chamando a Edge Function api-leads.
-- Pré-requisitos: pg_cron e pg_net habilitadas; function "api-leads" implantada com --no-verify-jwt;
-- secret CRON_SECRET definido. Troque <PROJECT_REF> e <CRON_SECRET> (mesmo valor do secret) antes de rodar.

create extension if not exists pg_net;

select cron.unschedule('api-webhooks') where exists (select 1 from cron.job where jobname = 'api-webhooks');

select cron.schedule(
  'api-webhooks',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/api-leads/v1/_dispatch',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb,
       timeout_milliseconds := 30000
     ); $$
);
