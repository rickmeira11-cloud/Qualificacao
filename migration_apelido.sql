-- Lista de vendedores com apelido (exibição). Mantém o filtro por empresa.
drop function if exists public.listar_vendedores();
create function public.listar_vendedores()
returns table(id uuid, email text, nome text, apelido text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_gestor() then raise exception 'apenas gestor' using errcode = '42501'; end if;
  return query
    select distinct u.id, u.email::text,
           initcap(lower((regexp_split_to_array(split_part(u.email::text, '@', 1), '[._+-]+'))[1])),
           nullif(btrim(u.raw_user_meta_data->>'apelido'), '')
      from auth.users u join public.empresa_membros m on m.user_id = u.id
     where u.email is not null and m.ativo and m.empresa_id in (select public.minhas_empresas())
     order by 3;
end $$;
revoke all on function public.listar_vendedores() from public, anon;
grant execute on function public.listar_vendedores() to authenticated;
