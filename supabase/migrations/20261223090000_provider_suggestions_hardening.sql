-- Revisão de segurança da fila de sugestões (parte 3C).
-- Migration nova: não altera as aplicadas.

-- 5. Bairro de 2 a 60 também na fila.
alter table private.provider_suggestions
  drop constraint provider_suggestions_neighborhood_check,
  add constraint provider_suggestions_neighborhood_check
    check (char_length(neighborhood) between 2 and 60);

-- 3. A conferência prévia também lê a cota da família antes do upload, sem
-- revelar nada além do limite.
create or replace function public.check_provider_suggestion_submission(p_locality_id uuid, p_has_photo boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_family uuid;
  v_day timestamptz := date_trunc('day', now(), 'America/Manaus');
begin
  if not private.can_write_own_content() or not exists (
    select 1 from public.locality_memberships m where m.user_id = auth.uid()
      and m.locality_id = p_locality_id and m.kind = 'current' and m.access = 'active'
  ) then
    raise exception 'suggestion write denied' using errcode = '42501';
  end if;
  if p_has_photo and not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  lock table private.family_account_links in share mode;
  v_family := private.family_key(auth.uid());
  perform pg_advisory_xact_lock(hashtextextended('provider-suggestions:' || v_family::text, 0));
  if (
    select count(*) from private.provider_suggestions s
    where s.created_at >= v_day and private.family_key(s.author_user_id) = v_family
  ) >= 5 then
    raise exception 'suggestion limit' using errcode = '54000';
  end if;
end $$;

-- 1. p_photo_id já usado por qualquer sugestão dá o mesmo 22023 de objeto
-- ausente, antes de qualquer outra diferença; a recheca sob a trava fecha a
-- corrida de dois envios com o mesmo id.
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
  if v_phone is null then raise exception 'invalid phone' using errcode = '22023'; end if;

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
  insert into private.provider_suggestions
    (id, author_user_id, locality_id, display_name, category, neighborhood, phone, photo_path)
  values (v_id, v_user, p_locality_id, btrim(p_display_name), p_category, btrim(p_neighborhood),
          case when not v_blocked then v_phone end,
          case when not v_blocked then p_photo_id::text end);
  return v_id;
end $$;

-- 2. Recusa publicar se o autor pediu exclusão (ou já foi finalizado) e não
-- cria aviso para ele. A trava da carga já serializa esta decisão com a purga.
create or replace function public.operator_decide_provider_suggestion(
  p_operator_id uuid, p_suggestion_id uuid, p_decision text,
  p_display_name text default null, p_category public.provider_category default null,
  p_neighborhood text default null, p_phone text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_suggestion private.provider_suggestions%rowtype;
  v_phone text;
  v_provider uuid;
  v_action text;
  v_author_deletion boolean;
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('publish', 'reject') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  v_action := case when p_decision = 'publish' then 'provider_suggestion_published'
                   else 'provider_suggestion_rejected' end;
  perform pg_advisory_xact_lock(hashtextextended('cold-start-provider-import', 0));
  select * into v_suggestion from private.provider_suggestions
  where id = p_suggestion_id for update;
  if not found then return false; end if;
  v_author_deletion := private.account_deletion_requested(v_suggestion.author_user_id);
  if p_decision = 'publish' and v_author_deletion then return false; end if;
  if v_suggestion.decided_at is not null then
    return exists (
      select 1 from public.operator_actions where target_type = 'provider_suggestion'
        and target_id = p_suggestion_id and action = v_action
    );
  end if;
  if v_suggestion.created_at <= now() - interval '90 days' then return false; end if;

  if p_decision = 'publish' then
    if v_suggestion.phone is null
       or private.provider_suggestion_phone_blocked(v_suggestion.phone, v_suggestion.id) then
      return false;
    end if;
    v_phone := private.phone_e164(coalesce(p_phone, v_suggestion.phone));
    if v_phone is null or private.provider_suggestion_phone_blocked(v_phone, v_suggestion.id) then
      return false;
    end if;
    if p_neighborhood is not null and char_length(btrim(p_neighborhood)) not between 2 and 60 then
      raise exception 'O bairro precisa ter entre 2 e 60 caracteres.' using errcode = '22023';
    end if;
    insert into public.provider_profiles
      (owner_user_id, display_name, category, neighborhoods_served, contact_phone, listing_source, contact_is_public)
    values (null, coalesce(btrim(p_display_name), v_suggestion.display_name),
            coalesce(p_category, v_suggestion.category),
            array[coalesce(btrim(p_neighborhood), v_suggestion.neighborhood)],
            v_phone, 'member_suggestion', true)
    returning id into v_provider;
    insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
    values (v_provider, 'locality', v_suggestion.locality_id, 'free', true);
  end if;

  update private.provider_suggestions set decided_at = now(), phone = null, photo_path = null
    where id = p_suggestion_id;
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_id, v_action, 'provider_suggestion', p_suggestion_id);
  if not v_author_deletion then
    insert into public.notifications(recipient_user_id, type, action, target_type, target_id)
      values (v_suggestion.author_user_id, 'provider_suggestion_reviewed', 'reviewed',
              'provider_suggestion', p_suggestion_id);
  end if;
  return true;
end $$;

-- 2. Preserva a purga vigente (20261223000000) e apaga as sugestões do autor
-- antes dos avisos, sob a mesma trava das decisões da fila.
create or replace function public.finalize_account_deletion(
  p_user_id uuid,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due_at timestamptz;
  v_finalized_at timestamptz;
begin
  select due_at, finalized_at into v_due_at, v_finalized_at
  from public.account_deletion_requests
  where user_id = p_user_id
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_finalized_at is not null then
    return 'already_purged';
  end if;

  if p_error is not null then
    update public.account_deletion_requests
       set purge_last_error = left(p_error, 500)
     where user_id = p_user_id;
    return 'failed';
  end if;

  if v_due_at > now() then
    return 'not_due';
  end if;

  delete from private.verification_documents where user_id = p_user_id;

  update public.profiles
     set bio = null,
         neighborhood = null,
         cep = null,
         latitude = null,
         longitude = null,
         consent_version = 0,
         consented_at = null,
         updated_at = now()
   where user_id = p_user_id;

  update public.listings
     set cep = null,
         latitude = null,
         longitude = null,
         localizacao_publica = null
   where owner_user_id = p_user_id;

  -- LOC-IMPL L2 (RUN-179): a localização do pedido é a do solicitante.
  update public.service_requests
     set cep = null,
         latitude = null,
         longitude = null,
         region = null
   where requester_user_id = p_user_id;

  delete from public.profile_affiliations where user_id = p_user_id;
  delete from public.profile_suspensions where user_id = p_user_id;
  delete from public.consent_acceptances where user_id = p_user_id;
  delete from public.notification_preferences where user_id = p_user_id;
  delete from public.notification_channel_preferences where user_id = p_user_id;
  delete from public.push_subscriptions where user_id = p_user_id;

  -- Serializa a purga com envios e decisões de sugestões antes de apagar avisos.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cold-start-provider-import', 0)
  );
  delete from private.provider_suggestions where author_user_id = p_user_id;
  delete from public.notifications where recipient_user_id = p_user_id;

  delete from public.dm_read_states where user_id = p_user_id;
  delete from public.dm_blocks
   where blocker_user_id = p_user_id or blocked_user_id = p_user_id;
  delete from public.post_saves where user_id = p_user_id;
  delete from public.post_reactions where user_id = p_user_id;
  delete from public.post_follows where user_id = p_user_id;
  delete from public.listing_saves where user_id = p_user_id;
  delete from public.listing_alerts where owner_user_id = p_user_id;
  delete from public.recommendation_saves where user_id = p_user_id;
  delete from public.user_group_interests where user_id = p_user_id;
  delete from public.event_rsvps where user_id = p_user_id;

  delete from public.hidden_questions where user_id = p_user_id;

  delete from public.member_entry_moments where user_id = p_user_id;

  delete from public.entry_progress where user_id = p_user_id;

  delete from public.entry_commitments where user_id = p_user_id;

  delete from public.outbox o
   where o.type = 'support_answered'
     and exists (
       select 1
       from public.support_tickets t
       where t.user_id = p_user_id
         and t.id::text = o.payload ->> 'ticket_id'
     );

  delete from public.support_tickets where user_id = p_user_id;

  update public.support_tickets
     set answered_by = null
   where answered_by = p_user_id;

  delete from public.community_memberships cm
   where cm.user_id = p_user_id
     and not exists (
       select 1 from public.communities c
       where c.id = cm.community_id and c.owner_user_id = p_user_id
     );

  delete from public.group_memberships gm
   where gm.user_id = p_user_id
     and not exists (
       select 1 from public.groups g
       where g.id = gm.group_id and g.owner_user_id = p_user_id
     );

  delete from public.locality_memberships where user_id = p_user_id;

  update public.operators
     set revoked_at = coalesce(revoked_at, now())
   where auth_user_id = p_user_id
     and revoked_at is null;

  update public.arrival_guide_entries set reviewed_by = null where reviewed_by = p_user_id;
  update public.reports set resolved_by = null where resolved_by = p_user_id;

  delete from private.family_invitations
   where inviter_user_id = p_user_id or accepted_by_user_id = p_user_id;

  -- Serializa a purga com as escritas e decisões sobre as indicações do autor.
  perform private.lock_provider_referral_family(p_user_id);
  delete from public.provider_referrals
   where author_user_id = p_user_id and not (note_hidden or removed);
  update public.provider_referrals
     set body = null
   where author_user_id = p_user_id and (note_hidden or removed) and body is not null;

  update public.account_deletion_requests
     set finalized_at = now(),
         purge_last_error = null
   where user_id = p_user_id;

  return 'purged';
end;
$$;

-- 4. Ao registrar oposição, anula telefone e foto das pendentes com o mesmo
-- telefone (principal e secundário), sem mudar o que o autor vê.
create or replace function public.remove_cold_start_provider(p_provider_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_provider public.provider_profiles%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  select * into v_provider from public.provider_profiles where id = p_provider_id and not is_deleted
    and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion') for update;
  if not found then return false; end if;
  insert into private.cold_start_suppressed_phones (phone_hash)
    select extensions.digest(private.cold_start_canonical_phone(phone), 'sha256') from unnest(array[v_provider.contact_phone, v_provider.secondary_phone]) as phone
    where phone is not null on conflict do nothing;
  update private.provider_suggestions
     set phone = null, photo_path = null
   where decided_at is null
     and phone = any (array[v_provider.contact_phone, v_provider.secondary_phone]);
  update private.cold_start_photo_reservations set state = 'abandoned'
    where provider_id = p_provider_id and state = 'pending';
  insert into private.cold_start_photo_deletions (photo_path)
    select photo_path from public.provider_portfolio_photos where provider_id = p_provider_id
    on conflict (photo_path) do nothing;
  delete from public.provider_portfolio_photos where provider_id = p_provider_id;
  delete from public.provider_neighbor_notes where provider_id = p_provider_id;
  delete from public.provider_referrals where provider_id = p_provider_id;
  update public.provider_profiles set is_deleted = true, display_name = 'Removido', bio = null,
    contact_phone = null, secondary_phone = null, instagram_handle = null, external_url = null,
    opening_hours = null, neighborhoods_served = '{}', contact_is_public = false
    where id = p_provider_id;
  update public.provider_claim_or_removal_requests set requester_contact = null, note = null, status = 'resolved'
    where provider_id = p_provider_id;
  return true;
end $$;
