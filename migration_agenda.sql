-- Agenda (tipo/horário do próximo contato) e Inbound/Outbound por lead.
alter table public.leads add column if not exists proxima_tipo text;
alter table public.leads add column if not exists proxima_hora text;
alter table public.leads add column if not exists fluxo text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leads_fluxo_chk') then
    alter table public.leads add constraint leads_fluxo_chk check (fluxo is null or fluxo in ('Inbound','Outbound'));
  end if;
end $$;
