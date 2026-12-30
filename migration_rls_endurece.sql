-- Endurece o isolamento entre empresas em public.leads (rodar no SQL Editor).
-- Problema: leads_update só exigia created_by = auth.uid() no WITH CHECK; quem criou um lead
-- podia trocar o empresa_id dele para outra empresa, e continuava vendo leads de empresa onde
-- já não é membro ativo.

create or replace function public.is_membro_em(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.empresa_membros m join public.empresas e on e.id = m.empresa_id
                  where m.user_id = auth.uid() and m.empresa_id = p_empresa and m.ativo and e.status = 'ativa')
$$;
revoke all on function public.is_membro_em(uuid) from public, anon;
grant execute on function public.is_membro_em(uuid) to authenticated;

drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated
  using (public.is_gestor_em(empresa_id)
         or (deleted_at is null and created_by = auth.uid() and public.is_membro_em(empresa_id)));

drop policy if exists leads_update on public.leads;
create policy leads_update on public.leads for update to authenticated
  using (public.is_gestor_em(empresa_id) or (created_by = auth.uid() and public.is_membro_em(empresa_id)))
  with check (public.is_gestor_em(empresa_id) or (created_by = auth.uid() and public.is_membro_em(empresa_id)));

-- Conferir depois (devem retornar 0 linhas / só o esperado):
--   select polname, pg_get_expr(polqual, polrelid), pg_get_expr(polwithcheck, polrelid) from pg_policy where polrelid = 'public.leads'::regclass;
--   select tablename from pg_tables where schemaname='public' and not rowsecurity;
