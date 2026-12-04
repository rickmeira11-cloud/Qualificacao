-- Segmentos próprios por empresa (editáveis pelo gestor). null = usa o padrão do tipo de negócio.
alter table public.empresas add column if not exists segmentos jsonb;
