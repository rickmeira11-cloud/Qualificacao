-- Migração: concorrente nas perdas + data de entrada na etapa (tempo parado).
-- Rodar no SQL editor do Supabase.

alter table leads add column if not exists concorrente text;
alter table leads add column if not exists etapa_desde timestamptz;

update leads set etapa_desde = coalesce(updated_at, created_at) where etapa is not null and etapa_desde is null;

create or replace function public.leads_set_etapa_desde() returns trigger
language plpgsql as $$
begin
  if new.etapa is null then
    new.etapa_desde := null;
  elsif tg_op = 'INSERT' or new.etapa is distinct from old.etapa or new.etapa_desde is null then
    new.etapa_desde := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_leads_etapa_desde on public.leads;
create trigger trg_leads_etapa_desde before insert or update on public.leads
  for each row execute function public.leads_set_etapa_desde();
