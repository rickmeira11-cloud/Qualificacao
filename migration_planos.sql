-- Planos por acessos SIMULTÂNEOS: person = 1, enterprise = 5, custom = valor definido (em max_usuarios; vazio = sem limite).
-- Pode haver quantos e-mails cadastrados quiser; o limite vale para quem está usando ao mesmo tempo.

alter table public.empresas disable trigger empresas_guard_tg;  -- o guard bloqueia mudança de plano fora do painel
update public.empresas set plano = 'custom' where plano in ('interno', 'basico', 'profissional');
alter table public.empresas enable trigger empresas_guard_tg;
alter table public.empresas alter column plano set default 'person';
alter table public.empresas drop constraint if exists empresas_plano_chk;
alter table public.empresas add constraint empresas_plano_chk check (plano in ('person','enterprise','custom'));

create table if not exists public.sessoes_ativas (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid not null,
  device text not null,
  last_seen timestamptz not null default now(),
  primary key (empresa_id, user_id, device)
);
alter table public.sessoes_ativas enable row level security;  -- sem políticas: só as funções abaixo acessam

create or replace function public.limite_simultaneos(p_empresa uuid) returns int
language sql stable security definer set search_path = public as $$
  select case plano when 'person' then 1 when 'enterprise' then 5 else max_usuarios end
    from public.empresas where id = p_empresa
$$;

-- Abre/renova o assento de quem está usando. Erro 'limite_simultaneos' se todos os assentos estão ocupados.
create or replace function public.abrir_sessao(p_empresa uuid, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare v_lim int; v_n int;
begin
  if not exists (select 1 from public.minhas_empresas() x where x = p_empresa) then
    raise exception 'sem acesso a esta empresa' using errcode = '42501';
  end if;
  delete from public.sessoes_ativas where empresa_id = p_empresa and last_seen < now() - interval '3 minutes';
  update public.sessoes_ativas set last_seen = now() where empresa_id = p_empresa and user_id = auth.uid() and device = p_device;
  if found then return 'ok'; end if;
  v_lim := public.limite_simultaneos(p_empresa);
  select count(*) into v_n from public.sessoes_ativas where empresa_id = p_empresa;
  if v_lim is not null and v_n >= v_lim then raise exception 'limite_simultaneos' using errcode = 'P0001'; end if;
  insert into public.sessoes_ativas (empresa_id, user_id, device) values (p_empresa, auth.uid(), p_device);
  return 'ok';
end $$;

create or replace function public.fechar_sessao(p_empresa uuid, p_device text) returns void
language sql security definer set search_path = public as $$
  delete from public.sessoes_ativas where empresa_id = p_empresa and user_id = auth.uid() and device = p_device
$$;

-- Sem limite de cadastros: remove a checagem de usuários cadastrados.
create or replace function public.vincular_usuario(p_empresa uuid, p_email text, p_papel text default 'vendedor')
returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_user uuid;
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_papel not in ('gestor','vendedor') then raise exception 'papel inválido'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'usuario_inexistente' using errcode = 'P0002'; end if;
  insert into public.empresa_membros (empresa_id, user_id, papel, ativo) values (p_empresa, v_user, p_papel, true)
    on conflict (empresa_id, user_id) do update set papel = excluded.papel, ativo = true;
  return 'ok';
end $$;

create or replace function public.remover_membro(p_empresa uuid, p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.empresa_membros where empresa_id = p_empresa and user_id <> p_user and papel = 'gestor' and ativo) then
    raise exception 'ultimo_gestor' using errcode = 'P0001';
  end if;
  delete from public.empresa_membros where empresa_id = p_empresa and user_id = p_user;
  delete from public.sessoes_ativas where empresa_id = p_empresa and user_id = p_user;
  return 'ok';
end $$;

-- Lista do painel agora mostra cadastros, limite e quem está online
drop function if exists public.admin_listar_empresas();
create or replace function public.admin_listar_empresas()
returns table(id uuid, codigo text, nome text, logo_url text, plano text, status text, max_usuarios int,
              contrato_inicio date, contrato_fim date, valor_mensal numeric, obs text,
              membros bigint, leads bigint, online bigint, limite int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_plataforma_admin() then raise exception 'apenas administrador da plataforma' using errcode = '42501'; end if;
  return query
    select e.id, e.codigo, e.nome, e.logo_url, e.plano, e.status, e.max_usuarios, e.contrato_inicio, e.contrato_fim, e.valor_mensal, e.obs,
           (select count(*) from public.empresa_membros m where m.empresa_id = e.id and m.ativo),
           (select count(*) from public.leads l where l.empresa_id = e.id and l.deleted_at is null),
           (select count(*) from public.sessoes_ativas s where s.empresa_id = e.id and s.last_seen > now() - interval '3 minutes'),
           public.limite_simultaneos(e.id),
           e.created_at
      from public.empresas e order by e.nome;
end $$;

revoke all on function public.limite_simultaneos(uuid), public.abrir_sessao(uuid, text), public.fechar_sessao(uuid, text),
  public.remover_membro(uuid, uuid), public.admin_listar_empresas(), public.vincular_usuario(uuid, text, text) from public, anon;
grant execute on function public.limite_simultaneos(uuid), public.abrir_sessao(uuid, text), public.fechar_sessao(uuid, text),
  public.remover_membro(uuid, uuid), public.admin_listar_empresas(), public.vincular_usuario(uuid, text, text) to authenticated;
