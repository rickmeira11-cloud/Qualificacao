-- Reatribuição de leads (só gestor). Rodar no SQL Editor do Supabase.
-- O dono do lead é created_by (as políticas RLS já dão ao gestor permissão de alterá-lo);
-- contatos, histórico e anexos acompanham a visibilidade do lead, então o novo dono os enxerga.

create or replace function public.listar_vendedores()
returns table(id uuid, email text, nome text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_gestor() then raise exception 'apenas gestor' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text,
           initcap(lower((regexp_split_to_array(split_part(u.email::text, '@', 1), '[._+-]+'))[1]))
      from auth.users u
     where u.email is not null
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
  update public.leads
     set created_by = p_user, vendedor = v_nome, updated_by = auth.uid(), updated_at = now()
   where id = any(p_ids) and deleted_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.listar_vendedores() from public, anon;
revoke all on function public.reatribuir_leads(uuid[], uuid) from public, anon;
grant execute on function public.listar_vendedores() to authenticated;
grant execute on function public.reatribuir_leads(uuid[], uuid) to authenticated;
