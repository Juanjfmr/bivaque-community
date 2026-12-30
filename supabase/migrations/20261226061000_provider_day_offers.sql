-- F07 — "O que tem hoje": o dono avisa o que tem para hoje, de graça, e some sozinho.
--
-- Uma oferta no ar por negócio, válida só no dia da cidade dele. É texto do dono, sem
-- telefone: quem quer pede pelo contato que a página já libera. A lista não lê dinheiro
-- nem alcance pago (ADR-20260820-alcance-pago, itens 4 e 7): nada aqui se compra.
--
-- Escrita só pelas funções, com a trava do dono (`assert_business_page_owner`) e o nível
-- 2. Leitura pela RLS: quem é da cidade e enxerga a ficha, só enquanto está no ar.
--
-- Provado em supabase/tests/provider-day-offers.sql.

create table public.provider_day_offers (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles (id) on delete cascade,
  offer_day date not null,
  body text not null check (body = btrim(body) and char_length(body) between 5 and 80),
  price_text text check (price_text = btrim(price_text) and char_length(price_text) between 1 and 20),
  -- Retirada pelo dono ou trocada por outra.
  withdrawn boolean not null default false,
  -- Retirada pela moderação (`resolve_report`).
  is_deleted boolean not null default false,
  -- Relógio, não a transação: a ordem entre duas trocas nunca empata.
  created_at timestamptz not null default clock_timestamp(),
  -- Oito dígitos seguidos, com ou sem separador, são telefone.
  constraint provider_day_offers_no_phone
    check (body || ' ' || coalesce(price_text, '') !~ '([0-9][[:space:]().+-]*){8,}')
);

comment on table public.provider_day_offers is
  'O que o negócio tem hoje. Vence no fim do dia da cidade dele; o dono pode repetir o último.';

create unique index provider_day_offers_one_live
  on public.provider_day_offers (provider_id) where not withdrawn;
create index provider_day_offers_provider_idx
  on public.provider_day_offers (provider_id, created_at desc);
create index provider_day_offers_day_idx
  on public.provider_day_offers (offer_day) where not withdrawn and not is_deleted;

alter table public.provider_day_offers enable row level security;
alter table public.provider_day_offers force row level security;

create trigger a_level_two_business
before insert on public.provider_day_offers
for each row execute function private.level_two_business();

-- ── leitura ─────────────────────────────────────────────────────────────────
-- No ar hoje, na cidade de quem lê, em ficha visível, sem relato de segurança aberto e
-- sem bloqueio de quem lê ao dono.
create function private.can_read_day_offer(p_offer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.provider_day_offers o
      join public.provider_profiles p on p.id = o.provider_id
     where o.id = p_offer_id
       and not o.withdrawn
       and not o.is_deleted
       and o.offer_day = private.provider_today(o.provider_id)
       and private.provider_referral_locality(o.provider_id) is not null
       and o.provider_id not in (select public.hidden_provider_ids())
       and not exists (
         select 1 from public.dm_blocks b
          where b.blocker_user_id = (select auth.uid())
            and b.blocked_user_id = p.owner_user_id
       )
  );
$$;

revoke all on function private.can_read_day_offer(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.can_read_day_offer(uuid) to authenticated;

create policy provider_day_offers_select_live
on public.provider_day_offers
for select
to authenticated
using (private.can_read_day_offer(id));

revoke all on table public.provider_day_offers from public, anon, authenticated, service_role;
grant select (id, provider_id, offer_day, body, price_text, created_at)
  on public.provider_day_offers to authenticated;
-- O painel do operador lê o texto denunciado, mesmo depois do dia.
grant select on public.provider_day_offers to service_role;

-- As do bairro de quem lê primeiro, depois as mais novas. Nunca por dinheiro.
create function public.list_day_offers(p_locality_id uuid)
returns table (
  id uuid,
  provider_id uuid,
  display_name text,
  neighborhood text,
  body text,
  price_text text,
  mine boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select o.id, p.id, p.display_name, n.name, o.body, o.price_text,
    p.owner_user_id is not distinct from (select auth.uid())
  from public.provider_day_offers o
  join public.provider_profiles p on p.id = o.provider_id
  -- Como na busca (F02): só quem atende um único bairro mostra bairro.
  cross join lateral (
    select case when cardinality(p.neighborhoods_served) = 1 then p.neighborhoods_served[1] end as name
  ) n
  where o.offer_day between current_date - 1 and current_date + 1
    and exists (
      select 1 from public.provider_reach r
      where r.provider_id = p.id and r.active and r.scope_type = 'locality'
        and r.scope_id = p_locality_id
    )
  order by
    (p.owner_user_id is not distinct from (select auth.uid())) desc,
    (lower(n.name) = lower(public.get_profile_neighborhood((select auth.uid())))) desc nulls last,
    o.created_at desc, o.id
  limit 20;
$$;

-- A última do próprio negócio, no ar ou não, para o dono retirar ou repetir.
create function public.read_own_day_offer(p_provider_id uuid)
returns table (id uuid, body text, price_text text, live boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_provider_profile(p_provider_id) then
    raise exception 'only the owner may read this offer' using errcode = '42501';
  end if;
  return query
  select o.id, o.body, o.price_text,
    not o.withdrawn and o.offer_day = private.provider_today(p_provider_id)
  from public.provider_day_offers o
  where o.provider_id = p_provider_id and not o.is_deleted
  order by o.created_at desc, o.id
  limit 1;
end;
$$;

-- ── escrita ─────────────────────────────────────────────────────────────────

create function public.publish_day_offer(p_provider_id uuid, p_body text, p_price text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_id uuid;
begin
  perform private.assert_business_page_owner(p_provider_id);
  -- Dois envios juntos entram em fila: o segundo troca o primeiro.
  perform 1 from public.provider_profiles where id = p_provider_id for update;
  v_today := private.provider_today(p_provider_id);
  if exists (
    select 1 from public.provider_day_offers o
     where o.provider_id = p_provider_id and o.offer_day = v_today and o.is_deleted
  ) then
    raise exception 'day offer removed by moderation' using errcode = '42501';
  end if;
  if (select count(*) from public.provider_day_offers o
       where o.provider_id = p_provider_id and o.offer_day = v_today) >= 10 then
    raise exception 'day offer limit' using errcode = 'P0001', hint = 'day_offer_limit';
  end if;
  update public.provider_day_offers set withdrawn = true
   where provider_id = p_provider_id and not withdrawn;
  -- O que passou de 30 dias sai, menos o que tem denúncia por decidir.
  delete from public.provider_day_offers o
   where o.provider_id = p_provider_id
     and o.offer_day < v_today - 30
     and not exists (
       select 1 from public.reports r
        where r.target_type = 'provider_day_offer' and r.target_id = o.id and r.status = 'open'
     );
  insert into public.provider_day_offers (provider_id, offer_day, body, price_text)
  values (p_provider_id, v_today, btrim(p_body), nullif(btrim(p_price), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.withdraw_day_offer(p_provider_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_business_page_owner(p_provider_id);
  update public.provider_day_offers set withdrawn = true
   where provider_id = p_provider_id and not withdrawn;
end;
$$;

revoke all on function public.list_day_offers(uuid),
  public.read_own_day_offer(uuid),
  public.publish_day_offer(uuid, text, text),
  public.withdraw_day_offer(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_day_offers(uuid),
  public.read_own_day_offer(uuid),
  public.publish_day_offer(uuid, text, text),
  public.withdraw_day_offer(uuid)
  to authenticated;

-- ── denúncia ────────────────────────────────────────────────────────────────
-- Corpos vigentes de 20261223111000_report_listing.sql; só entra o alvo novo. Ocultar e
-- remover tiram a oferta do ar e o negócio não publica outra no mesmo dia.

alter policy reports_insert_authenticated
on public.reports
with check (
  reporter_user_id = (select auth.uid())
  and (
    case target_type::text
      when 'listing' then private.can_report_listing(target_id)
      when 'provider_day_offer' then private.can_read_day_offer(target_id)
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

CREATE OR REPLACE FUNCTION private.reports_block_self()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    when 'provider_day_offer' then
      select p.owner_user_id into v_owner_id
      from public.provider_day_offers o
      join public.provider_profiles p on p.id = o.provider_id
      where o.id = new.target_id;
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
$function$;

CREATE OR REPLACE FUNCTION public.list_open_reports()
 RETURNS TABLE(id uuid, target_type report_target_type, target_id uuid, reason text, created_at timestamp with time zone, target_excerpt text, target_author_name text, open_reports_on_target integer, report_category text, review_due_at timestamp with time zone, open_families_on_target integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        when 'provider_day_offer' then
          (select concat_ws(', ', o.body, o.price_text) from public.provider_day_offers o where o.id = r.target_id)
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
        when 'provider_day_offer' then
          (select b.owner_user_id from public.provider_day_offers o
             join public.provider_profiles b on b.id = o.provider_id where o.id = r.target_id)
        else null
      end as author_id
  ) t on true
  left join public.profiles pr on pr.user_id = t.author_id
  where r.status = 'open'
  order by (r.category is distinct from 'seguranca'), (d.due_at is null), d.due_at, r.created_at asc;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_report(p_report_id uuid, p_operator_user_id uuid, p_action text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- A oferta não tem autor próprio: o dono é o da ficha, lido logo abaixo.
    when 'provider_day_offer' then v_table := 'public.provider_day_offers'; v_author_column := 'provider_id';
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
  if v_report.target_type::text = 'provider_day_offer' then
    select owner_user_id into v_author from public.provider_profiles where id = v_author;
  end if;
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
$function$;
