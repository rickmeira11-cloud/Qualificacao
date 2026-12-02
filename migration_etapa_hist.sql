-- Migração: histórico de tempo por etapa (para "Tempo médio por etapa").
-- Rodar no SQL editor do Supabase. Passa a registrar a partir de agora.

do $$
declare t text;
begin
  select format_type(a.atttypid, a.atttypmod) into t
    from pg_attribute a where a.attrelid = 'public.leads'::regclass and a.attname = 'id';
  execute format('create table if not exists public.lead_etapa_hist (
    id bigint generated always as identity primary key,
    lead_id %s not null references public.leads(id) on delete cascade,
    etapa text not null,
    dias numeric not null,
    created_at timestamptz not null default now()
  )', t);
end $$;

alter table public.lead_etapa_hist enable row level security;
revoke all on public.lead_etapa_hist from anon;
grant select on public.lead_etapa_hist to authenticated;

drop policy if exists etapa_hist_select on public.lead_etapa_hist;
create policy etapa_hist_select on public.lead_etapa_hist for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_etapa_hist.lead_id));

create or replace function public.leads_log_etapa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.etapa is not null and old.etapa_desde is not null and new.etapa is distinct from old.etapa then
    insert into public.lead_etapa_hist(lead_id, etapa, dias)
    values (old.id, old.etapa, round(extract(epoch from (now() - old.etapa_desde)) / 86400.0, 1));
  end if;
  return new;
end $$;

drop trigger if exists trg_leads_log_etapa on public.leads;
create trigger trg_leads_log_etapa after update on public.leads
  for each row execute function public.leads_log_etapa();
