-- Migração: tags / campanha / evento nas fichas. Rodar no SQL editor do Supabase.
alter table public.leads add column if not exists tags text;
