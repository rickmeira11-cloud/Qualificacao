-- Perfil (vertical) da empresa: define segmentos, roteiros e textos usados pelo Mira.
alter table public.empresas add column if not exists vertical text not null default 'textil';
alter table public.empresas drop constraint if exists empresas_vertical_chk;
alter table public.empresas add constraint empresas_vertical_chk check (vertical in ('textil','distribuicao','generico'));

create or replace function public.empresas_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plataforma_admin() then
    new.codigo := old.codigo; new.plano := old.plano; new.status := old.status; new.max_usuarios := old.max_usuarios;
    new.contrato_inicio := old.contrato_inicio; new.contrato_fim := old.contrato_fim; new.valor_mensal := old.valor_mensal; new.obs := old.obs;
    new.vertical := old.vertical;
  end if;
  return new;
end $$;

drop function if exists public.entrar_empresa(text);
create or replace function public.entrar_empresa(p_codigo text)
returns table(id uuid, codigo text, nome text, logo_url text, papel text, vertical text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
    select e.id, e.codigo, e.nome, e.logo_url, m.papel, e.vertical
      from public.empresas e join public.empresa_membros m on m.empresa_id = e.id
     where e.codigo = lower(btrim(p_codigo)) and e.status = 'ativa' and m.user_id = auth.uid() and m.ativo;
  if not found then raise exception 'sem acesso a esta empresa' using errcode = '42501'; end if;
end $$;
revoke all on function public.entrar_empresa(text) from public, anon;
grant execute on function public.entrar_empresa(text) to authenticated;

drop function if exists public.admin_listar_empresas();
create or replace function public.admin_listar_empresas()
returns table(id uuid, codigo text, nome text, logo_url text, plano text, status text, max_usuarios int,
              contrato_inicio date, contrato_fim date, valor_mensal numeric, obs text,
              membros bigint, leads bigint, online bigint, limite int, vertical text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_plataforma_admin() then raise exception 'apenas administrador da plataforma' using errcode = '42501'; end if;
  return query
    select e.id, e.codigo, e.nome, e.logo_url, e.plano, e.status, e.max_usuarios, e.contrato_inicio, e.contrato_fim, e.valor_mensal, e.obs,
           (select count(*) from public.empresa_membros m where m.empresa_id = e.id and m.ativo),
           (select count(*) from public.leads l where l.empresa_id = e.id and l.deleted_at is null),
           (select count(*) from public.sessoes_ativas s where s.empresa_id = e.id and s.last_seen > now() - interval '3 minutes'),
           public.limite_simultaneos(e.id), e.vertical, e.created_at
      from public.empresas e order by e.nome;
end $$;
revoke all on function public.admin_listar_empresas() from public, anon;
grant execute on function public.admin_listar_empresas() to authenticated;

select codigo, vertical from public.empresas;
