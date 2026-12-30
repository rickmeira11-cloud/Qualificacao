-- LGPD: registro do consentimento do lead (rodar no SQL Editor).
alter table public.leads add column if not exists consentimento text check (consentimento in ('concedido','negado'));
alter table public.leads add column if not exists consentimento_em date;
alter table public.leads add column if not exists consentimento_origem text;
