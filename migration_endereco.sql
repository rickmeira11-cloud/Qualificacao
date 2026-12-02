-- Migração: CEP e endereço na ficha. Rodar no SQL editor do Supabase.
alter table public.leads add column if not exists cep text;
alter table public.leads add column if not exists endereco text;
