-- Migração: o vendedor também vê as alterações das fichas que ele enxerga.
-- Rodar no SQL editor do Supabase.
grant select on public.lead_audit to authenticated;

drop policy if exists audit_select_visiveis on public.lead_audit;
create policy audit_select_visiveis on public.lead_audit for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_audit.lead_id));
