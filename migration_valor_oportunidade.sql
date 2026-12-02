-- Migração: valor da oportunidade (R$) para previsão no Dashboard Comercial.
-- Rodar no SQL editor do Supabase.

alter table leads add column if not exists valor_oportunidade numeric(14,2);
alter table leads drop constraint if exists leads_valor_chk;
alter table leads add constraint leads_valor_chk check (valor_oportunidade is null or valor_oportunidade >= 0);
