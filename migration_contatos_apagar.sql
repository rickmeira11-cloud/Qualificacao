-- Permite apagar um contato registrado por engano: o próprio autor ou o gestor da empresa.
grant delete on public.lead_contatos to authenticated;
drop policy if exists contatos_delete on public.lead_contatos;
create policy contatos_delete on public.lead_contatos for delete to authenticated
  using (created_by = auth.uid() or public.is_gestor_em(empresa_id));
