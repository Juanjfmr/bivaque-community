-- ADR 0001: indicação direta na ficha.
create table public.provider_referrals (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  locality_id uuid not null references public.localities(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  body text check (char_length(body) between 1 and 280),
  show_neighborhood boolean not null default false,
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  note_hidden boolean not null default false,
  removed boolean not null default false
);
create index provider_referrals_provider_idx on public.provider_referrals (provider_id, locality_id, id);
create index provider_referrals_moderated_idx on public.provider_referrals (provider_id)
  where removed or note_hidden;
create index provider_referrals_author_idx on public.provider_referrals (author_user_id, created_at);
create index provider_referrals_locality_idx on public.provider_referrals (locality_id);
alter table public.provider_referrals enable row level security;
alter table public.provider_referrals force row level security;
revoke all on table public.provider_referrals from public, anon, authenticated, service_role;

-- Cada decisão afeta a família da indicação na ficha, mesmo após a retirada.
-- A presença da linha bloqueia novas notas; removed também bloqueia o voto.
create table private.provider_referral_moderation (
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  family_id uuid not null references auth.users(id) on delete cascade,
  removed boolean not null,
  primary key (provider_id, family_id)
);
create index provider_referral_moderation_family_idx on private.provider_referral_moderation (family_id);
alter table private.provider_referral_moderation enable row level security;
alter table private.provider_referral_moderation force row level security;
revoke all on table private.provider_referral_moderation from public, anon, authenticated, service_role;

-- O catálogo inclui vilas militares e não tem classificação civil. Só grafias
-- canônicas dos bairros civis identificados na carga inicial entram nesta lista.
create table private.referral_civil_neighborhoods (
  locality_id uuid not null references public.localities(id) on delete cascade,
  name_key text not null,
  primary key (locality_id, name_key)
);
alter table private.referral_civil_neighborhoods enable row level security;
alter table private.referral_civil_neighborhoods force row level security;
revoke all on table private.referral_civil_neighborhoods from public, anon, authenticated, service_role;

insert into private.referral_civil_neighborhoods (locality_id, name_key)
select l.id, n.name_key
from (values
  ('Manaus', 'AM', array['Ponta Negra','Tarumã','Compensa','Planalto','Dom Pedro','Flores',
    'Parque 10','Adrianópolis','Aleixo','Centro','Cidade Nova']),
  ('Brasília', 'DF', array['Asa Sul','Asa Norte','Noroeste','Sudoeste','Cruzeiro','Lago Sul',
    'Lago Norte','Guará','Águas Claras']),
  ('Natal', 'RN', array['Ponta Negra','Capim Macio','Lagoa Nova','Candelária','Neópolis','Tirol',
    'Petrópolis','Lagoa Seca','Alecrim','Lagoa Azul','Potengi']),
  ('Rio de Janeiro', 'RJ', array['Copacabana','Botafogo','Flamengo','Urca','Centro','Tijuca',
    'Méier','Ilha do Governador','Barra da Tijuca','Jacarepaguá','Campo Grande'])
) as c(city, state, names)
join public.localities l on l.city_name = c.city and l.state_code = c.state
join public.neighborhoods n on n.locality_id = l.id and n.name = any(c.names);

create function private.provider_referral_locality(p_provider_id uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select city.id
  from public.provider_profiles p
  cross join lateral (select private.provider_locality_id(p.id) as id) city
  where p.id = p_provider_id and not p.is_deleted
    and private.is_locality_member(city.id) and private.can_see_provider(p.id);
$$;

create function private.may_write_provider_referral(p_provider_id uuid, p_locality_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_locality_id is not null
    and private.can_write_own_content()
    and private.is_active_locality_member(p_locality_id)
    and not exists (
      select 1 from public.provider_profiles p
      where p.id = p_provider_id and p.owner_user_id is not null
        and private.family_key(p.owner_user_id) = private.family_key(auth.uid())
    );
$$;

-- A decisão acompanha a raiz atual da família registrada. A indicação
-- moderada também protege contra republicação se o autor mudar de vínculo.
-- true veta o voto, false veta a nota e null indica ausência de decisão.
create function private.provider_referral_restriction(p_provider_id uuid, p_family_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select bool_or(m.removed)
  from (
    select r.removed from public.provider_referrals r
    where r.provider_id = p_provider_id and (r.removed or r.note_hidden)
      and private.family_key(r.author_user_id) = p_family_id
    union all
    select d.removed from private.provider_referral_moderation d
    where d.provider_id = p_provider_id and private.family_key(d.family_id) = p_family_id
  ) m;
$$;
revoke all on function private.provider_referral_restriction(uuid, uuid)
  from public, anon, authenticated, service_role;

create view private.active_provider_referrals as
select r.*, f.family_id
from public.provider_referrals r
join public.provider_profiles p on p.id = r.provider_id
cross join lateral (select private.family_key(r.author_user_id) as family_id) f
where r.withdrawn_at is null and not r.removed
  and not private.account_deletion_requested(r.author_user_id)
  and (p.owner_user_id is null or private.family_key(p.owner_user_id) <> f.family_id)
  and private.provider_referral_restriction(r.provider_id, f.family_id) is not true;
revoke all on table private.active_provider_referrals from public, anon, authenticated, service_role;

create function private.lock_provider_referral_family(p_user_id uuid)
returns uuid language plpgsql set search_path = ''
as $$
declare
  v_family uuid;
begin
  -- A decisão e as escritas usam a mesma chave e a mesma ordem de travas.
  lock table private.family_account_links in share mode;
  v_family := private.family_key(p_user_id);
  perform pg_advisory_xact_lock(hashtextextended('provider-referral:' || v_family::text, 0));
  return v_family;
end;
$$;
revoke all on function private.lock_provider_referral_family(uuid) from public, anon, authenticated, service_role;

create function private.provider_referral_payload(p_row public.provider_referrals)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', (p_row).id,
    'nota', case when not (p_row).note_hidden then (p_row).body end,
    'dia', ((p_row).created_at at time zone 'America/Sao_Paulo')::date,
    'bairro', (
      select n.name
      from public.profiles p
      join private.referral_civil_neighborhoods c on c.locality_id = (p_row).locality_id
        and c.name_key = private.neighborhood_name_key(p.neighborhood)
      join public.neighborhoods n on n.locality_id = c.locality_id and n.name_key = c.name_key
      where p.user_id = (p_row).author_user_id and (p_row).show_neighborhood
        and exists (
          select 1 from public.locality_memberships m where m.user_id = p.user_id
            and m.locality_id = (p_row).locality_id and m.kind = 'current'
        )
    )
  );
$$;

create function private.own_provider_referral_payload(p_row public.provider_referrals)
returns jsonb language sql stable set search_path = ''
as $$
  select private.provider_referral_payload(p_row) || jsonb_build_object(
    'mostrarBairro', (p_row).show_neighborhood, 'notaOcultada', (p_row).note_hidden
  );
$$;

revoke all on function private.provider_referral_locality(uuid),
  private.may_write_provider_referral(uuid, uuid),
  private.provider_referral_payload(public.provider_referrals),
  private.own_provider_referral_payload(public.provider_referrals)
  from public, anon, authenticated, service_role;

create function public.read_provider_referrals(p_provider_id uuid, p_after uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_city uuid := private.provider_referral_locality(p_provider_id);
  v_family uuid := private.family_key(auth.uid());
  v_may_write boolean := private.may_write_provider_referral(p_provider_id, v_city);
  v_removed boolean;
  v_result jsonb;
begin
  if v_city is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  v_removed := private.provider_referral_restriction(p_provider_id, v_family);

  with active as materialized (
    select r.id, r.author_user_id, r.family_id
    from private.active_provider_referrals r
    where r.provider_id = p_provider_id and r.locality_id = v_city
  ), representatives as materialized (
    select distinct on (family_id) id from active order by family_id, id
  ), page as materialized (
    select id from representatives where p_after is null or id > p_after order by id limit 21
  ), shown as (
    select id from page order by id limit 20
  ), mine as (
    select id from active where author_user_id = auth.uid() order by id limit 1
  )
  select jsonb_build_object(
    'total', (select count(*) from representatives),
    'situacao', case when exists (select 1 from mine) then 'minha'
      when exists (select 1 from active where family_id = v_family) then 'outra-da-familia'
      else 'nenhuma' end,
    'podeIndicar', v_may_write and v_removed is not true
      and not exists (select 1 from active where family_id = v_family),
    'podeEditar', v_may_write and exists (select 1 from mine),
    'podeEscreverNota', v_may_write and v_removed is null and (
      exists (select 1 from mine)
      or not exists (select 1 from active where family_id = v_family)
    ),
    'minhaIndicacao', (select private.own_provider_referral_payload(r)
      from mine join public.provider_referrals r using (id)),
    'indicacoes', coalesce((select jsonb_agg(private.provider_referral_payload(r) order by r.id)
      from shown join public.provider_referrals r using (id)), '[]'::jsonb),
    'proximo', case when (select count(*) from page) > 20
      then (select id from shown order by id desc limit 1) end
  ) into v_result;
  return v_result;
end;
$$;

create function public.count_provider_referrals(p_provider_ids uuid[])
returns table (provider_id uuid, total integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if cardinality(p_provider_ids) > 100 then
    raise exception 'too many businesses' using errcode = '22023';
  end if;

  return query
  with scopes as materialized (
    select ids.id, private.provider_referral_locality(ids.id) as city
    from (select distinct id from unnest(p_provider_ids) as u(id)) ids
  )
  select s.id, count(distinct r.family_id)::integer
  from scopes s
  left join private.active_provider_referrals r on r.provider_id = s.id and r.locality_id = s.city
  where s.city is not null
  group by s.id;
end;
$$;

-- Mesmo formato de CPF redigido no motivo da denúncia. O texto original não
-- entra na tabela e o limite continua valendo antes e depois da redação.
create function private.clean_provider_referral_body(p_body text)
returns text language plpgsql immutable set search_path = ''
as $$
declare
  v_body text := nullif(btrim(p_body), '');
begin
  if char_length(v_body) > 280 then
    raise exception 'referral note too long' using errcode = '23514';
  end if;
  return regexp_replace(v_body,
    '[[:<:]][0-9]{3}[.\s-]?[0-9]{3}[.\s-]?[0-9]{3}[.\s-]?[0-9]{2}[[:>:]]',
    '[documento removido]', 'g');
end;
$$;
revoke all on function private.clean_provider_referral_body(text) from public, anon, authenticated, service_role;

create function public.add_provider_referral(
  p_provider_id uuid, p_body text default null, p_show_neighborhood boolean default false
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_city uuid := private.provider_referral_locality(p_provider_id);
  v_me uuid := auth.uid();
  v_family uuid;
  v_removed boolean;
  v_body text;
  v_row public.provider_referrals;
begin
  if v_city is null then raise exception 'business not found' using errcode = 'P0002'; end if;

  -- A remoção comunitária trava a ficha antes de apagar suas indicações.
  perform 1 from public.provider_profiles where id = p_provider_id and not is_deleted for key share;
  if not found then raise exception 'business not found' using errcode = 'P0002'; end if;

  v_family := private.lock_provider_referral_family(v_me);
  if not private.may_write_provider_referral(p_provider_id, v_city) then
    raise exception 'referral write denied' using errcode = '42501';
  end if;
  v_removed := private.provider_referral_restriction(p_provider_id, v_family);
  if v_removed then
    raise exception 'family referral removed' using errcode = 'P4101';
  end if;

  if exists (
    select 1 from private.active_provider_referrals r
    where r.provider_id = p_provider_id and r.locality_id = v_city and r.family_id = v_family
  ) then
    raise exception 'family already referred' using errcode = '23505';
  end if;

  v_body := private.clean_provider_referral_body(p_body);
  if v_body is not null and v_removed is false then
    raise exception 'referral note hidden' using errcode = '55000';
  end if;

  if (select count(*) from public.provider_referrals r
      where r.author_user_id = v_me and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many referrals today' using errcode = '54000';
  end if;

  insert into public.provider_referrals (provider_id, locality_id, author_user_id, body, show_neighborhood)
  values (p_provider_id, v_city, v_me, v_body, coalesce(p_show_neighborhood, false))
  returning * into v_row;
  return private.own_provider_referral_payload(v_row);
end;
$$;

create function public.edit_provider_referral(
  p_provider_id uuid, p_body text, p_show_neighborhood boolean
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_city uuid := private.provider_referral_locality(p_provider_id);
  v_family uuid;
  v_removed boolean;
  v_body text;
  v_row public.provider_referrals;
begin
  if v_city is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  v_family := private.lock_provider_referral_family(auth.uid());
  if not private.may_write_provider_referral(p_provider_id, v_city) then
    raise exception 'referral write denied' using errcode = '42501';
  end if;

  v_removed := private.provider_referral_restriction(p_provider_id, v_family);
  if v_removed then return null; end if;

  select * into v_row from public.provider_referrals r
  where r.provider_id = p_provider_id and r.locality_id = v_city and r.author_user_id = auth.uid()
    and r.withdrawn_at is null and not r.removed
  order by r.id limit 1 for update;
  if not found then return null; end if;
  v_body := private.clean_provider_referral_body(p_body);
  if v_body is not null and (v_row.note_hidden or v_removed is false) then
    raise exception 'referral note hidden' using errcode = '55000';
  end if;
  update public.provider_referrals r
  set body = case when r.note_hidden then r.body else v_body end,
      show_neighborhood = coalesce(p_show_neighborhood, false)
  where r.id = v_row.id returning * into v_row;
  return private.own_provider_referral_payload(v_row);
end;
$$;

create function public.withdraw_provider_referral(p_provider_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_city uuid := private.provider_referral_locality(p_provider_id);
begin
  if v_city is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  if not private.may_write_provider_referral(p_provider_id, v_city) then
    raise exception 'referral write denied' using errcode = '42501';
  end if;
  update public.provider_referrals r set withdrawn_at = now()
  where r.provider_id = p_provider_id and r.locality_id = v_city and r.author_user_id = auth.uid()
    and r.withdrawn_at is null and not r.removed;
  return found;
end;
$$;

-- Na transação da migration, DDL compara em text. O INSERT que usa o
-- literal do enum só é executado quando a RPC for chamada, depois do commit.
alter type public.report_target_type add value 'provider_referral_note';

create function private.check_provider_referral_report()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_author uuid;
begin
  if v_me is null or new.reporter_user_id is distinct from v_me
     or not private.can_write_own_content() then
    raise exception 'referral report denied' using errcode = '42501';
  end if;
  select r.author_user_id into v_author
  from private.active_provider_referrals r
  where r.id = new.target_id and r.body is not null and not r.note_hidden
    and r.locality_id = private.provider_referral_locality(r.provider_id);
  if not found or v_author = v_me then
    raise exception 'referral note not found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;
revoke all on function private.check_provider_referral_report() from public, anon, authenticated, service_role;

create trigger reports_referral_note_before_insert
before insert on public.reports
for each row when (new.target_type::text = 'provider_referral_note')
execute function private.check_provider_referral_report();

create function public.report_provider_referral_note(p_provider_id uuid, p_referral_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not private.can_write_own_content() then
    raise exception 'referral report denied' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.provider_referrals r where r.id = p_referral_id and r.provider_id = p_provider_id
  ) then raise exception 'referral note not found' using errcode = 'P0002'; end if;
  -- O gatilho confere identidade, veto de conta, visibilidade e autodenúncia,
  -- inclusive em INSERT direto. A ficha da URL é conferida acima.
  insert into public.reports (reporter_user_id, target_type, target_id, reason)
  values (auth.uid(), 'provider_referral_note', p_referral_id, p_reason)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.read_provider_referrals(uuid, uuid),
  public.count_provider_referrals(uuid[]), public.add_provider_referral(uuid, text, boolean),
  public.edit_provider_referral(uuid, text, boolean), public.withdraw_provider_referral(uuid),
  public.report_provider_referral_note(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.read_provider_referrals(uuid, uuid),
  public.count_provider_referrals(uuid[]), public.add_provider_referral(uuid, text, boolean),
  public.edit_provider_referral(uuid, text, boolean), public.withdraw_provider_referral(uuid),
  public.report_provider_referral_note(uuid, uuid, text) to authenticated;

create function public.operator_provider_referral_notes(p_ids uuid[])
returns table (id uuid, body text)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.body from public.provider_referrals r
  where r.id = any(p_ids) and exists (
    select 1 from public.reports d where d.target_id = r.id and d.target_type::text = 'provider_referral_note'
  );
$$;
revoke all on function public.operator_provider_referral_notes(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.operator_provider_referral_notes(uuid[]) to service_role;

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
        else null
      end as author_id
  ) t on true
  left join public.profiles pr on pr.user_id = t.author_id
  where r.status = 'open'
  order by (r.category is distinct from 'seguranca'), (d.due_at is null), d.due_at, r.created_at asc;
$$;

revoke all on function public.list_open_reports() from public, anon, authenticated;
grant execute on function public.list_open_reports() to service_role;

-- A remoção da ficha comunitária também descarta as indicações.
create or replace function public.remove_cold_start_provider(p_provider_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_provider public.provider_profiles%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  select * into v_provider from public.provider_profiles where id = p_provider_id and not is_deleted
    and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory') for update;
  if not found then return false; end if;
  insert into private.cold_start_suppressed_phones (phone_hash)
    select extensions.digest(private.cold_start_canonical_phone(phone), 'sha256') from unnest(array[v_provider.contact_phone, v_provider.secondary_phone]) as phone
    where phone is not null on conflict do nothing;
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
-- Só decide_provider_business_request chama esta função (20261203214231): nem cliente nem o servidor.
revoke all on function public.remove_cold_start_provider(uuid) from public, anon, authenticated, service_role;

-- Preserva a purga vigente (20261118140300) e descarta os textos das indicações.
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

revoke all on function public.finalize_account_deletion(uuid, text)
  from public, anon, authenticated;
grant execute on function public.finalize_account_deletion(uuid, text) to service_role;
