-- Papel de gestor por empresa (antes: global, via app_metadata do JWT).
create or replace function public.is_gestor_em(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.empresa_membros m join public.empresas e on e.id = m.empresa_id
                  where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo and e.status = 'ativa')
$$;
-- is_gestor() sem argumento: gestor em ao menos uma empresa (usado por funções/storage sem empresa explícita).
create or replace function public.is_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.empresa_membros m join public.empresas e on e.id = m.empresa_id
                  where m.user_id = auth.uid() and m.papel = 'gestor' and m.ativo and e.status = 'ativa')
$$;
revoke all on function public.is_gestor_em(uuid), public.is_gestor() from public, anon;
grant execute on function public.is_gestor_em(uuid), public.is_gestor() to authenticated;

drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated
  using ((deleted_at is null and (created_by = auth.uid() or public.is_gestor_em(empresa_id))) or public.is_gestor_em(empresa_id));
drop policy if exists leads_update on public.leads;
create policy leads_update on public.leads for update to authenticated
  using (created_by = auth.uid() or public.is_gestor_em(empresa_id)) with check (created_by = auth.uid() or public.is_gestor_em(empresa_id));
drop policy if exists leads_delete on public.leads;
create policy leads_delete on public.leads for delete to authenticated using (public.is_gestor_em(empresa_id));
drop policy if exists lead_audit_select on public.lead_audit;
create policy lead_audit_select on public.lead_audit for select to authenticated using (public.is_gestor_em(empresa_id));
drop policy if exists metas_ins on public.metas;
create policy metas_ins on public.metas for insert to authenticated with check (public.is_gestor_em(empresa_id));
drop policy if exists metas_upd on public.metas;
create policy metas_upd on public.metas for update to authenticated using (public.is_gestor_em(empresa_id)) with check (public.is_gestor_em(empresa_id));
drop policy if exists config_ins on public.config_comercial;
create policy config_ins on public.config_comercial for insert to authenticated with check (public.is_gestor_em(empresa_id));
drop policy if exists config_upd on public.config_comercial;
create policy config_upd on public.config_comercial for update to authenticated using (public.is_gestor_em(empresa_id)) with check (public.is_gestor_em(empresa_id));
drop policy if exists arquivos_delete on public.lead_arquivos;
create policy arquivos_delete on public.lead_arquivos for delete to authenticated using (created_by = auth.uid() or public.is_gestor_em(empresa_id));
drop policy if exists lista_opcoes_del on public.lista_opcoes;
create policy lista_opcoes_del on public.lista_opcoes for delete to authenticated using (public.is_gestor_em(empresa_id));

-- Reatribuição: só leads de empresas onde o usuário é gestor.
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
     and public.is_gestor_em(l.empresa_id)
     and exists (select 1 from public.empresa_membros m where m.empresa_id = l.empresa_id and m.user_id = p_user and m.ativo);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
