-- F07 — "Quem já chamou, conta": uma nota de indicação por negócio da lista.
--
-- Mesmo recorte da ficha (ADR 0001): a nota que representa a família, só de quem está ativo
-- na cidade do negócio, sem autor, sem id e sem dia. O bairro só vem quando a pessoa
-- autorizou e ele é civil. O leitor não muda o resultado: bloqueio não revela autoria.
create function public.provider_referral_quotes(p_provider_ids uuid[])
returns table (provider_id uuid, quote text, neighborhood text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if cardinality(p_provider_ids) > 100 then
    raise exception 'too many businesses' using errcode = '22023';
  end if;

  return query
  with scopes as materialized (
    select ids.id, private.provider_referral_locality(ids.id) as city
    from (select distinct u.id from unnest(p_provider_ids) as u(id)) ids
  ), representatives as materialized (
    select distinct on (r.provider_id, r.family_id) r.provider_id as business, r.id
    from scopes s
    join private.active_provider_referrals r on r.provider_id = s.id and r.locality_id = s.city
    order by r.provider_id, r.family_id, r.id
  ), notes as (
    select distinct on (p.business) p.business, r as note
    from representatives p
    join public.provider_referrals r on r.id = p.id
    where r.body is not null and not r.note_hidden
    order by p.business, p.id
  ), payloads as (
    select n.business, private.provider_referral_payload(n.note) as payload from notes n
  )
  select p.business, p.payload ->> 'nota', p.payload ->> 'bairro'
  from payloads p
  where p.payload ->> 'nota' is not null;
end;
$$;

revoke all on function public.provider_referral_quotes(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.provider_referral_quotes(uuid[]) to authenticated;
comment on function public.provider_referral_quotes(uuid[]) is
  'F07: até uma nota de indicação por negócio, sem autor, id nem dia. No máximo 100 por chamada.';
