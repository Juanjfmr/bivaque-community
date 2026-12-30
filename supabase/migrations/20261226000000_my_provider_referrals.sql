-- Minhas contribuições: as indicações que a própria pessoa fez.
--
-- A tabela não tem grant para a sessão. A função devolve só as linhas de
-- auth.uid(), e só as que ela ainda alcança na cidade em que indicou. Nada de
-- outro autor sai daqui, nem o fato de a família já ter indicado.

create function public.list_my_provider_referrals()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(
    private.own_provider_referral_payload(r) || jsonb_build_object(
      'negocioId', p.id, 'negocio', p.display_name, 'categoria', p.category
    ) order by r.created_at desc, r.id desc), '[]'::jsonb)
  into v_result
  from (
    select a.id, a.created_at
    from private.active_provider_referrals a
    where a.author_user_id = v_user
      and private.provider_referral_locality(a.provider_id) = a.locality_id
    order by a.created_at desc, a.id desc
    limit 100
  ) mine
  join public.provider_referrals r on r.id = mine.id
  join public.provider_profiles p on p.id = r.provider_id;
  return v_result;
end;
$$;

comment on function public.list_my_provider_referrals() is
  'As indicações ativas da própria pessoa, as cem mais novas. Nunca devolve indicação de outro autor.';

revoke all on function public.list_my_provider_referrals() from public, anon, authenticated, service_role;
grant execute on function public.list_my_provider_referrals() to authenticated;
