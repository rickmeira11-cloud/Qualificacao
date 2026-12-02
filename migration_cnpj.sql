-- Migração: CNPJ da empresa (apenas dígitos) para detectar fichas duplicadas.
-- Rodar no SQL editor do Supabase.

alter table leads add column if not exists cnpj text;
alter table leads drop constraint if exists leads_cnpj_chk;
alter table leads add constraint leads_cnpj_chk check (cnpj is null or cnpj ~ '^[0-9]{14}$');
create index if not exists leads_cnpj_idx on leads (cnpj) where cnpj is not null and deleted_at is null;
