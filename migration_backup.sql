-- Backup diário automático (JSON no Storage, bucket privado "backups", últimos 30 dias).
-- Pré-requisito: function "backup-diario" implantada com --no-verify-jwt (usa o CRON_SECRET já existente).
-- Troque <PROJECT_REF> e <CRON_SECRET>. Roda todo dia às 02:00 de Brasília (05:00 UTC).

insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do update set public = false;
-- Sem policies em storage.objects para este bucket: só o service role (a function) acessa.

create extension if not exists pg_net;
select cron.unschedule('backup-diario') where exists (select 1 from cron.job where jobname = 'backup-diario');
select cron.schedule(
  'backup-diario',
  '0 5 * * *',
  $$ select net.http_post(
       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/backup-diario',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     ); $$
);
