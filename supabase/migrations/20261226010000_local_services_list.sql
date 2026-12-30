-- Lista e página de saúde e escolas (F02): os filtros do app pedem rede pública,
-- etapa de ensino e a ordem "quem faz aquilo vem antes de quem só tem no nome".
-- Nada de rua, número ou dado novo de pessoa: só colunas derivadas da mesma base.

alter table public.local_services
  add column takes_sus boolean not null default false,
  add column is_public boolean not null default false,
  -- Minúsculas e sem acento: tipo, o que faz e os jeitos comuns de pedir. Vem da carga.
  add column offer_text text not null default '' check (char_length(offer_text) <= 4000);

-- Linhas de uma carga anterior: o que search_text já dizia vira coluna. Os nomes
-- populares das especialidades entram quando a carga rodar de novo.
update public.local_services set takes_sus = true, is_public = true
 where kind = 'health' and search_text like '% sus';

-- A carga anterior montava "nome escola bairro escola colegio <rede> <etapas> [creche]".
with escola as (
  select id, has_childcare, regexp_replace(search_text, '^.* escola colegio ', '') as fim
    from public.local_services
   where kind = 'school' and search_text like '% escola colegio %'
)
update public.local_services s set
  is_public = e.fim ~ '^(municipal|estadual|federal)\M',
  service_type = case substring(e.fim from '^[a-z]+')
    when 'privada' then 'Escola particular' when 'municipal' then 'Escola municipal'
    when 'estadual' then 'Escola estadual' when 'federal' then 'Escola federal'
    else s.service_type end,
  specialties = array_remove(array[
    case when e.has_childcare then 'Creche' end,
    case when e.fim like '%educacao infantil%' then 'Educação Infantil' end,
    case when e.fim like '%ensino fundamental%' then 'Ensino Fundamental' end,
    case when e.fim like '%ensino medio%' then 'Ensino Médio' end,
    case when e.fim like '%educacao de jovens adultos%' then 'Educação de Jovens Adultos' end,
    case when e.fim like '%educacao profissional%' then 'Educação Profissional' end
  ], null)
  from escola e where e.id = s.id and s.specialties = '{}';

-- Lê como quem chama: a RLS de local_services decide a cidade, e aqui só se
-- procura, conta e corta. p_terms são palavras já sem acento (a-z, 0-9).
create function public.search_local_services(
  p_locality_id uuid,
  p_terms text[] default '{}',
  p_kind text default null,
  p_specialty text default null,
  p_neighborhood text default null,
  p_public_only boolean default false,
  p_near text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with termos as (
    select t.palavra,
           -- palavra curta vale inteira; a comprida vale pelo começo
           ' ' || t.palavra || case when char_length(t.palavra) < 4 then ' ' else '' end as alvo
      from unnest(p_terms[1:6]) as t (palavra)
     where t.palavra ~ '^[a-z0-9]{1,40}$'
  ), pedido as (
    select count(*)::integer as palavras,
           -- só palavra curta, sem área escolhida, não diz o que a pessoa procura
           p_kind is not null or coalesce(bool_or(char_length(palavra) >= 3), false) as vale
      from termos
  ), base as (
    select s.*, ponto.total, ponto.faz
      from public.local_services s
      cross join pedido
      cross join lateral (
        select ' ' || regexp_replace(s.offer_text, '[^a-z0-9]+', ' ', 'g') || ' ' as oferta,
               ' ' || regexp_replace(s.search_text, '[^a-z0-9]+', ' ', 'g') || ' ' as tudo,
               ' ' || regexp_replace(
                 translate(lower(coalesce(s.neighborhood, '')),
                   'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                 '[^a-z0-9]+', ' ', 'g') || ' ' as bairro,
               ' ' || regexp_replace(
                 translate(lower(s.name),
                   'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                 '[^a-z0-9]+', ' ', 'g') || ' ' as nome
      ) as palavras
      cross join lateral (
        select count(*) filter (where v.valor > 0)::integer as achadas,
               coalesce(sum(v.valor), 0)::integer as total,
               coalesce(bool_or(v.valor = 4), false) as faz
          from termos t
          cross join lateral (
            select case
              when strpos(palavras.oferta, t.alvo) > 0 then 4
              when strpos(palavras.nome, t.alvo) > 0 then 2
              when strpos(palavras.bairro, t.alvo) > 0 then 1
              when strpos(palavras.tudo, t.alvo) > 0 then 2
              else 0 end as valor
          ) v
      ) ponto
     where s.locality_id = p_locality_id
       and (p_kind is null or s.kind = p_kind)
       and pedido.vale
       and ponto.achadas = pedido.palavras
       -- o bairro sozinho não diz o que a pessoa procura
       and (p_kind is not null or ponto.total >= 2)
  ), lista as (
    select * from base b
     where (p_specialty is null or p_specialty = any (b.specialties))
       and (p_neighborhood is null or b.neighborhood = p_neighborhood)
       and (not p_public_only or b.is_public)
  ), pagina as (
    select l.*, row_number() over (
             order by l.total * 10
                      + case when l.neighborhood = p_near then 30 else 0 end
                      -- quem faz só aquilo vem antes de quem faz de tudo
                      - least(9, cardinality(l.specialties)) desc,
                      l.name, l.id) as ordem
      from lista l
     order by ordem
     limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from lista),
    'by_offer', (select coalesce(bool_or(faz), false) from base),
    'only_schools', (select coalesce(bool_and(kind = 'school'), false) from base),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'kind', p.kind, 'name', p.name, 'service_type', p.service_type,
               'specialties', p.specialties, 'neighborhood', p.neighborhood,
               'takes_sus', p.takes_sus, 'source', p.source) order by p.ordem)
        from pagina p), '[]'::jsonb),
    'specialties', coalesce((
      select jsonb_agg(jsonb_build_array(f.nome, f.n) order by f.n desc, f.nome)
        from (select e.nome, count(distinct b.id) as n
                from base b cross join lateral unnest(b.specialties) as e (nome)
               group by e.nome) f), '[]'::jsonb),
    -- o bairro da base pública vem cortado ou inventado: só o reconhecido vira filtro
    'neighborhoods', coalesce((
      select jsonb_agg(jsonb_build_array(f.nome, f.n) order by f.nome)
        from (select b.neighborhood as nome, count(*) as n
                from base b
               where exists (select 1 from public.neighborhoods n
                              where n.locality_id = p_locality_id and n.name = b.neighborhood)
               group by b.neighborhood) f), '[]'::jsonb)
  );
$$;

revoke all on function public.search_local_services(
  uuid, text[], text, text, text, boolean, text, integer, integer) from public, anon, service_role;
grant execute on function public.search_local_services(
  uuid, text[], text, text, text, boolean, text, integer, integer) to authenticated;
