-- Migração: links/anexos na ficha. Rodar no SQL editor do Supabase.
alter table public.leads add column if not exists links text;
