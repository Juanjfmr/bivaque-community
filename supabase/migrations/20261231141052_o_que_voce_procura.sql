-- "O que você procura" (F09 R15, F10 R7): apareceu um desapego que combina com um
-- pedido aberto da própria pessoa ("Procuro berço", "Quero comprar sofá usado").
--
-- O pedido é a pergunta que ela já fez na Comunidade; nada novo é guardado sobre
-- o que ela procura. A comparação usa só os dois títulos, aqui no banco. Quem
-- anuncia não fica sabendo. O aviso não diz bairro: pode ser vila.

-- ── 1. a preferência ────────────────────────────────────────────────────────

alter table public.notification_preferences
  add column wanted_items boolean not null default true;

alter table public.notification_channel_preferences
  drop constraint notification_channel_preferences_notification_type_check;

alter table public.notification_channel_preferences
  add constraint notification_channel_preferences_notification_type_check
  check (
    notification_type in (
      'comments', 'events', 'mentions', 'messages', 'product_news', 'indications', 'reminders',
      'wanted_items'
    )
  );

create or replace function private.notification_type_key(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_type = 'comment' then 'comments'
    when p_type in ('event_rsvp', 'event_change', 'event_reminder') then 'events'
    when p_type = 'direct_message' then 'messages'
    when p_type = 'product_news' then 'product_news'
    when p_type in ('recommendation_request', 'indications_digest') then 'indications'
    when p_type = 'reminder' then 'reminders'
    when p_type = 'wanted_item' then 'wanted_items'
    else null
  end;
$$;

create or replace function private.notification_type_enabled(p_type text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then true
    when private.notification_type_key(p_type) is null then true
    when private.notification_type_key(p_type) = 'comments' then coalesce(
      (select np.comments from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'events' then coalesce(
      (select np.events from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'messages' then coalesce(
      (select np.messages from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'mentions' then coalesce(
      (select np.mentions from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'product_news' then coalesce(
      (select np.product_news from public.notification_preferences np where np.user_id = p_user_id),
      false
    )
    when private.notification_type_key(p_type) = 'indications' then coalesce(
      (select np.indications from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'reminders' then coalesce(
      (select np.reminders from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'wanted_items' then coalesce(
      (select np.wanted_items from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    else true
  end;
$$;

-- ── 2. o registro ───────────────────────────────────────────────────────────
-- O mesmo dos lembretes: uma linha por pessoa e anúncio, já coberta pela exclusão
-- da conta e pela limpeza de um ano.

alter table private.reminder_deliveries
  drop constraint reminder_deliveries_kind_check;
alter table private.reminder_deliveries
  add constraint reminder_deliveries_kind_check
  check (kind in ('provider_call', 'listing_check', 'moving_step', 'wanted_item'));

-- ── 3. o que combina ────────────────────────────────────────────────────────

-- As palavras de um título, sem acento nem plural, com os nomes compostos e os
-- apelidos das coisas numa palavra só ("guarda-roupa", "tv", "bike").
create function private.item_words(p_title text)
returns text[]
language sql
stable
set search_path = ''
as $$
  with t as (
    select pg_catalog.lower(extensions.unaccent(coalesce(p_title, ''))) as v
  ), t2 as (
    select pg_catalog.regexp_replace(
             pg_catalog.regexp_replace(
               pg_catalog.regexp_replace(
                 pg_catalog.regexp_replace(
                   pg_catalog.regexp_replace(
                     pg_catalog.regexp_replace(v, '\mguarda[ -]?roupas?\M', 'guardaroupa', 'g'),
                     '\m(maquinas? de lavar( roupas?)?|lavadoras?)\M', 'lavadora', 'g'),
                   '\mmicro[ -]?ondas\M', 'microonda', 'g'),
                 '\mcarrinhos? de bebe\M', 'carrinhodebebe', 'g'),
               '\m(tvs?|televisao|televisor(es)?|televisoes)\M', 'televisao', 'g'),
             '\mbikes?\M', 'bicicleta', 'g') as v
      from t
  )
  select coalesce(pg_catalog.array_agg(w.word order by w.n), '{}'::text[])
    from (
      select pg_catalog.regexp_replace(
               pg_catalog.regexp_replace(m.word, 'oes$', 'ao'), '([a-z]{3,})s$', '\1') as word,
             m.n
        from t2,
             pg_catalog.regexp_split_to_table(t2.v, '[^a-z0-9]+') with ordinality as m (word, n)
       where pg_catalog.length(m.word) >= 3
    ) w;
$$;

-- A coisa que o pedido quer comprar, ou vazio quando não é pedido de compra:
-- serviço ("consertar geladeira"), aluguel e quem está vendendo ficam fora.
-- Com coisa conhecida no título valem só elas; sem, a primeira palavra que não é
-- do jeito de pedir. Assim "cama de casal" não combina com "toalha de casal".
create function private.wanted_item_words(p_title text)
returns text[]
language sql
stable
set search_path = ''
as $$
  with q as (
    select pg_catalog.btrim(pg_catalog.lower(extensions.unaccent(coalesce(p_title, '')))) as v,
           private.item_words(p_title) as words
  ), known as (
    select q.v, q.words, array(
      select w.word from pg_catalog.unnest(q.words) with ordinality as w (word, n)
       where w.word in (
         'sofa', 'mesa', 'cadeira', 'poltrona', 'armario', 'guardaroupa', 'cama', 'colchao',
         'geladeira', 'freezer', 'fogao', 'lavadora', 'microonda', 'televisao', 'ventilador',
         'tapete', 'cortina', 'estante', 'rack', 'comoda', 'berco', 'carrinhodebebe',
         'brinquedo', 'livro', 'bicicleta', 'patin', 'skate', 'esteira', 'farda', 'uniforme',
         'celular', 'notebook'
       )
       order by w.n
    ) as things
    from q
  )
  select case
    when k.v ~ '(consert|arrum|instal|\mlimp(ar|a|eza)\M|\malug|\mmont(ar|ador|agem)|\mvendo\M|\mdoo\M)'
      then '{}'::text[]
    when not (
      k.v ~ '(\mcompr(ar|o|a)\M|\mseminov|\musad[oa]s?\M|\mde segunda mao\M|\mdesapegos?\M)'
      or (k.v ~ '^(procuro|quero)\M' and pg_catalog.cardinality(k.things) > 0)
    ) then '{}'::text[]
    when pg_catalog.cardinality(k.things) > 0 then k.things
    else array(
      select w.word from pg_catalog.unnest(k.words) with ordinality as w (word, n)
       where w.word not in (
         'procuro', 'quero', 'comprar', 'compro', 'compra', 'usado', 'usada', 'seminovo',
         'seminova', 'para', 'pra', 'por', 'com', 'uma', 'alguem', 'vende', 'vendendo', 'vendem',
         'vender', 'tem', 'algum', 'alguma', 'preciso', 'desapego', 'familia', 'manau', 'estado',
         'bom', 'boa', 'onde', 'quem', 'aqui', 'segunda', 'mao', 'novo', 'nova', 'gostaria',
         'queria', 'que', 'meu', 'minha', 'barato', 'barata'
       )
       order by w.n
       limit 1
    )
  end
  from known k;
$$;

-- O anúncio tem a coisa? Palavra igual; de cinco letras em diante, também o
-- começo ("farda" acha "fardamento").
create function private.wanted_item_matches(p_wanted text[], p_listing_title text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
      from pg_catalog.unnest(p_wanted) w (word)
      join pg_catalog.unnest(private.item_words(p_listing_title)) t (word)
        on t.word = w.word
        or (pg_catalog.length(w.word) >= 5 and pg_catalog.starts_with(t.word, w.word))
  );
$$;

-- Três por dia: o mesmo teto dos pedidos de indicação.
create function private.wanted_item_daily_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 3::integer;
$$;

-- ── 4. o envio ──────────────────────────────────────────────────────────────
--
-- Anúncio das últimas 24 h, publicado depois do pedido; pedido aberto dos últimos
-- 90 dias; os dois da cidade em que a pessoa mora hoje (o vínculo com a cidade de
-- onde ela saiu ainda lê, mas não avisa). Só chega o que ela pode abrir. O
-- ator é quem anuncia, para um bloqueio posterior esconder o aviso; a tela nunca
-- o nomeia.
create function private.dispatch_wanted_items(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_inserted integer;
  v_count integer := 0;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(
    pg_catalog.hashtextextended('bivaque-wanted-items', 0)
  ) then
    return 0;
  end if;

  for v_row in
    with fresh as (
      select l.id, l.owner_user_id, l.title, l.published_at,
             coalesce(l.locality_id, c.locality_id) as locality_id
        from public.listings l
        left join public.communities c on c.id = l.community_id
       where l.kind = 'item'
         and l.status = 'active'
         and not l.moderation_hidden
         and l.published_at > p_now - interval '24 hours'
         and l.published_at <= p_now
         and coalesce(
           private.listing_last_day(l.available_until, l.moving_month, l.created_at)
             >= (p_now at time zone 'America/Manaus')::date,
           true
         )
         and not private.account_unavailable(l.owner_user_id)
    ), wanted as (
      select r.author_id, r.created_at, m.locality_id, private.wanted_item_words(r.title) as words
        from public.recommendation_requests r
        left join public.groups g on g.id = r.group_id
        join public.locality_memberships m
          on m.user_id = r.author_id
         and m.locality_id = coalesce(r.locality_id, g.locality_id)
         and m.kind = 'current'
         and m.access = 'active'
       where exists (select 1 from fresh)
         and not r.is_deleted
         and not r.is_resolved
         and r.created_at > p_now - interval '90 days'
    )
    select distinct w.author_id, f.id, f.owner_user_id, f.published_at
      from wanted w
      join fresh f
        on f.owner_user_id <> w.author_id
       and f.locality_id = w.locality_id
       and f.published_at > w.created_at
       and private.wanted_item_matches(w.words, f.title)
     where pg_catalog.cardinality(w.words) > 0
       and not exists (
         select 1 from private.reminder_deliveries d
          where d.user_id = w.author_id and d.kind = 'wanted_item' and d.target_id = f.id
       )
       and not private.account_unavailable(w.author_id)
       and private.notification_channel_allows('wanted_item', 'in_app', w.author_id)
       and private.can_user_read_listing(w.author_id, f.id)
       and not exists (
         select 1 from public.dm_blocks b
          where (b.blocker_user_id = w.author_id and b.blocked_user_id = f.owner_user_id)
             or (b.blocker_user_id = f.owner_user_id and b.blocked_user_id = w.author_id)
       )
     order by f.published_at, f.id
  loop
    continue when (
      select count(*) from private.reminder_deliveries d
       where d.user_id = v_row.author_id
         and d.kind = 'wanted_item'
         and d.created_at > p_now - interval '24 hours'
    ) >= private.wanted_item_daily_cap();

    insert into private.reminder_deliveries (user_id, kind, target_id, cycle, created_at)
    values (v_row.author_id, 'wanted_item', v_row.id, 'apareceu', p_now)
    on conflict do nothing;
    get diagnostics v_inserted = row_count;
    continue when v_inserted = 0;

    insert into public.notifications
      (recipient_user_id, actor_user_id, type, action, target_type, target_id)
    values
      (v_row.author_id, v_row.owner_user_id, 'wanted_item', 'created', 'listing', v_row.id);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function private.item_words(text) from public, anon, authenticated, service_role;
revoke all on function private.wanted_item_words(text) from public, anon, authenticated, service_role;
revoke all on function private.wanted_item_matches(text[], text)
  from public, anon, authenticated, service_role;
revoke all on function private.wanted_item_daily_cap() from public, anon, authenticated, service_role;
revoke all on function private.dispatch_wanted_items(timestamptz)
  from public, anon, authenticated, service_role;

select cron.schedule('bivaque-wanted-items', '*/5 * * * *', 'select private.dispatch_wanted_items()');
