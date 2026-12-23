-- O erro de restrição do Postgres traz a linha recusada no detalhe. Chamando a
-- RPC direto, o autor veria se o telefone foi barrado (nulo) ou não. Tudo é
-- validado antes da triagem, e uma restrição que ainda falhe sai sem detalhe.
create or replace function public.submit_provider_suggestion(
  p_locality_id uuid, p_display_name text, p_category public.provider_category,
  p_neighborhood text, p_phone text, p_photo_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := coalesce(p_photo_id, gen_random_uuid());
  v_family uuid;
  v_phone text;
  v_blocked boolean;
  v_day timestamptz := date_trunc('day', now(), 'America/Manaus');
begin
  if not private.can_write_own_content() or not exists (
    select 1 from public.locality_memberships m where m.user_id = auth.uid()
      and m.locality_id = p_locality_id and m.kind = 'current' and m.access = 'active'
  ) then
    raise exception 'suggestion write denied' using errcode = '42501';
  end if;
  if p_photo_id is not null then
    if not private.has_level_two() then
      raise exception 'level_two_required' using errcode = '42501';
    end if;
    if exists (select 1 from private.provider_suggestions where id = p_photo_id)
       or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'provider-suggestion-photos' and o.name = p_photo_id::text
        and o.user_metadata->>'suggestionBinding' =
          encode(extensions.digest(v_user::text || p_photo_id::text, 'sha256'), 'hex')
        and o.created_at > now() - interval '10 minutes'
    ) then
      raise exception 'invalid photo' using errcode = '22023';
    end if;
  end if;
  v_phone := private.phone_e164(p_phone);
  if v_phone is null or v_phone !~ '^\+55[0-9]{10,11}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  if p_category is null
     or coalesce(char_length(btrim(p_display_name)), 0) not between 2 and 80
     or coalesce(char_length(btrim(p_neighborhood)), 0) not between 2 and 60 then
    raise exception 'invalid suggestion' using errcode = '22023';
  end if;

  -- Serializa a cota entre familiares e estabiliza os vínculos durante a escrita.
  lock table private.family_account_links in share mode;
  v_family := private.family_key(v_user);
  perform pg_advisory_xact_lock(hashtextextended('provider-suggestions:' || v_family::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cold-start-provider-import', 0));
  if p_photo_id is not null and exists (
    select 1 from private.provider_suggestions where id = p_photo_id
  ) then
    raise exception 'invalid photo' using errcode = '22023';
  end if;
  if (
    select count(*) from private.provider_suggestions s
    where s.created_at >= v_day and private.family_key(s.author_user_id) = v_family
  ) >= 5 then
    raise exception 'suggestion limit' using errcode = '54000';
  end if;

  v_blocked := private.provider_suggestion_phone_blocked(v_phone);
  -- Mesmo insert, recibo, fila, cota e revisão. A triagem descarta o material
  -- sensível antes de persistir e não fornece motivo nem resultado ao autor.
  begin
    insert into private.provider_suggestions
      (id, author_user_id, locality_id, display_name, category, neighborhood, phone, photo_path)
    values (v_id, v_user, p_locality_id, btrim(p_display_name), p_category, btrim(p_neighborhood),
            case when not v_blocked then v_phone end,
            case when not v_blocked then p_photo_id::text end);
  exception when integrity_constraint_violation then
    raise exception 'invalid suggestion' using errcode = '22023';
  end;
  return v_id;
end $$;
