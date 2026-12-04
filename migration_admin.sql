-- Painel de administração: listar empresas com contagens e gerir acessos (vínculos usuário-empresa).
-- Permissão: administrador da plataforma (qualquer empresa) ou gestor da própria empresa (só equipe).

create or replace function public.pode_gerir_empresa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_plataforma_admin() or exists (
    select 1 from public.empresa_membros m
     where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo)
$$;

create or replace function public.admin_listar_empresas()
returns table(id uuid, codigo text, nome text, logo_url text, plano text, status text, max_usuarios int,
              contrato_inicio date, contrato_fim date, valor_mensal numeric, obs text,
              membros bigint, leads bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_plataforma_admin() then raise exception 'apenas administrador da plataforma' using errcode = '42501'; end if;
  return query
    select e.id, e.codigo, e.nome, e.logo_url, e.plano, e.status, e.max_usuarios, e.contrato_inicio, e.contrato_fim, e.valor_mensal, e.obs,
           (select count(*) from public.empresa_membros m where m.empresa_id = e.id and m.ativo),
           (select count(*) from public.leads l where l.empresa_id = e.id and l.deleted_at is null),
           e.created_at
      from public.empresas e order by e.nome;
end $$;

create or replace function public.membros_empresa(p_empresa uuid)
returns table(user_id uuid, email text, papel text, ativo boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  return query
    select m.user_id, u.email::text, m.papel, m.ativo
      from public.empresa_membros m join auth.users u on u.id = m.user_id
     where m.empresa_id = p_empresa order by u.email;
end $$;

create or replace function public.vincular_usuario(p_empresa uuid, p_email text, p_papel text default 'vendedor')
returns text
language plpgsql security definer set search_path = public, auth as $$
declare v_user uuid; v_max int; v_n int;
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_papel not in ('gestor','vendedor') then raise exception 'papel inválido'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'usuario_inexistente' using errcode = 'P0002'; end if;
  select max_usuarios into v_max from public.empresas where id = p_empresa;
  select count(*) into v_n from public.empresa_membros where empresa_id = p_empresa and ativo and user_id <> v_user;
  if v_max is not null and v_n >= v_max then raise exception 'limite_usuarios' using errcode = 'P0001'; end if;
  insert into public.empresa_membros (empresa_id, user_id, papel, ativo) values (p_empresa, v_user, p_papel, true)
    on conflict (empresa_id, user_id) do update set papel = excluded.papel, ativo = true;
  return 'ok';
end $$;

create or replace function public.set_membro(p_empresa uuid, p_user uuid, p_papel text, p_ativo boolean)
returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_papel not in ('gestor','vendedor') then raise exception 'papel inválido'; end if;
  -- não deixar a empresa sem gestor ativo
  if (p_papel <> 'gestor' or not p_ativo) and not exists (
       select 1 from public.empresa_membros where empresa_id = p_empresa and user_id <> p_user and papel = 'gestor' and ativo) then
    raise exception 'ultimo_gestor' using errcode = 'P0001';
  end if;
  update public.empresa_membros set papel = p_papel, ativo = p_ativo where empresa_id = p_empresa and user_id = p_user;
  return 'ok';
end $$;

revoke all on function public.pode_gerir_empresa(uuid), public.admin_listar_empresas(), public.membros_empresa(uuid),
  public.vincular_usuario(uuid, text, text), public.set_membro(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.pode_gerir_empresa(uuid), public.admin_listar_empresas(), public.membros_empresa(uuid),
  public.vincular_usuario(uuid, text, text), public.set_membro(uuid, uuid, text, boolean) to authenticated;
