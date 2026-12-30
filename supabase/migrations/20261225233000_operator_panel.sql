-- Painel do operador, lote 1: fila única, busca e ficha de membro, histórico do caso e aviso
-- ao dono. Tudo por RPC de serviço que reconfere o operador; o segundo fator (aal2) é exigido
-- pelo resolvedor do servidor, único chamador (ADR-20261130).

create function private.require_operator_id(p_operator_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
end $$;
revoke all on function private.require_operator_id(uuid) from public, anon, authenticated, service_role;

create function private.report_author_id(p_type public.report_target_type, p_target uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_type::text
    when 'post' then (select user_id from public.posts where id = p_target)
    when 'comment' then (select user_id from public.comments where id = p_target)
    when 'group' then (select owner_user_id from public.groups where id = p_target)
    when 'message' then (select sender_id from public.dm_messages where id = p_target)
    when 'recommendation_request' then (select author_id from public.recommendation_requests where id = p_target)
    when 'recommendation_reply' then (select author_id from public.recommendation_replies where id = p_target)
    when 'provider_neighbor_note' then (select author_user_id from public.provider_neighbor_notes where id = p_target)
    when 'provider_profile' then (select owner_user_id from public.provider_profiles where id = p_target)
    when 'listing' then (select owner_user_id from public.listings where id = p_target)
  end;
$$;
revoke all on function private.report_author_id(public.report_target_type, uuid)
  from public, anon, authenticated, service_role;

-- ── Fila única ──────────────────────────────────────────────────────────────
-- priority: 0 relato de segurança, 1 com prazo, 2 sem prazo, 3 falha temporária de verificação
-- (não há o que decidir, por isso por último). Dentro de cada faixa, o prazo mais curto e depois o
-- mais antigo. Prazo: denúncia 24h (ou o prazo de revisão gravado), ajuda 48h, documento até vencer.
create function public.operator_queue(
  p_operator_id uuid, p_limit integer default 100, p_offset integer default 0
)
returns table (
  kind text, id uuid, created_at timestamptz, due_at timestamptz, priority smallint,
  title text, detail text, member_id uuid, total integer,
  temporary_failures integer, signup_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_operator_id(p_operator_id);
  if p_limit is null or p_limit < 1 or p_limit > 500 or p_offset is null or p_offset < 0 then
    raise exception 'invalid limit' using errcode = '22023';
  end if;
  return query
  with items(kind, id, created_at, due_at, safety, title, detail, member_id) as (
    select 'document'::text, d.id, d.uploaded_at, d.expires_at, false,
           coalesce(p.display_name, 'Sem nome'), 'Documento para conferir'::text, d.user_id
      from private.verification_documents d
      left join public.profiles p on p.user_id = d.user_id
     where d.review_status = 'pending' and d.expires_at > now()
    union all
    select 'verification', v.user_id, v.updated_at, null, false,
           coalesce(p.display_name, 'Sem nome'), 'Verificação com falha temporária', v.user_id
      from private.verification_outcomes v
      left join public.profiles p on p.user_id = v.user_id
     where v.status = 'temporary_error'
       and not exists (select 1 from private.verification_documents d
                        where d.user_id = v.user_id and d.review_status = 'pending'
                          and d.expires_at > now())
    union all
    select 'support', t.id, t.created_at, t.created_at + interval '48 hours', false,
           t.topic::text, left(coalesce(t.body, ''), 160), t.user_id
      from public.support_tickets t
     where t.status = 'open'
    union all
    select 'report', r.id, r.created_at, coalesce(r.review_due_at, r.created_at + interval '24 hours'),
           coalesce(r.report_category = 'seguranca', false),
           r.target_type::text, coalesce(left(r.target_excerpt, 160), ''),
           private.report_author_id(r.target_type, r.target_id)
      from public.list_open_reports() r
    union all
    select 'business_suggestion', s.id, s.created_at, null, false,
           s.display_name, s.neighborhood, s.author_user_id
      from private.provider_suggestions s
     where s.decided_at is null and s.created_at > now() - interval '90 days'
    union all
    select 'business_request', q.id, q.created_at, null, false,
           coalesce(q.business_name, b.display_name, 'Negócio'), q.action, null
      from public.provider_claim_or_removal_requests q
      left join public.provider_profiles b on b.id = q.provider_id
     where q.status in ('open', 'verifying')
    union all
    select 'guide_entry', e.id, e.created_at, null, false,
           e.name, e.category::text, e.submitted_by
      from public.arrival_guide_entries e
     where e.status = 'pending'
    union all
    select 'guide_correction', c.id, c.created_at, null, false,
           a.title, left(c.description, 160), c.requester_id
      from public.guide_correction_requests c
      join public.guide_articles a on a.id = c.article_id
     where c.status in ('received', 'in_review')
  )
  select i.kind, i.id, i.created_at, i.due_at,
         (case when i.safety then 0 when i.kind = 'verification' then 3
               when i.due_at is not null then 1 else 2 end)::smallint,
         i.title, i.detail, i.member_id, (count(*) over ())::integer,
         (count(*) filter (where i.kind = 'verification') over ())::integer,
         case when i.kind in ('document', 'verification') then
           (select v.created_at from private.verification_outcomes v where v.user_id = i.member_id)
         end
    from items i
   order by 5, i.due_at nulls last, i.created_at, i.id
   limit p_limit offset p_offset;
end $$;

-- ── Histórico do caso ───────────────────────────────────────────────────────
create function public.operator_case_history(p_operator_id uuid, p_target_ids uuid[])
returns table (
  id uuid, action text, target_type text, target_id uuid, reason text,
  actor_email text, created_at timestamptz, expires_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_operator_id(p_operator_id);
  return query
    select a.id, a.action, a.target_type, a.target_id, a.reason,
           u.email::text, a.created_at, a.expires_at
      from public.operator_actions a
      left join auth.users u on u.id = a.actor_id
     where a.target_id = any (p_target_ids) and a.action not like 'member.%'
     order by a.created_at desc, a.id
     limit 100;
end $$;

-- ── Busca de membro ─────────────────────────────────────────────────────────
create function public.operator_search_members(p_operator_id uuid, p_query text)
returns table (
  user_id uuid, display_name text, city_name text, state_code text, suspended boolean
)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_query text := btrim(coalesce(p_query, ''));
  v_email boolean := position('@' in v_query) > 1;
  v_like text;
begin
  perform private.require_operator_id(p_operator_id);
  if char_length(v_query) < 3 or char_length(v_query) > 320 then
    raise exception 'invalid query' using errcode = '22023';
  end if;
  v_like := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  -- O termo não é gravado, para não guardar e-mail digitado no registro.
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_id, 'member.search', 'operator', p_operator_id);
  return query
    select u.id, p.display_name, l.city_name::text, l.state_code::text,
           exists (select 1 from public.profile_suspensions s
                    where s.user_id = u.id and (s.expires_at is null or s.expires_at > now()))
      from auth.users u
      left join public.profiles p on p.user_id = u.id
      left join public.locality_memberships m on m.user_id = u.id
      left join public.localities l on l.id = m.locality_id
     where case when v_email then lower(u.email) = lower(v_query)
                else p.display_name ilike v_like end
     -- Quem começa pelo termo vem primeiro. O 21º só avisa que há mais; a tela mostra 20.
     order by (p.display_name ilike substr(v_like, 2)) desc nulls last,
              p.display_name nulls last, u.id
     limit 21;
end $$;

-- ── Ficha de membro (lista FECHADA de campos) ───────────────────────────────
-- Sem CPF, documento, Força, OM, posto, CEP, coordenadas ou conteúdo de conversa.
-- Devolve null quando a conta não existe; toda leitura de conta existente é registrada.
create function public.operator_read_member(p_operator_id uuid, p_user_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_created timestamptz;
  v_result jsonb;
begin
  perform private.require_operator_id(p_operator_id);
  select u.created_at into v_created from auth.users u where u.id = p_user_id;
  if not found then return null; end if;
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_id, 'member.view', 'user', p_user_id);

  select jsonb_build_object(
    'user_id', p_user_id,
    'display_name', (select display_name from public.profiles where user_id = p_user_id),
    'joined_at', v_created,
    'city', (select jsonb_build_object('name', l.city_name, 'state', l.state_code)
               from public.locality_memberships m
               join public.localities l on l.id = m.locality_id
              where m.user_id = p_user_id),
    'verification', (select jsonb_build_object('status', v.status, 'decided_at', v.checked_at)
                       from private.verification_outcomes v where v.user_id = p_user_id),
    -- Onde a pessoa parou: a etapa do rascunho; sem rascunho, o que já existe no banco.
    'signup', jsonb_build_object(
      'step', (select e.etapa from public.entry_progress e where e.user_id = p_user_id),
      'consent_accepted', exists (select 1 from public.consent_acceptances where user_id = p_user_id),
      'has_city', exists (select 1 from public.locality_memberships where user_id = p_user_id),
      'has_profile', exists (select 1 from public.profiles where user_id = p_user_id)),
    'suspension', (select jsonb_build_object('since', s.updated_at, 'expires_at', s.expires_at)
                     from public.profile_suspensions s
                    where s.user_id = p_user_id and (s.expires_at is null or s.expires_at > now())),
    'deletion', (select jsonb_build_object('requested_at', d.requested_at, 'due_at', d.due_at)
                   from public.account_deletion_requests d
                  where d.user_id = p_user_id and d.finalized_at is null),
    'reports', jsonb_build_object(
      'received', (select count(*) from public.reports r
                    where private.report_author_id(r.target_type, r.target_id) = p_user_id),
      'made', (select count(*) from public.reports r where r.reporter_user_id = p_user_id)),
    'content', jsonb_build_object(
      'posts', (select count(*) from public.posts where user_id = p_user_id and not is_deleted),
      'comments', (select count(*) from public.comments where user_id = p_user_id and not is_deleted),
      'questions', (select count(*) from public.recommendation_requests where author_id = p_user_id and not is_deleted),
      'replies', (select count(*) from public.recommendation_replies where author_id = p_user_id and not is_deleted),
      'listings', (select count(*) from public.listings where owner_user_id = p_user_id),
      'events', (select count(*) from public.events where organizer_id = p_user_id),
      'groups', (select count(*) from public.groups where owner_user_id = p_user_id and not is_deleted)),
    'family', coalesce((
      select jsonb_agg(jsonb_build_object(
               -- papel da pessoa da ficha no vínculo; a outra conta vem com nome e situação
               'role', case when f.holder_user_id = p_user_id then 'holder' else 'dependent' end,
               'user_id', o.id,
               'display_name', (select display_name from public.profiles where user_id = o.id),
               'status', case
                 when exists (select 1 from public.account_deletion_requests d
                               where d.user_id = o.id and d.finalized_at is null) then 'deletion_requested'
                 when exists (select 1 from public.profile_suspensions s
                               where s.user_id = o.id and (s.expires_at is null or s.expires_at > now())) then 'suspended'
                 else 'active' end)
             order by f.linked_at)
        from private.family_account_links f
        cross join lateral (select case when f.holder_user_id = p_user_id
                                        then f.family_user_id else f.holder_user_id end as id) o
       where p_user_id in (f.holder_user_id, f.family_user_id)), '[]'::jsonb),
    -- Chamados e denúncias ligados à pessoa: só tipo, situação e data, sem texto livre.
    'cases', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at desc, c.id)
        from (
          select 'support' as kind, t.id, 'opened' as relation, t.topic::text as subject,
                 t.status::text as status, t.created_at
            from public.support_tickets t where t.user_id = p_user_id
          union all
          select 'report', r.id,
                 case when r.reporter_user_id = p_user_id then 'made' else 'received' end,
                 r.target_type::text, r.status::text, r.created_at
            from public.reports r
           where r.reporter_user_id = p_user_id
              or private.report_author_id(r.target_type, r.target_id) = p_user_id
           order by created_at desc
           limit 100
        ) c), '[]'::jsonb),
    -- Alvos do histórico: a conta e os documentos dela.
    'history_target_ids', to_jsonb(array[p_user_id] || coalesce(
      (select array_agg(d.id) from private.verification_documents d where d.user_id = p_user_id),
      '{}'::uuid[]))
  ) into v_result;
  return v_result;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.operator_queue(uuid, integer, integer)',
    'public.operator_case_history(uuid, uuid[])',
    'public.operator_search_members(uuid, text)',
    'public.operator_read_member(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ── Aviso ao dono ───────────────────────────────────────────────────────────
-- Uma linha no outbox sem dado pessoal; o destinatário real (OPERATOR_NOTICE_EMAIL) só existe no
-- servidor, que o substitui no envio. Enquanto houver um aviso ainda não reservado, não cria outro.
create function private.enqueue_operator_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.outbox
     where type = 'operator_notice' and status = 'pending' and reserved_by is null and attempts = 0
  ) then
    insert into public.outbox(recipient, channel, type, payload)
      values ('operator', 'email', 'operator_notice', '{}'::jsonb);
  end if;
  return null;
end $$;
revoke all on function private.enqueue_operator_notice() from public, anon, authenticated, service_role;

create trigger operator_notice after insert on private.verification_documents
  for each row when (new.review_status = 'pending')
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on public.support_tickets
  for each row when (new.status = 'open')
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on public.reports
  for each row when (new.status = 'open')
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on private.provider_suggestions
  for each row when (new.decided_at is null)
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on public.provider_claim_or_removal_requests
  for each row when (new.status = 'open')
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on public.arrival_guide_entries
  for each row when (new.status = 'pending')
  execute function private.enqueue_operator_notice();
create trigger operator_notice after insert on public.guide_correction_requests
  for each row when (new.status = 'received')
  execute function private.enqueue_operator_notice();

-- ── Registro das decisões do Guia ───────────────────────────────────────────
-- As outras filas já gravam em operator_actions; sem isto o histórico do caso do Guia fica vazio.
create function private.record_guide_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(new);
begin
  insert into public.operator_actions(actor_id, action, target_type, target_id, reason)
  values (
    coalesce(v_row->>'reviewed_by', v_row->>'decided_by')::uuid,
    tg_argv[0] || '_' || (v_row->>'status'), tg_argv[0], new.id,
    left(coalesce(v_row->>'review_note', v_row->>'decision_note'), 1000));
  return null;
end $$;
revoke all on function private.record_guide_decision() from public, anon, authenticated, service_role;

create trigger operator_history after update of status on public.arrival_guide_entries
  for each row when (old.status = 'pending' and new.status in ('approved', 'rejected'))
  execute function private.record_guide_decision('guide_entry');
create trigger operator_history after update of status on public.guide_correction_requests
  for each row when (old.status in ('received', 'in_review') and new.status in ('applied', 'rejected'))
  execute function private.record_guide_decision('guide_correction');
