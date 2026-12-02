-- Migração: permite mover contatos entre fichas (mesclagem de duplicadas).
-- Rodar no SQL editor do Supabase.
grant update (lead_id) on public.lead_contatos to authenticated;

drop policy if exists contatos_update on public.lead_contatos;
create policy contatos_update on public.lead_contatos for update to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_contatos.lead_id))
  with check (exists (select 1 from public.leads l where l.id = lead_contatos.lead_id));
