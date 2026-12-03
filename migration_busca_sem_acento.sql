-- Busca de leads sem diferenciar acentos e maiúsculas ("Circulo" encontra "Círculo").
-- Rodar no SQL editor do Supabase. Respeita as regras de acesso (RLS) de quem consulta.

create extension if not exists unaccent with schema extensions;

create or replace function public.buscar_leads(q text, lim int default 8)
returns setof public.leads
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with p as (
    select '%' || unaccent(lower(replace(replace(replace(coalesce(q, ''), '\', '\\'), '%', '\%'), '_', '\_'))) || '%' as pat,
           regexp_replace(coalesce(q, ''), '\D', '', 'g') as dig
  )
  select l.*
    from public.leads l, p
   where l.deleted_at is null
     and (
          unaccent(lower(coalesce(l.empresa, '')))       like p.pat
       or unaccent(lower(coalesce(l.contato, '')))       like p.pat
       or unaccent(lower(coalesce(l.contato_email, ''))) like p.pat
       or (length(p.dig) >= 4 and coalesce(l.cnpj, '') like '%' || p.dig || '%')
     )
   order by l.updated_at desc
   limit greatest(1, least(coalesce(lim, 8), 50));
$$;

grant execute on function public.buscar_leads(text, int) to authenticated;
