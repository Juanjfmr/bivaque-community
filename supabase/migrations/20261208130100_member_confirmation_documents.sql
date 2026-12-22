create or replace function public.submit_verification_document(
  p_user_id uuid,
  p_storage_object_path text,
  p_mime_type text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_document_id uuid;
begin
  if exists (select 1 from private.family_account_links where family_user_id = p_user_id) then
    raise exception 'family account' using errcode = '22023';
  end if;

  if p_storage_object_path is null or btrim(p_storage_object_path) = '' then
    raise exception 'storage_object_path is required';
  end if;

  if p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') then
    raise exception 'unsupported document mime type';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('verification_document:' || p_user_id::text, 0));
  perform 1 from private.verification_documents d where d.user_id = p_user_id and d.review_status = 'pending' for update;
  insert into private.verification_outcomes (user_id, status) values (p_user_id, 'pending') on conflict (user_id) do nothing;
  perform 1 from private.verification_outcomes o where o.user_id = p_user_id for update;
  if exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified')
     and exists (select 1 from private.member_confirmations where user_id = p_user_id) then
    raise exception 'user is already verified';
  end if;

  insert into private.verification_documents (
    user_id,
    storage_object_path,
    mime_type,
    expires_at
  )
  values (
    p_user_id,
    p_storage_object_path,
    p_mime_type,
    now() + interval '7 days'
  )
  returning id into v_document_id;

  if not exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified') then
    perform private.upsert_verification_outcome(p_user_id, 'pending');
  end if;

  return v_document_id;
end;
$$;

create or replace function public.replace_verification_document(
  p_user_id uuid,
  p_storage_object_path text,
  p_mime_type text
)
returns table (
  document_id uuid,
  replaced_storage_object_path text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_document_id uuid;
  v_replaced_path text;
  v_status private.verification_status;
begin
  if exists (select 1 from private.family_account_links where family_user_id = p_user_id) then
    raise exception 'family account' using errcode = '22023';
  end if;

  if p_storage_object_path is null or btrim(p_storage_object_path) = '' then
    raise exception 'storage_object_path is required';
  end if;

  if p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') then
    raise exception 'unsupported document mime type';
  end if;

  -- Trava consultiva por pessoa: a primeira instrução que toca o banco.
  --
  -- Ela põe as trocas da MESMA pessoa em fila. Sem ela, a segunda troca
  -- esperava a linha do documento antigo, que a primeira já tinha apagado, e
  -- logo depois pedia a linha do resultado — enquanto o operador segurava a
  -- linha do documento novo e esperava a do resultado. As duas transações
  -- ficavam esperando uma pela outra (40P01). Com a trava aqui, a segunda troca
  -- espera o commit da primeira sem segurar linha nenhuma, encontra o documento
  -- NOVO pendente e segue a mesma ordem da decisão: documento, depois resultado.
  --
  -- A chave (`verification_document:<uuid>`) é por pessoa, então trocas de
  -- pessoas diferentes continuam em paralelo. A trava é de transação e sai no
  -- commit/rollback; nada de estado é lido antes dela.
  perform pg_advisory_xact_lock(
    hashtextextended('verification_document:' || p_user_id::text, 0)
  );

  -- Serialização com a decisão do operador.
  --
  -- decide_verification_document (20260821000040, revisada em 20260922153901)
  -- trava primeiro a linha do documento pendente e grava `verified` em
  -- private.verification_outcomes na mesma transação, pelo upsert de
  -- private.upsert_verification_outcome. As duas transações tomam as travas na
  -- MESMA ordem — documento, depois resultado — e nenhuma decisão de estado é
  -- lida antes da trava do resultado, que é o ponto de serialização.
  --
  -- A ordem importa: travar o resultado primeiro (o caminho natural, já que é
  -- a linha da decisão) fecha um deadlock (40P01) com o operador, que segura a
  -- linha do documento enquanto espera a do resultado. A ordem adotada não tem
  -- ciclo: quem chega depois encontra o estado já commitado. A trava consultiva
  -- acima é anterior às duas e não cria ciclo com a decisão, que não a toma.
  perform 1
    from private.verification_documents d
   where d.user_id = p_user_id
     and d.review_status = 'pending'
   for update;

  -- A linha do resultado pode não existir (primeiro envio, sem documento em
  -- análise). O insert garante uma linha para travar, com o mesmo `pending` que
  -- esta função gravaria no fim; `do nothing` preserva a decisão já existente.
  insert into private.verification_outcomes (user_id, status)
  values (p_user_id, 'pending')
  on conflict (user_id) do nothing;

  select o.status into v_status
    from private.verification_outcomes o
   where o.user_id = p_user_id
   for update;

  if v_status = 'verified' and exists (select 1 from private.member_confirmations where user_id = p_user_id) then
    raise exception 'user is already verified';
  end if;

  -- O arquivo anterior ainda não recebeu decisão: a linha sai e o caminho
  -- entra na fila de remoção na MESMA transação. Antes, quem enfileirava era a
  -- action, depois de duas tentativas de `storage.remove`; se o processo
  -- morresse entre o commit da troca e o enqueue, o caminho não ficava nem em
  -- linha nem em fila. A action continua apagando o objeto na hora e, quando o
  -- `storage.remove` funciona, apaga a linha da fila por
  -- complete_verification_document_removal; se a remoção falha, a linha
  -- simplesmente fica para o processador da fila (VERIF-REMOVAL-WORKER). Sem
  -- pendente (a análise já terminou ou nunca começou), a função só registra o
  -- arquivo novo.
  delete from private.verification_documents d
   where d.user_id = p_user_id
     and d.review_status = 'pending'
  returning d.storage_object_path into v_replaced_path;

  if v_replaced_path is not null then
    insert into private.verification_document_removals (storage_object_path)
    values (v_replaced_path)
    on conflict (storage_object_path) do nothing;
  end if;

  insert into private.verification_documents (
    user_id,
    storage_object_path,
    mime_type,
    expires_at
  )
  values (
    p_user_id,
    p_storage_object_path,
    p_mime_type,
    now() + interval '7 days'
  )
  returning id into v_document_id;

  if v_status <> 'verified' then
    perform private.upsert_verification_outcome(p_user_id, 'pending');
  end if;

  return query select v_document_id, v_replaced_path;
end;
$$;

drop function public.decide_verification_document(uuid, text, text, uuid);

create function public.decide_verification_document(
  p_document_id uuid,
  p_decision text,
  p_reason text,
  p_operator_user_id uuid,
  p_eligibility_class text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.verification_documents;
  v_locality_id uuid;
  v_email text;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected';
  end if;

  if (p_decision = 'approved' and (p_eligibility_class is null or p_eligibility_class not in ('active_federal_military', 'veteran', 'military_pensioner')))
     or (p_decision = 'rejected' and p_eligibility_class is not null) then
    raise exception 'eligibility class is required' using errcode = '22023';
  end if;

  if p_decision = 'rejected' and (p_reason is null or btrim(p_reason) = '') then
    raise exception 'a rejection requires a reason';
  end if;

  if not public.is_current_user_operator(p_operator_user_id) then
    raise exception 'only operators can decide verification documents';
  end if;

  select * into v_row
    from private.verification_documents
    where id = p_document_id
    for update;

  if not found then
    raise exception 'document not found';
  end if;

  if v_row.review_status <> 'pending' then
    raise exception 'document already reviewed';
  end if;

  if v_row.expires_at <= now() then
    raise exception 'document already expired; no decision possible';
  end if;

  perform 1 from private.verification_outcomes where user_id = v_row.user_id for update;
  if p_decision = 'approved' then
    select locality_id into v_locality_id
    from public.locality_memberships
    where user_id = v_row.user_id
    order by locality_id asc
    limit 1;

    -- ADR-20260922-aprovacao-por-identidade-sem-cidade: sem cidade a aprovacao
    -- NAO falha mais. O documento e aprovado com reviewed_locality_id nulo, o
    -- resultado vira verified, e membership e perfil ficam para
    -- provision_member_locality, quando a pessoa escolher a cidade — o mesmo
    -- caminho do CPF aprovado.

    update private.verification_documents
      set review_status = 'approved',
          reviewed_by = p_operator_user_id,
          reviewed_at = now(),
          reviewed_locality_id = v_locality_id,
          purge_state = null
      where id = p_document_id;

    perform private.upsert_verification_outcome(v_row.user_id, 'verified'::private.verification_status, p_eligibility_class::private.eligibility_class);
    insert into private.member_confirmations (user_id, method) values (v_row.user_id, 'document') on conflict do nothing;

    if v_locality_id is not null then
      insert into public.locality_memberships (user_id, locality_id)
      values (v_row.user_id, v_locality_id)
      on conflict (user_id, locality_id) do nothing;

      insert into public.profiles (user_id, display_name, visibility, consent_version, consented_at)
      values (
        v_row.user_id,
        'Membro',
        'locality_members'::public.profile_visibility,
        1,
        now()
      )
      on conflict (user_id) do update
        set visibility = 'locality_members'::public.profile_visibility,
            consent_version = greatest(profiles.consent_version, excluded.consent_version),
            consented_at = coalesce(profiles.consented_at, excluded.consented_at);
    end if;

    select u.email into v_email
    from auth.users u
    where u.id = v_row.user_id;

    if v_email is not null and v_email <> '' then
      insert into public.outbox (recipient, channel, type, payload)
      values (
        v_email,
        'email',
        'verification_decision',
        jsonb_build_object(
          'user_id', v_row.user_id,
          'status', 'approved'
        )
      );
    end if;
  else
    update private.verification_documents
      set review_status = 'rejected',
          reviewed_by = p_operator_user_id,
          reviewed_at = now(),
          reviewed_locality_id = (select locality_id from public.locality_memberships where user_id = v_row.user_id limit 1),
          rejection_reason = p_reason
      where id = p_document_id;

    if not exists (select 1 from private.verification_outcomes where user_id = v_row.user_id and status = 'verified') then
      perform private.upsert_verification_outcome(v_row.user_id, 'rejected'::private.verification_status);
    end if;

    select u.email into v_email
    from auth.users u
    where u.id = v_row.user_id;

    if v_email is not null and v_email <> '' then
      insert into public.outbox (recipient, channel, type, payload)
      values (
        v_email,
        'email',
        'verification_decision',
        jsonb_build_object(
          'user_id', v_row.user_id,
          'status', 'rejected',
          'still_verified', exists (select 1 from private.verification_outcomes where user_id = v_row.user_id and status = 'verified')
        )
      );
    end if;
  end if;
end;
$$;

revoke all on function public.decide_verification_document(uuid, text, text, uuid, text) from public;
revoke all on function public.decide_verification_document(uuid, text, text, uuid, text) from anon;
revoke all on function public.decide_verification_document(uuid, text, text, uuid, text) from authenticated;
grant execute on function public.decide_verification_document(uuid, text, text, uuid, text) to service_role;

-- Serializa as ações do operador com uma aprovação concorrente.
create or replace function public.operator_reprocess_verification(p_user_id uuid, p_operator_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_user_id), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from private.verification_outcomes where user_id = p_user_id for update;
  if exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified') then
    raise exception 'user already verified' using errcode = '22023';
  end if;
  perform public.verification_reconcile_step(p_user_id);
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_user_id, 'verification_reprocessed', 'user', p_user_id);
end;
$$;

create or replace function public.operator_reject_pending(p_user_id uuid, p_operator_user_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_user_id), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from private.verification_outcomes where user_id = p_user_id for update;
  perform public.reject_pending_user(p_user_id, p_operator_user_id, p_reason);
  insert into public.operator_actions(actor_id, action, target_type, target_id, reason)
    values (p_operator_user_id, 'admission_rejected', 'user', p_user_id, left(p_reason, 1000));
end;
$$;

create or replace function public.list_verification_queue()
returns table (
  user_id uuid,
  display_name text,
  status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    v.user_id,
    p.display_name,
    v.status::text,
    v.created_at
  from private.verification_outcomes v
  left join public.profiles p on p.user_id = v.user_id
  where v.status in ('pending', 'temporary_error', 'rejected') or exists (select 1 from private.verification_documents d where d.user_id = v.user_id and d.review_status = 'pending' and d.expires_at > now())
  order by v.created_at asc;
$$;
