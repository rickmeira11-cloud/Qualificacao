-- Registro de alterações de configuração (Equipe, Critérios, Segmentos, Integrações, Metas).
-- Alterações em fichas já são registradas em lead_audit.
create table if not exists public.log_atividade (
  id bigserial primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tela text not null check (tela in ('equipe','criterios','segmentos','api','metas')),
  acao text not null check (char_length(acao) between 1 and 200),
  user_id uuid default auth.uid(),
  user_email text,
  created_at timestamptz not null default now()
);
create index if not exists log_atividade_idx on public.log_atividade (empresa_id, tela, created_at desc);

create or replace function public.log_atividade_preenche() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  select u.email::text into new.user_email from auth.users u where u.id = auth.uid();
  return new;
end $$;
drop trigger if exists log_atividade_pre on public.log_atividade;
create trigger log_atividade_pre before insert on public.log_atividade for each row execute function public.log_atividade_preenche();

drop trigger if exists set_empresa_id_tg on public.log_atividade;
create trigger set_empresa_id_tg before insert on public.log_atividade for each row execute function public.set_empresa_id();

alter table public.log_atividade enable row level security;
revoke all on public.log_atividade from anon;
grant select, insert on public.log_atividade to authenticated;
grant usage, select on sequence public.log_atividade_id_seq to authenticated;

drop policy if exists log_select on public.log_atividade;
create policy log_select on public.log_atividade for select to authenticated using (true);
drop policy if exists log_insert on public.log_atividade;
create policy log_insert on public.log_atividade for insert to authenticated with check (true);
drop policy if exists tenant_iso on public.log_atividade;
create policy tenant_iso on public.log_atividade as restrictive for all to authenticated
  using (empresa_id in (select public.minhas_empresas())) with check (empresa_id in (select public.minhas_empresas()));
