-- F07 — o botão Chamar da lista precisa saber quem tem WhatsApp, sem receber o número.
--
-- Vale o mesmo alcance de get_provider_contact_phones: contato público, em página que o
-- leitor enxerga. Devolve só os ids; o telefone continua saindo uma página de cada vez.
create function public.providers_with_whatsapp(p_provider_ids uuid[])
returns table (provider_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if cardinality(p_provider_ids) > 100 then
    raise exception 'too many businesses' using errcode = '22023';
  end if;

  return query
  select p.id
  from public.provider_profiles p
  where p.id = any(p_provider_ids)
    and (select auth.uid()) is not null
    and not p.is_deleted
    and p.contact_is_public
    -- celular brasileiro: DDD e nono dígito
    and p.contact_phone ~ '^\+55[1-9]{2}9[0-9]{8}$'
    and private.can_see_provider(p.id);
end;
$$;

revoke all on function public.providers_with_whatsapp(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.providers_with_whatsapp(uuid[]) to authenticated;
comment on function public.providers_with_whatsapp(uuid[]) is
  'F07: quais negócios da lista têm celular público, sem devolver o número. No máximo 100 por chamada.';
