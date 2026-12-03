-- Push no celular: tabela de inscrições + agendamento do envio diário (seg-sex, 8h de Brasília = 11:00 UTC).
-- Pré-requisitos: function "push-diario" implantada com --no-verify-jwt e secrets definidos
-- (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET). Troque <PROJECT_REF> e <CRON_SECRET>.

create table if not exists public.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon;
grant select, insert, delete on public.push_subs to authenticated;

drop policy if exists push_subs_select on public.push_subs;
create policy push_subs_select on public.push_subs for select to authenticated using (user_id = auth.uid());
drop policy if exists push_subs_insert on public.push_subs;
create policy push_subs_insert on public.push_subs for insert to authenticated with check (user_id = auth.uid());
drop policy if exists push_subs_delete on public.push_subs;
create policy push_subs_delete on public.push_subs for delete to authenticated using (user_id = auth.uid());

create extension if not exists pg_net;
select cron.unschedule('push-diario') where exists (select 1 from cron.job where jobname = 'push-diario');
select cron.schedule(
  'push-diario',
  '0 11 * * 1-5',
  $$ select net.http_post(
       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/push-diario',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     ); $$
);
