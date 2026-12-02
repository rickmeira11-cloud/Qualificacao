-- Contas cadastradas sem CNPJ (rodar no SQL editor do Supabase).
select empresa, vendedor, status, etapa, created_at::date as criada_em
from public.leads
where deleted_at is null and (cnpj is null or cnpj = '')
order by created_at desc;
