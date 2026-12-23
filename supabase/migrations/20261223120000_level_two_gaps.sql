-- Lacunas do nível 2: familiar herda a verificação da cidade, o perfil não
-- mostra evento de grupo/comunidade a quem não tem acesso, conta suspensa ou
-- em exclusão pedida não abre conversa, não convida nem aceita convite
-- familiar e não confirma e-mail funcional. O gatilho de eventos também passa
-- a tratar `last_reminder_sent_for` como coluna do nível 2.

-- ── 1. familiar com verificação herdada cria evento e grupo ─────────────────

create or replace function private.is_verified_locality_member(target_locality_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.locality_memberships m
    where m.user_id = (select auth.uid())
      and m.locality_id = target_locality_id
  )
  and private.access_level((select auth.uid())) >= 1;
$$;

-- ── 2. perfil: evento de grupo/comunidade segue a régua da policy ───────────

-- O ramo de quem organiza é intencional: a pessoa vê os próprios eventos no
-- próprio perfil, mesmo sem vínculo com grupo ou comunidade. A exigência de
-- localidade no `exists` externo também é intencional: o perfil só lista
-- eventos da cidade de quem olha.
create or replace function public.profile_events_for(
  p_target_user_id uuid,
  p_viewer_user_id uuid
)
returns table (id uuid, title text, starts_at timestamptz, locality_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is not null and (select auth.uid()) <> p_viewer_user_id then
    raise exception 'p_viewer_user_id must match the caller for authenticated requests';
  end if;

  return query
  select e.id, e.title, e.starts_at, e.locality_id
  from public.events e
  where e.organizer_id = p_target_user_id
    and e.status = 'upcoming'
    and exists (
      select 1 from public.locality_memberships lm
      where lm.locality_id = e.locality_id
        and lm.user_id = p_viewer_user_id
    )
    and (
      e.organizer_id = p_viewer_user_id
      or (
        e.community_id is not null
        and exists (
          select 1 from public.community_memberships cm
          where cm.community_id = e.community_id
            and cm.user_id = p_viewer_user_id
            and cm.status = 'approved'
        )
      )
      or (
        e.community_id is null
        and e.group_id is null
        and (
          exists (
            select 1 from public.locality_memberships lm
            where lm.locality_id = e.locality_id
              and lm.user_id = p_viewer_user_id
          )
          or exists (
            select 1 from public.locality_memberships cur
            where cur.user_id = p_viewer_user_id
              and cur.kind = 'current'
          )
        )
      )
      or (
        e.community_id is null
        and e.group_id is not null
        and (
          exists (
            select 1 from public.group_memberships gm
            where gm.group_id = e.group_id
              and gm.user_id = p_viewer_user_id
              and gm.status = 'approved'
          )
          or exists (
            select 1 from public.groups g
            where g.id = e.group_id
              and g.visibility = 'public'
              and (
                g.community_id is null
                or exists (
                  select 1 from public.community_memberships cm
                  where cm.community_id = g.community_id
                    and cm.user_id = p_viewer_user_id
                    and cm.status = 'approved'
                )
              )
              and exists (
                select 1 from public.locality_memberships lm
                where lm.locality_id = g.locality_id
                  and lm.user_id = p_viewer_user_id
              )
          )
        )
      )
    )
  order by e.starts_at asc
  limit 20;
end;
$function$;

-- ── 3. conta indisponível não abre conversa nem movimenta convite ───────────

create function private.block_unavailable_dm_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and private.account_unavailable((select auth.uid())) then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.block_unavailable_dm_conversation()
  from public, anon, authenticated, service_role;

create trigger block_unavailable_dm_conversation
before insert on public.dm_conversations
for each row execute function private.block_unavailable_dm_conversation();

create function private.block_unavailable_family_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.account_unavailable(new.inviter_user_id) then
    if tg_op = 'INSERT' then
      raise exception 'account cannot write content' using errcode = '42501';
    end if;

    if new.status = 'accepted' and old.status is distinct from 'accepted' then
      raise exception 'account cannot write content' using errcode = '42501';
    end if;

    if old.status = 'pending'
       and new.status = 'pending'
       and (
         new.token_digest is distinct from old.token_digest
         or new.code_hash is distinct from old.code_hash
         or new.expires_at > old.expires_at
       ) then
      raise exception 'account cannot write content' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.block_unavailable_family_invitation()
  from public, anon, authenticated, service_role;

create trigger block_unavailable_family_invitation
before insert or update on private.family_invitations
for each row execute function private.block_unavailable_family_invitation();

create or replace function public.work_email_begin(
  p_user_id uuid,
  p_email_hash text,
  p_code_hash text,
  p_ip_hash text default null
)
returns table(wait_seconds integer, address_taken boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare v_wait integer; v_taken boolean;
begin
  if private.account_unavailable(p_user_id) or not exists (select 1 from auth.users where id = p_user_id and deleted_at is null) then raise exception 'not eligible' using errcode = '22023'; end if;
  if exists (select 1 from private.family_account_links where family_user_id = p_user_id) then raise exception 'family account' using errcode = '22023'; end if;
  if not exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified') then raise exception 'not eligible' using errcode = '22023'; end if;
  if exists (select 1 from private.member_confirmations where user_id = p_user_id) then raise exception 'already confirmed' using errcode = '22023'; end if;
  v_wait := private.work_email_send_gate(p_user_id, p_email_hash, p_ip_hash);
  if v_wait > 0 then return query select v_wait, false; return; end if;
  select exists (select 1 from private.work_email_claims where email_hash = p_email_hash and user_id <> p_user_id) into v_taken;
  delete from private.work_email_codes where user_id = p_user_id;
  if not v_taken then
    insert into private.work_email_codes(user_id, email_hash, code_hash, expires_at) values (p_user_id, p_email_hash, p_code_hash, now() + interval '10 minutes');
  end if;
  return query select 0, v_taken;
end;
$$;

create or replace function public.work_email_confirm(p_user_id uuid, p_code_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_code private.work_email_codes;
begin
  select * into v_code from private.work_email_codes where user_id = p_user_id for update;
  if not found or v_code.expires_at <= now() or v_code.attempts >= 5 then return 'invalid'; end if;
  update private.work_email_codes set attempts = attempts + 1 where user_id = p_user_id;
  if v_code.code_hash <> p_code_hash or p_code_hash is null
     or not exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified')
     or private.account_unavailable(p_user_id)
     or not exists (select 1 from auth.users where id = p_user_id and deleted_at is null)
     or exists (select 1 from private.family_account_links where family_user_id = p_user_id) then return 'invalid'; end if;
  begin
    insert into private.work_email_claims(user_id, email_hash) values (p_user_id, v_code.email_hash);
  exception when unique_violation then return 'invalid'; end;
  insert into private.member_confirmations(user_id, method) values (p_user_id, 'work_email') on conflict do nothing;
  delete from private.work_email_codes where user_id = p_user_id;
  return 'confirmed';
end;
$$;

-- O aceite por código trata titular indisponível como convite inválido, sem
-- vazar o erro do gatilho como falha de infraestrutura.
create or replace function private.family_invite_code_accept(
  p_code_hash bytea,
  p_accepted_by_user_id uuid,
  p_origin_digest bytea,
  p_display_name text,
  p_consent_version integer
)
returns table (
  status text,
  link_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation private.family_invitations;
  v_email_digest bytea;
  v_link_id uuid;
  v_holder_user_id uuid;
  v_locality_id uuid;
  v_gate text;
  v_resumed boolean := false;
begin
  if p_origin_digest is null or octet_length(p_origin_digest) <> 32 then
    raise exception 'origin digest must be 32 bytes' using errcode = '22023';
  end if;

  if p_code_hash is null or octet_length(p_code_hash) <> 32 then
    raise exception 'code hash must be 32 bytes' using errcode = '22023';
  end if;

  if not private.display_name_ok(p_display_name) then
    raise exception 'display name is not valid' using errcode = '22023';
  end if;

  if p_consent_version is null or p_consent_version < 1 then
    raise exception 'consent version must be positive' using errcode = '22023';
  end if;

  select extensions.digest(lower(trim(u.email)), 'sha256')
  into v_email_digest
  from auth.users u
  where u.id = p_accepted_by_user_id;

  perform 1
    from private.family_invitations fi
   where fi.code_hash = p_code_hash
   for update;

  select link.id, fi.inviter_user_id
  into v_link_id, v_holder_user_id
  from private.family_account_links link
  join private.family_invitations fi on fi.id = link.invitation_id
  where fi.code_hash = p_code_hash
    and fi.status = 'accepted'
    and fi.accepted_by_user_id = p_accepted_by_user_id
    and link.family_user_id = p_accepted_by_user_id;

  v_resumed := v_link_id is not null;

  if v_link_id is null then
    v_gate := private.family_invite_code_attempt_gate(p_origin_digest, v_email_digest);

    if v_gate = 'rate_limited' then
      status := 'rate_limited';
      return next;
      return;
    end if;

    if v_email_digest is null then
      perform private.record_family_invite_code_failure(
        p_origin_digest,
        null,
        p_code_hash
      );

      status := 'unavailable';
      return next;
      return;
    end if;

    select fi.*
    into v_invitation
    from private.family_invitations fi
    where fi.code_hash = p_code_hash
      and fi.status = 'pending'
      and fi.expires_at > now()
    for update;

    if not found then
      perform private.record_family_invite_code_failure(
        p_origin_digest,
        v_email_digest,
        p_code_hash
      );

      status := 'unavailable';
      return next;
      return;
    end if;

    begin
      v_link_id := private.accept_family_invitation(
        v_invitation.token_digest,
        p_accepted_by_user_id
      );
    exception
      when sqlstate 'P0001' or sqlstate 'P0002' or sqlstate 'P0003' or sqlstate 'P0004' or sqlstate '42501' then
        v_link_id := null;
    end;

    if v_link_id is null then
      perform private.record_family_invite_code_failure(
        p_origin_digest,
        v_email_digest,
        p_code_hash
      );

      status := 'unavailable';
      return next;
      return;
    end if;

    v_holder_user_id := v_invitation.inviter_user_id;
  end if;

  if not (
    v_resumed
    and exists (
      select 1
      from public.locality_memberships m
      where m.user_id = p_accepted_by_user_id
        and m.kind = 'current'
    )
  ) then
    select m.locality_id
    into v_locality_id
    from public.locality_memberships m
    where m.user_id = v_holder_user_id
      and m.kind = 'current'
    order by m.joined_at desc
    limit 1;

    if v_locality_id is null then
      raise exception 'the inviting holder has no current locality' using errcode = 'P0005';
    end if;

    if not exists (
      select 1
      from public.locality_memberships m
      where m.user_id = p_accepted_by_user_id
        and m.locality_id = v_locality_id
        and m.kind = 'current'
    ) then
      perform public.provision_member_locality(p_accepted_by_user_id, v_locality_id);
    end if;
  end if;

  insert into public.profiles (user_id, display_name, visibility, consent_version, consented_at)
  values (
    p_accepted_by_user_id,
    p_display_name,
    'locality_members'::public.profile_visibility,
    p_consent_version,
    now()
  )
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        visibility = 'locality_members'::public.profile_visibility,
        consent_version = greatest(profiles.consent_version, excluded.consent_version),
        consented_at = coalesce(profiles.consented_at, excluded.consented_at);

  status := 'ok';
  link_id := v_link_id;

  return next;
  return;
end;
$$;

-- ── 4. evento de grupo/comunidade só é criado por quem participa ────────────
-- Mantém as condições da policy vigente (20260820045749) e acrescenta a
-- participação aprovada: private.is_group_member e
-- private.is_community_member exigem status = 'approved'. As policies
-- restritivas de veto de conta continuam como estão.

drop policy if exists events_insert_verified_member on public.events;

create policy events_insert_verified_member
on public.events
for insert
to authenticated
with check (
  organizer_id = (select auth.uid())
  and private.is_verified_locality_member(locality_id)
  and private.is_active_locality_member(locality_id)
  and (group_id is null or private.is_group_member(group_id))
  and (community_id is null or private.is_community_member(community_id))
);

-- ── 5. aceite familiar não sobrescreve revogação concorrente ────────────────
-- Mesmo corpo de 20260820000005_family_invite_sad_paths.sql, com `for update`
-- no select do convite para segurar a linha até o update de status.

create or replace function private.accept_family_invitation(
  p_token_digest bytea,
  p_accepted_by_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation private.family_invitations;
  v_invitee_email_digest bytea;
  v_link_id uuid;
begin
  select *
    into v_invitation
    from private.family_invitations
    where token_digest = p_token_digest
    for update;

  if not found then
    raise exception 'family_invitation_not_found' using errcode = 'P0001';
  end if;

  if v_invitation.status = 'accepted' then
    raise exception 'family_invitation_already_used' using errcode = 'P0003';
  end if;

  if v_invitation.status = 'revoked' then
    raise exception 'family_invitation_revoked' using errcode = 'P0004';
  end if;

  if v_invitation.expires_at <= now() then
    raise exception 'family_invitation_expired' using errcode = 'P0002';
  end if;

  -- v_invitation.status must be 'pending' here.

  select extensions.digest(lower(trim(email)), 'sha256')
    into v_invitee_email_digest
    from auth.users
    where id = p_accepted_by_user_id;

  if v_invitee_email_digest is null then
    raise exception 'accepting user not found' using errcode = 'P0001';
  end if;

  -- E-mail divergente: responde EXATAMENTE como "não existe". Quem
  -- encaminhou o link não pode distinguir "token errado" de "token certo,
  -- pessoa errada" — caso contrário, o único caminho sem CPF vira
  -- enumeração. Por isso reusa o P0001, não um código próprio.
  if v_invitee_email_digest <> v_invitation.invitee_email_digest then
    raise exception 'family_invitation_not_found' using errcode = 'P0001';
  end if;

  update private.family_invitations
    set status = 'accepted',
        accepted_by_user_id = p_accepted_by_user_id,
        accepted_at = now()
    where id = v_invitation.id;

  insert into private.family_account_links (
    invitation_id,
    holder_user_id,
    family_user_id
  )
  values (
    v_invitation.id,
    v_invitation.inviter_user_id,
    p_accepted_by_user_id
  )
  returning id into v_link_id;

  return v_link_id;
end;
$$;

revoke all on function private.accept_family_invitation(bytea, uuid) from public;
grant execute on function private.accept_family_invitation(bytea, uuid) to service_role;

-- ── 6. gatilho de eventos: `last_reminder_sent_for` é do nível 2 ────────────

create or replace function private.level_two_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or private.has_level_two() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.title is distinct from old.title
     or new.description is distinct from old.description
     or new.venue is distinct from old.venue
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.cover_path is distinct from old.cover_path
     or new.community_id is distinct from old.community_id
     or new.group_id is distinct from old.group_id
     or new.locality_id is distinct from old.locality_id
     or new.recurrence_type is distinct from old.recurrence_type
     or new.recurrence_weekday is distinct from old.recurrence_weekday
     or new.recurrence_ordinal is distinct from old.recurrence_ordinal
     or new.recurrence_day_of_month is distinct from old.recurrence_day_of_month
     or new.last_reminder_sent_for is distinct from old.last_reminder_sent_for
  then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and not (
       old.status::text = 'upcoming'
       and new.status::text in ('cancelled', 'completed')
     ) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
