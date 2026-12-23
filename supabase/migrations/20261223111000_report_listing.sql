-- Denúncia de anúncio (`listing`) e marca de moderação própria.
--
-- O valor 'listing' do enum veio em 20261223110000, porque `alter type ...
-- add value` não pode ser usado na transação que o cria. Aqui entram a marca
-- de moderação (separada do status do anunciante), a leitura por
-- `private.can_read_listing` atualizada, o bloqueio de autorrelato, a policy de
-- INSERT e as versões vigentes de `list_open_reports` e `resolve_report`.
--
-- Ocultar NÃO mexe no status do anúncio: a história de status continua sendo a
-- do anunciante e pausar/reativar não remove a restrição. A trilha da decisão
-- fica em `reports` (resolved_*) e `operator_actions` (report_hide/remove).

-- ── Marca de moderação, separada de status ───────────────────────────────────

alter table public.listings
  add column moderation_hidden boolean not null default false,
  add column moderation_hidden_at timestamptz,
  add column moderation_hidden_by uuid references auth.users (id) on delete set null;

create index listings_moderation_hidden_idx
  on public.listings (created_at desc)
  where moderation_hidden;

-- Membro nunca escreve a marca por INSERT/UPDATE direto. O caminho privilegiado
-- (resolve_report, security definer) roda como o dono da função e não é
-- bloqueado; nem o operador escreve direto, para não reexibir o próprio anúncio
-- nem pular a auditoria.
create function private.listings_moderation_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.moderation_hidden
       or new.moderation_hidden_at is not null
       or new.moderation_hidden_by is not null then
      raise exception 'listing moderation flag is operator-only'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.moderation_hidden is distinct from old.moderation_hidden
     or new.moderation_hidden_at is distinct from old.moderation_hidden_at
     or new.moderation_hidden_by is distinct from old.moderation_hidden_by then
    if current_user = 'authenticated' then
      raise exception 'listing moderation flag is operator-only'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.listings_moderation_guard() from public, anon, authenticated, service_role;

create trigger listings_moderation_guard
before insert or update on public.listings
for each row execute function private.listings_moderation_guard();

-- O dono também não apaga o anúncio ocultado: recriar com o mesmo id tiraria a
-- marca e a evidência. A exclusão de conta roda como dono da tabela e segue livre.
create function private.listings_moderation_delete_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.moderation_hidden and current_user = 'authenticated' then
    raise exception 'listing under moderation' using errcode = '42501';
  end if;
  return old;
end;
$$;

revoke all on function private.listings_moderation_delete_guard() from public, anon, authenticated, service_role;

create trigger listings_moderation_delete_guard
before delete on public.listings
for each row execute function private.listings_moderation_delete_guard();

-- ── A única porta de leitura de anúncio ──────────────────────────────────────

create or replace function private.can_read_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.listings l
     where l.id = p_listing_id
       and (
         l.owner_user_id = (select auth.uid())
         or (
           l.status = 'active'
           and not l.moderation_hidden
           and (
             (
               l.community_id is not null
               and exists (
                 select 1
                   from public.community_memberships cm
                  where cm.community_id = l.community_id
                    and cm.user_id = (select auth.uid())
                    and cm.status = 'approved'
               )
             )
             or (
               l.locality_id is not null
               and (
                 exists (
                   select 1
                     from public.locality_memberships lm
                    where lm.locality_id = l.locality_id
                      and lm.user_id = (select auth.uid())
                 )
                 or private.has_current_locality()
               )
             )
           )
         )
       )
  );
$$;

revoke all on function private.can_read_listing(uuid) from public, anon;
grant execute on function private.can_read_listing(uuid) to authenticated, service_role;

-- A mesma regra para outra pessoa: alerta de imóvel não avisa anúncio ocultado.
create or replace function private.can_user_read_listing(p_user_id uuid, p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.listings l
     where l.id = p_listing_id
       and (
         l.owner_user_id = p_user_id
         or (
           l.status = 'active'
           and not l.moderation_hidden
           and (
             (
               l.community_id is not null
               and exists (
                 select 1
                   from public.community_memberships cm
                  where cm.community_id = l.community_id
                    and cm.user_id = p_user_id
                    and cm.status = 'approved'
               )
             )
             or (
               l.locality_id is not null
               and exists (
                 select 1
                   from public.locality_memberships lm
                  where lm.locality_id = l.locality_id
                    and lm.user_id = p_user_id
               )
             )
           )
         )
       )
  );
$$;

revoke all on function private.can_user_read_listing(uuid, uuid) from public, anon;
grant execute on function private.can_user_read_listing(uuid, uuid) to authenticated, service_role;

-- ── Autorrelato bloqueado em todos os alvos ──────────────────────────────────

create or replace function private.reports_block_self()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
begin
  case new.target_type::text
    when 'post' then
      select user_id into v_owner_id
      from public.posts where id = new.target_id;
    when 'comment' then
      select user_id into v_owner_id
      from public.comments where id = new.target_id;
    when 'group' then
      select owner_user_id into v_owner_id
      from public.groups where id = new.target_id;
    when 'message' then
      select sender_id into v_owner_id
      from public.dm_messages where id = new.target_id;
    when 'recommendation_request' then
      select author_id into v_owner_id
      from public.recommendation_requests where id = new.target_id;
    when 'recommendation_reply' then
      select author_id into v_owner_id
      from public.recommendation_replies where id = new.target_id;
    when 'provider_neighbor_note' then
      select author_user_id into v_owner_id
      from public.provider_neighbor_notes where id = new.target_id;
    when 'listing' then
      select owner_user_id into v_owner_id
      from public.listings where id = new.target_id;
    else
      v_owner_id := null;
  end case;

  -- Só responde a quem denuncia em nome próprio: com o id de outra pessoa, esta
  -- mensagem confirmaria o dono de um conteúdo que o membro não lê.
  if v_owner_id is not null and v_owner_id = new.reporter_user_id
     and ((select auth.uid()) is null or (select auth.uid()) = new.reporter_user_id) then
    raise exception 'cannot report your own content';
  end if;

  return new;
end;
$$;

-- A policy roda com os privilégios do membro, que não lê `moderation_hidden`.
-- Citar a coluna nela negaria toda denúncia; por isso a conferência mora aqui.
create function private.can_report_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.listings l
     where l.id = p_listing_id
       and l.status = 'active'
       and not l.moderation_hidden
  ) and private.can_read_listing(p_listing_id);
$$;

revoke all on function private.can_report_listing(uuid) from public, anon;
grant execute on function private.can_report_listing(uuid) to authenticated;

-- ── Policy de INSERT: alvo listing exige anúncio ativo e legível ─────────────
--
-- Mantém o MESMO nome e a MESMA contagem de policies (o guarda de regressão
-- conta policies por tabela). Para listing, o alvo precisa estar ativo, não
-- ocultado e legível pela porta única; inexistente e fora de alcance caem na
-- mesma negativa genérica de RLS, sem confirmar existência nem conteúdo.

alter policy reports_insert_authenticated
on public.reports
with check (
  reporter_user_id = (select auth.uid())
  and (
    case
      when target_type = 'listing' then
        private.can_report_listing(target_id)
      else
        exists (
          select 1
            from public.locality_memberships
           where locality_memberships.user_id = (select auth.uid())
        )
        or (
          private.is_provider_account((select auth.uid()))
          and target_type = 'message'
        )
    end
  )
  and not public.is_account_suspended((select auth.uid()))
  and not private.account_deletion_requested((select auth.uid()))
);

-- ── Triagem do operador: o anúncio entra com título e dono ───────────────────

create or replace function public.list_open_reports()
returns table (
  id uuid,
  target_type public.report_target_type,
  target_id uuid,
  reason text,
  created_at timestamptz,
  target_excerpt text,
  target_author_name text,
  open_reports_on_target integer,
  report_category text,
  review_due_at timestamptz,
  open_families_on_target integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    r.target_type,
    r.target_id,
    r.reason,
    r.created_at,
    left(t.excerpt, 240) as target_excerpt,
    pr.display_name as target_author_name,
    (
      select count(*)::int
      from public.reports dup
      where dup.target_type = r.target_type
        and dup.target_id = r.target_id
        and dup.status = 'open'
    ) as open_reports_on_target,
    r.category as report_category,
    d.due_at as review_due_at,
    case
      when r.target_type::text = 'provider_profile' then (
        select count(distinct coalesce(private.family_key(f.reporter_user_id), f.id))::int
        from public.reports f
        where f.target_type = r.target_type
          and f.target_id = r.target_id
          and f.status = 'open'
      )
      else null
    end as open_families_on_target
  from public.reports r
  left join private.report_review_deadlines d on d.report_id = r.id
  left join lateral (
    select
      case r.target_type::text
        when 'post' then
          (select p.content from public.posts p where p.id = r.target_id)
        when 'comment' then
          (select c.content from public.comments c where c.id = r.target_id)
        when 'group' then
          (select g.name from public.groups g where g.id = r.target_id)
        when 'message' then
          (select m.content from public.dm_messages m where m.id = r.target_id)
        when 'recommendation_request' then
          (select q.title from public.recommendation_requests q where q.id = r.target_id)
        when 'recommendation_reply' then
          (select y.body from public.recommendation_replies y where y.id = r.target_id)
        when 'provider_neighbor_note' then
          (select z.body from public.provider_neighbor_notes z where z.id = r.target_id)
        when 'provider_profile' then
          (select b.display_name from public.provider_profiles b where b.id = r.target_id)
        when 'provider_referral_note' then
          (select z.body from public.provider_referrals z where z.id = r.target_id)
        when 'listing' then
          (select l.title from public.listings l where l.id = r.target_id)
        else null
      end as excerpt,
      case r.target_type::text
        when 'post' then
          (select p.user_id from public.posts p where p.id = r.target_id)
        when 'comment' then
          (select c.user_id from public.comments c where c.id = r.target_id)
        when 'group' then
          (select g.owner_user_id from public.groups g where g.id = r.target_id)
        when 'message' then
          (select m.sender_id from public.dm_messages m where m.id = r.target_id)
        when 'recommendation_request' then
          (select q.author_id from public.recommendation_requests q where q.id = r.target_id)
        when 'recommendation_reply' then
          (select y.author_id from public.recommendation_replies y where y.id = r.target_id)
        when 'provider_neighbor_note' then
          (select z.author_user_id from public.provider_neighbor_notes z where z.id = r.target_id)
        when 'provider_profile' then
          (select b.owner_user_id from public.provider_profiles b where b.id = r.target_id)
        when 'listing' then
          (select l.owner_user_id from public.listings l where l.id = r.target_id)
        else null
      end as author_id
  ) t on true
  left join public.profiles pr on pr.user_id = t.author_id
  where r.status = 'open'
  order by (r.category is distinct from 'seguranca'), (d.due_at is null), d.due_at, r.created_at asc;
$$;

revoke all on function public.list_open_reports() from public, anon, authenticated;
grant execute on function public.list_open_reports() to service_role;

-- ── Resolução: listing oculta pela marca de moderação, sem mexer no status ───

create or replace function public.resolve_report(
  p_report_id uuid, p_operator_user_id uuid, p_action text, p_note text default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_report public.reports;
  v_table text;
  v_author_column text;
  v_author uuid;
  v_rows integer;
  v_family uuid;
  v_provider_id uuid;
begin
  if not coalesce(public.is_current_user_operator(p_operator_user_id), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('hide','dismiss','remove')
    or char_length(p_note) > 1000 then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  select * into v_report from public.reports where id = p_report_id and status = 'open' for update;
  if not found then raise exception 'already resolved' using errcode = 'P0002'; end if;
  case v_report.target_type::text
    when 'post' then v_table := 'public.posts'; v_author_column := 'user_id';
    when 'comment' then v_table := 'public.comments'; v_author_column := 'user_id';
    when 'group' then v_table := 'public.groups'; v_author_column := 'owner_user_id';
    when 'message' then v_table := 'public.dm_messages'; v_author_column := 'sender_id';
    when 'recommendation_request' then v_table := 'public.recommendation_requests'; v_author_column := 'author_id';
    when 'recommendation_reply' then v_table := 'public.recommendation_replies'; v_author_column := 'author_id';
    when 'provider_profile' then v_table := 'public.provider_profiles'; v_author_column := 'owner_user_id';
    when 'provider_neighbor_note' then v_table := 'public.provider_neighbor_notes'; v_author_column := 'author_user_id';
    when 'provider_referral_note' then v_table := 'public.provider_referrals'; v_author_column := 'author_user_id';
    when 'listing' then v_table := 'public.listings'; v_author_column := 'owner_user_id';
    else raise exception 'unsupported target' using errcode = '22023';
  end case;
  if v_report.target_type::text = 'provider_referral_note' and p_action in ('hide','remove') then
    select author_user_id, provider_id into v_author, v_provider_id
    from public.provider_referrals where id = v_report.target_id;
    if found then
      -- Mesma ordem da remoção comunitária: ficha antes das indicações.
      perform 1 from public.provider_profiles where id = v_provider_id for key share;
      v_family := private.lock_provider_referral_family(v_author);
    end if;
  end if;
  -- Tabela e coluna vêm apenas da lista fixa acima, nunca de entrada do cliente.
  execute format('select %I from %s where id = $1 for update',v_author_column,v_table)
    into v_author using v_report.target_id;
  -- EXECUTE não muda FOUND: a existência do alvo vem do row_count (o dono pode ser nulo).
  get diagnostics v_rows = row_count;
  if p_action in ('hide','remove') then
    if v_rows = 0 then raise exception 'target missing' using errcode = 'P0002'; end if;
    -- Remoção lógica preserva vínculos, respostas e evidência; o alvo sai da comunidade pela RLS.
    if v_report.target_type::text = 'provider_referral_note' then
      update public.provider_referrals r
      set note_hidden = r.note_hidden or p_action = 'hide', removed = r.removed or p_action = 'remove'
      where r.provider_id = v_provider_id
        and (r.id = v_report.target_id or (
          p_action = 'hide' and r.body is not null and not r.note_hidden
          and private.family_key(r.author_user_id) = v_family
        ));

      insert into private.provider_referral_moderation as m (provider_id, family_id, removed)
      values (v_provider_id, v_family, p_action = 'remove')
      on conflict (provider_id, family_id) do update set removed = m.removed or excluded.removed;
    elsif v_report.target_type::text = 'listing' then
      -- Ocultar é marca de moderação própria: status do anunciante não muda.
      update public.listings
         set moderation_hidden = true,
             moderation_hidden_at = coalesce(moderation_hidden_at, now()),
             moderation_hidden_by = coalesce(moderation_hidden_by, p_operator_user_id)
       where id = v_report.target_id;
    else
      execute format('update %s set is_deleted = true where id = $1',v_table) using v_report.target_id;
    end if;
  end if;
  update public.reports set status='resolved', resolved_by=p_operator_user_id,
    resolved_at=now(), operator_note=nullif(btrim(p_note),'') where id=p_report_id;
  insert into public.operator_actions(actor_id,action,target_type,target_id,reason)
    values(p_operator_user_id,'report_' || p_action,'report',p_report_id,nullif(btrim(p_note),''));
  insert into public.notifications(recipient_user_id,actor_user_id,type,action,target_type,target_id)
    values(v_report.reporter_user_id,null,'report_resolved','resolved','report',p_report_id);
  if v_author is not null then
    -- Sem id da denúncia, denunciante, justificativa ou ator na linha que o autor pode ler.
    insert into public.notifications(recipient_user_id,actor_user_id,type,action,target_type,target_id)
      values(v_author,null,'moderation_decision',p_action,'user',v_author);
  end if;
end;
$$;
revoke all on function public.resolve_report(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.resolve_report(uuid,uuid,text,text) to service_role;
