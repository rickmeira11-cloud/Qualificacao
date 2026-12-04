-- MULTIEMPRESA (fase 1): cada empresa-cliente enxerga só os próprios dados.
-- Aditivo e reversível: não remove políticas existentes; acrescenta uma política RESTRITIVA de isolamento por empresa.
-- Antes de rodar, troque o e-mail do administrador da plataforma na seção 7.

begin;

-- 1. Empresas, membros e administradores da plataforma -----------------------------------------
create table if not exists public.empresas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z0-9-]{2,40}$'),
  nome text not null,
  logo_url text,
  plano text not null default 'basico',
  status text not null default 'ativa' check (status in ('ativa','suspensa','cancelada')),
  max_usuarios int,
  contrato_inicio date,
  contrato_fim date,
  valor_mensal numeric(12,2),
  obs text,
  created_at timestamptz not null default now()
);
create table if not exists public.empresa_membros (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid not null,
  papel text not null default 'vendedor' check (papel in ('gestor','vendedor')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (empresa_id, user_id)
);
create table if not exists public.plataforma_admins (user_id uuid primary key);
alter table public.empresas enable row level security;
alter table public.empresa_membros enable row level security;
alter table public.plataforma_admins enable row level security;

-- 2. Funções auxiliares ----------------------------------------------------------------------
create or replace function public.minhas_empresas() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.empresa_id from public.empresa_membros m join public.empresas e on e.id = m.empresa_id
   where m.user_id = auth.uid() and m.ativo and e.status = 'ativa'
$$;
create or replace function public.is_plataforma_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plataforma_admins where user_id = auth.uid())
$$;
-- Entrar numa empresa pelo código: devolve os dados da empresa e o papel do usuário (ou erro).
create or replace function public.entrar_empresa(p_codigo text)
returns table(id uuid, codigo text, nome text, logo_url text, papel text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
    select e.id, e.codigo, e.nome, e.logo_url, m.papel
      from public.empresas e join public.empresa_membros m on m.empresa_id = e.id
     where e.codigo = lower(btrim(p_codigo)) and e.status = 'ativa' and m.user_id = auth.uid() and m.ativo;
  if not found then raise exception 'sem acesso a esta empresa' using errcode = '42501'; end if;
end $$;

-- 3. Empresa inicial (dados atuais) e membros -------------------------------------------------
insert into public.empresas (codigo, nome, plano) values ('systextil', 'Systêxtil', 'interno') on conflict (codigo) do nothing;
insert into public.empresa_membros (empresa_id, user_id, papel)
select (select id from public.empresas where codigo = 'systextil'), u.id,
       case when u.raw_app_meta_data->>'role' = 'gestor' then 'gestor' else 'vendedor' end
  from auth.users u
on conflict do nothing;

-- 4. empresa_id nas tabelas de dados ---------------------------------------------------------
do $$
declare t text; v_emp uuid := (select id from public.empresas where codigo = 'systextil');
begin
  foreach t in array array['leads','lead_contatos','lead_etapa_hist','lead_audit','lead_arquivos','lista_opcoes','metas','config_comercial'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists empresa_id uuid references public.empresas(id)', t);
      execute format('alter table public.%I disable trigger user', t);  -- não toca updated_at nem gera auditoria
      execute format('update public.%I set empresa_id = %L where empresa_id is null', t, v_emp);
      execute format('alter table public.%I enable trigger user', t);
      execute format('alter table public.%I alter column empresa_id set not null', t);
      execute format('create index if not exists %I on public.%I (empresa_id)', t || '_emp_idx', t);
    end if;
  end loop;
end $$;

-- chaves primárias que misturariam empresas
alter table public.metas drop constraint if exists metas_pkey;
alter table public.metas add primary key (empresa_id, vendedor, mes);
alter table public.config_comercial drop constraint if exists config_comercial_pkey;
alter table public.config_comercial add primary key (empresa_id, key);
drop index if exists public.lista_opcoes_uq;
create unique index if not exists lista_opcoes_uq on public.lista_opcoes (empresa_id, tipo, lower(btrim(valor)));

-- 5. Preenchimento automático do empresa_id --------------------------------------------------
create or replace function public.set_empresa_id() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; e uuid;
begin
  if new.empresa_id is not null then return new; end if;
  if tg_table_name in ('lead_contatos','lead_etapa_hist','lead_audit','lead_arquivos') then
    select l.empresa_id into e from public.leads l where l.id = new.lead_id;
    new.empresa_id := e; return new;
  end if;
  select count(*), (array_agg(x))[1] into n, e from public.minhas_empresas() x;
  if n = 1 then new.empresa_id := e; return new; end if;
  raise exception 'empresa não informada' using errcode = '23502';
end $$;
do $$
declare t text;
begin
  foreach t in array array['leads','lead_contatos','lead_etapa_hist','lead_audit','lead_arquivos','lista_opcoes','metas','config_comercial'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists set_empresa_id_tg on public.%I', t);
      execute format('create trigger set_empresa_id_tg before insert on public.%I for each row execute function public.set_empresa_id()', t);
    end if;
  end loop;
end $$;

-- 6. Isolamento (política RESTRITIVA: soma-se às políticas existentes) ---------------------------
do $$
declare t text;
begin
  foreach t in array array['leads','lead_contatos','lead_etapa_hist','lead_audit','lead_arquivos','lista_opcoes','metas','config_comercial'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists tenant_iso on public.%I', t);
      execute format('create policy tenant_iso on public.%I as restrictive for all to authenticated using (empresa_id in (select public.minhas_empresas())) with check (empresa_id in (select public.minhas_empresas()))', t);
    end if;
  end loop;
end $$;

-- empresas/membros: cada um vê as suas; admin da plataforma vê e altera tudo
drop policy if exists empresas_sel on public.empresas;
create policy empresas_sel on public.empresas for select to authenticated
  using (id in (select public.minhas_empresas()) or public.is_plataforma_admin());
drop policy if exists empresas_upd_gestor on public.empresas;
create policy empresas_upd_gestor on public.empresas for update to authenticated
  using (public.is_plataforma_admin() or exists (select 1 from public.empresa_membros m where m.empresa_id = id and m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo))
  with check (public.is_plataforma_admin() or exists (select 1 from public.empresa_membros m where m.empresa_id = id and m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo));
drop policy if exists empresas_adm on public.empresas;
create policy empresas_adm on public.empresas for all to authenticated using (public.is_plataforma_admin()) with check (public.is_plataforma_admin());
drop policy if exists membros_sel on public.empresa_membros;
create policy membros_sel on public.empresa_membros for select to authenticated
  using (user_id = auth.uid() or empresa_id in (select public.minhas_empresas()) or public.is_plataforma_admin());
drop policy if exists membros_adm on public.empresa_membros;
create policy membros_adm on public.empresa_membros for all to authenticated using (public.is_plataforma_admin()) with check (public.is_plataforma_admin());
drop policy if exists padm_sel on public.plataforma_admins;
create policy padm_sel on public.plataforma_admins for select to authenticated using (user_id = auth.uid());

-- gestor só altera dados financeiros/contrato? Não: colunas de contrato são mexidas só pelo admin da plataforma.
create or replace function public.empresas_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plataforma_admin() then
    new.codigo := old.codigo; new.plano := old.plano; new.status := old.status; new.max_usuarios := old.max_usuarios;
    new.contrato_inicio := old.contrato_inicio; new.contrato_fim := old.contrato_fim; new.valor_mensal := old.valor_mensal; new.obs := old.obs;
  end if;
  return new;
end $$;
drop trigger if exists empresas_guard_tg on public.empresas;
create trigger empresas_guard_tg before update on public.empresas for each row execute function public.empresas_guard();

-- 7. Administrador da plataforma (TROQUE O E-MAIL) --------------------------------------------
insert into public.plataforma_admins (user_id)
select id from auth.users where lower(email) = lower('TROQUE_PELO_SEU_EMAIL') on conflict do nothing;

-- 8. Funções do gestor passam a respeitar a empresa --------------------------------------------
create or replace function public.listar_vendedores()
returns table(id uuid, email text, nome text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_gestor() then raise exception 'apenas gestor' using errcode = '42501'; end if;
  return query
    select distinct u.id, u.email::text,
           initcap(lower((regexp_split_to_array(split_part(u.email::text, '@', 1), '[._+-]+'))[1]))
      from auth.users u join public.empresa_membros m on m.user_id = u.id
     where u.email is not null and m.ativo and m.empresa_id in (select public.minhas_empresas())
     order by 3;
end $$;
create or replace function public.reatribuir_leads(p_ids uuid[], p_user uuid)
returns integer
language plpgsql security definer set search_path = public, auth as $$
declare v_nome text; v_n integer;
begin
  if not public.is_gestor() then raise exception 'apenas gestor' using errcode = '42501'; end if;
  select initcap(lower((regexp_split_to_array(split_part(u.email::text, '@', 1), '[._+-]+'))[1]))
    into v_nome from auth.users u where u.id = p_user;
  if v_nome is null then raise exception 'usuário inválido'; end if;
  update public.leads l
     set created_by = p_user, vendedor = v_nome, updated_by = auth.uid(), updated_at = now()
   where l.id = any(p_ids) and l.deleted_at is null
     and l.empresa_id in (select public.minhas_empresas())
     and exists (select 1 from public.empresa_membros m where m.empresa_id = l.empresa_id and m.user_id = p_user and m.ativo);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 9. Logos das empresas (bucket público para leitura; envio só pelo gestor da própria empresa) ------
insert into storage.buckets (id, name, public) values ('logos', 'logos', true) on conflict (id) do update set public = true;
drop policy if exists logos_insert on storage.objects;
create policy logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and exists (select 1 from public.empresa_membros m where m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo and m.empresa_id::text = (storage.foldername(name))[1]));
drop policy if exists logos_update on storage.objects;
create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and exists (select 1 from public.empresa_membros m where m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo and m.empresa_id::text = (storage.foldername(name))[1]));

revoke all on function public.minhas_empresas(), public.is_plataforma_admin(), public.entrar_empresa(text) from public, anon;
grant execute on function public.minhas_empresas(), public.is_plataforma_admin(), public.entrar_empresa(text) to authenticated;
grant select, update on public.empresas to authenticated;
grant select on public.empresa_membros, public.plataforma_admins to authenticated;

commit;

-- Conferência
select e.codigo, e.nome, (select count(*) from public.empresa_membros m where m.empresa_id = e.id) membros,
       (select count(*) from public.leads l where l.empresa_id = e.id) leads,
       (select count(*) from public.plataforma_admins) admins
  from public.empresas e;
