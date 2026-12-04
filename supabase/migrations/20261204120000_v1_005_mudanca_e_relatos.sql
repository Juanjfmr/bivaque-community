-- V1-005 (R3, aceito por delegação — ver
-- docs/decisions/ADR-20261130-v1-lentes-ficha-indicacao-relatos.md, "Mudança e relatos").
--
-- Duas frentes na mesma migration, porque as duas mexem em dado de privacidade de família e em
-- localização, e cada coluna de escopo entra junto das regras que a leem (Padrão 6).
--
-- A. Mudança: o Mercado ganha a coleção Mudança, um desapego com mês previsto (MM/AAAA, validado
--    aqui no banco) e endereço pela escolha exato/aproximado do ADR-20261116. Nenhum dia existe em
--    coluna nenhuma.
-- B. Relatos: o relato privado sobre um negócio é uma linha de `reports` (alvo provider_profile),
--    nunca uma tabela paralela. A família do relato vem de `private.family_account_links` dentro de
--    função `private`; nenhuma função pública ou grant devolve titular, familiar ou chave de família.
--    Todo relato aberto de `seguranca` tem prazo de revisão de 24 h desde o primeiro (ele oculta o
--    negócio); nas outras categorias, duas famílias distintas abrem a revisão de 24 h. Só a categoria
--    `seguranca` oculta o negócio da listagem e da busca (predicado próprio, sem tocar em
--    can_see_provider). O teto diário vale por FAMÍLIA e é imposto aqui, no banco: o cliente não
--    grava created_at, status nem campos de resolução (grant por coluna + gatilho).
--
-- Provado em supabase/tests/v1-005-mudanca-e-relatos.sql.

-- ── A. Mudança ──────────────────────────────────────────────────────────────

alter table public.listings
  add column moving_month text;

comment on column public.listings.moving_month is
  'Mês previsto da mudança, MM/AAAA. Nunca guarda o dia. Só em desapego (kind item). Validado no gatilho: não pode ser mês passado nem estar a mais de 24 meses.';

alter table public.listings
  add constraint listings_moving_month_format
  check (moving_month is null or moving_month ~ '^(0[1-9]|1[0-2])/[0-9]{4}$');

alter table public.listings
  add constraint listings_moving_month_item_only
  check (moving_month is null or kind = 'item');

-- O desapego nunca publica local exato (ADR-20261116) — exceto o desapego de Mudança, em que a
-- retirada é na casa de quem se muda e a escolha exato/aproximado é do anunciante.
alter table public.listings
  drop constraint listings_item_localizacao_aproximada;

alter table public.listings
  add constraint listings_item_localizacao_aproximada
  check (
    kind <> 'item'
    or moving_month is not null
    or localizacao_publica is null
    or localizacao_publica = 'aproximada'
  );

-- Endereço aproximado não vaza número: o texto do endereço só existe quando a escolha foi exata.
-- `address` é legível por quem lê o anúncio (grant de coluna existente); sem este CHECK uma
-- escrita direta guardaria "Rua X, 123" num anúncio aproximado.
alter table public.listings
  add constraint listings_moving_address_by_choice
  check (moving_month is null or address is null or localizacao_publica is not distinct from 'exata');

-- listings tem SELECT só por coluna desde 20261116143824: o mês é público a quem lê o anúncio.
-- INSERT e UPDATE vêm do GRANT de tabela; a policy do dono e o veto de conta decidem quem grava.
grant select (moving_month) on public.listings to authenticated;

-- O mês vale no momento da ESCRITA: mês passado é recusado (22023) ao criar e ao mudar o mês. Um
-- anúncio cujo mês passa depois continua gravável por outros campos (publicar, pausar, fechar);
-- a coleção deixa de mostrá-lo na consulta. O fuso é o de Brasília, o mesmo das notas.
create function private.listings_check_moving_month()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_current integer;
  v_target integer;
begin
  if new.moving_month is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.moving_month is not distinct from old.moving_month then
    return new;
  end if;
  if new.moving_month !~ '^(0[1-9]|1[0-2])/[0-9]{4}$' then
    raise exception 'invalid moving month' using errcode = '22023';
  end if;

  v_current := extract(year from v_today)::integer * 12 + extract(month from v_today)::integer;
  v_target := pg_catalog.substr(new.moving_month, 4, 4)::integer * 12
    + pg_catalog.substr(new.moving_month, 1, 2)::integer;
  if v_target < v_current or v_target > v_current + 24 then
    raise exception 'invalid moving month' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function private.listings_check_moving_month() from public, anon, authenticated;

create trigger listings_check_moving_month
before insert or update of moving_month on public.listings
for each row execute function private.listings_check_moving_month();

-- ── B. Relatos ──────────────────────────────────────────────────────────────

-- A categoria do relato. Só vale para alvo provider_profile; `seguranca` é a única que oculta.
alter table public.reports
  add column category text;

comment on column public.reports.category is
  'Categoria do relato sobre um negócio (alvo provider_profile). seguranca oculta o negócio da listagem e da busca até a decisão do operador; as demais não ocultam.';

alter table public.reports
  add constraint reports_category_valor
  check (category is null or category in ('seguranca', 'conduta', 'assedio', 'cobranca', 'outro'));

alter table public.reports
  add constraint reports_category_provider_only
  check (category is null or target_type = 'provider_profile');

-- Índice parcial do predicado de ocultação (poucas linhas: só relato aberto de segurança).
create index reports_provider_seguranca_open_idx
  on public.reports (target_id)
  where target_type = 'provider_profile' and category = 'seguranca' and status = 'open';

-- Índice parcial do teto diário por família (relatos de negócio recentes).
create index reports_provider_recent_idx
  on public.reports (created_at desc)
  where target_type = 'provider_profile';

-- Prazo de revisão (24 h) por relato. Mora em `private` de propósito: o denunciante lê as próprias
-- linhas de `reports` por grant de tabela, e uma coluna de prazo ali diria a ele que uma segunda
-- família relatou o mesmo negócio (oráculo por contagem). Ninguém além da função de fila lê isto.
create table private.report_review_deadlines (
  report_id uuid primary key references public.reports (id) on delete cascade,
  due_at timestamptz not null
);

alter table private.report_review_deadlines enable row level security;
alter table private.report_review_deadlines force row level security;
revoke all on table private.report_review_deadlines from public, anon, authenticated, service_role;

-- A chave de família: a RAIZ do vínculo. Sobe de titular em titular (family_user_id é único: cada
-- pessoa vinculada tem um titular) e devolve a raiz, para titular e familiares terem a mesma chave.
-- O convite não impede que um familiar com verificação própria convide alguém, nem que um titular
-- aceite o convite de outro: a cadeia A→B→C existe e conta como UMA família (a chave é transitiva).
-- Em ciclo (A convida B e B convida A) a chave é o menor id do ciclo. Subida limitada a 8 níveis.
-- Sem vínculo, a chave é a própria pessoa. Calculada só aqui, a partir de
-- private.family_account_links. NENHUM grant: só as funções SECURITY DEFINER abaixo a chamam, e o
-- resultado nunca sai delas.
create function private.family_key(p_user_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_path uuid[] := array[p_user_id];
  v_current uuid := p_user_id;
  v_next uuid;
  v_position integer;
begin
  for i in 1..8 loop
    select l.holder_user_id
      into v_next
      from private.family_account_links l
     where l.family_user_id = v_current
     limit 1;
    exit when v_next is null;
    v_position := pg_catalog.array_position(v_path, v_next);
    if v_position is not null then
      return (
        select x
          from pg_catalog.unnest(v_path[v_position:]) as x
         order by x
         limit 1
      );
    end if;
    v_path := v_path || v_next;
    v_current := v_next;
  end loop;
  return v_current;
end;
$$;

revoke all on function private.family_key(uuid) from public, anon, authenticated, service_role;

-- O negócio fica oculto da listagem e da busca enquanto houver relato ABERTO de `seguranca`. É
-- predicado próprio: private.can_see_provider não muda. A ficha por link continua legível — a
-- segunda família precisa conseguir relatar, e o operador precisa abrir a ficha para decidir.
create function private.provider_hidden_by_report(p_provider_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.reports r
     where r.target_type = 'provider_profile'
       and r.target_id = p_provider_id
       and r.category = 'seguranca'
       and r.status = 'open'
  );
$$;

revoke all on function private.provider_hidden_by_report(uuid) from public, anon, authenticated, service_role;

-- Campos que só o servidor escreve, em TODA denúncia feita por uma sessão de membro (qualquer
-- alvo). O grant de INSERT abaixo já não deixa o papel authenticated nomear estas colunas; o
-- gatilho é a segunda barreira, para um caminho que chegue com sessão e privilégio (e fecha a
-- forja antiga de status e de resolved_*). Sem sessão (service_role, fixtures, operador), nada muda.
-- O nome começa com "0" para disparar antes dos outros gatilhos BEFORE INSERT da tabela, em
-- particular antes da contagem do teto diário, que lê created_at.
create function private.reports_server_fields_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  new.created_at := now();
  new.status := 'open';
  new.resolved_by := null;
  new.resolved_at := null;
  new.operator_note := null;
  return new;
end;
$$;

revoke all on function private.reports_server_fields_before_insert() from public, anon, authenticated;

create trigger reports_0_server_fields_before_insert
before insert on public.reports
for each row execute function private.reports_server_fields_before_insert();

-- O cliente só escreve estas colunas (denúncias do app, relato do negócio, denúncia da web). O
-- resto (id, status, created_at, resolved_by, resolved_at, operator_note) é do servidor.
revoke insert on table public.reports from authenticated;
grant insert (reporter_user_id, target_type, target_id, reason, category)
  on table public.reports to authenticated;

-- Antes de gravar um relato (qualquer caminho de INSERT do papel authenticated, inclusive direto pela
-- Data API). Ordem fixa, para nenhuma resposta virar oráculo:
--   1. veto de conta (suspensa ou com exclusão pedida) vem antes de qualquer limite;
--   2. lock da FAMÍLIA (dois relatos simultâneos de pessoas da mesma família não furam o teto);
--   3. visibilidade do negócio: inexistente e não visível dão o mesmo P0002, antes de qualquer contagem;
--   4. dono não relata a própria ficha (negócio sem dono, da partida a frio, é relatável por todos);
--   5. categoria; teto de 5 relatos por dia por FAMÍLIA (titular e familiares dividem o teto);
--   6. lock do negócio e duplicata da FAMÍLIA: titular e familiar contam como um relato aberto por
--      negócio. A recusa é a mesma 23505 'duplicate report' para a própria duplicata e para a de outro
--      membro da família, sem dizer quem relatou.
-- Chamada sem sessão (service_role, fixtures) não passa pelas regras de membro.
create function private.reports_provider_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_owner uuid;
  v_key uuid;
begin
  if v_me is null then
    return new;
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  v_key := private.family_key(v_me);
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('relato:familia:' || v_key::text, 0)
  );

  if not private.can_see_provider(new.target_id) then
    raise exception 'business not found' using errcode = 'P0002';
  end if;

  select p.owner_user_id into v_owner
    from public.provider_profiles p
   where p.id = new.target_id;
  if v_owner is not null and v_owner = v_me then
    raise exception 'cannot report your own content';
  end if;

  if new.category is null
     or new.category not in ('seguranca', 'conduta', 'assedio', 'cobranca', 'outro') then
    raise exception 'invalid report category' using errcode = '22023';
  end if;

  new.reporter_user_id := v_me;

  if (
    select count(*)
      from public.reports r
     where r.target_type = 'provider_profile'
       and r.reporter_user_id is not null
       and r.created_at > now() - interval '1 day'
       and private.family_key(r.reporter_user_id) = v_key
  ) >= 5 then
    raise exception 'too many reports today' using errcode = '54000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('relato:negocio:' || new.target_id::text, 0)
  );
  if exists (
    select 1
      from public.reports r
     where r.target_type = 'provider_profile'
       and r.target_id = new.target_id
       and r.status = 'open'
       and r.reporter_user_id is not null
       and private.family_key(r.reporter_user_id) = v_key
  ) then
    raise exception 'duplicate report' using errcode = '23505';
  end if;

  return new;
end;
$$;

revoke all on function private.reports_provider_before_insert() from public, anon, authenticated;

create trigger reports_provider_relato_before_insert
before insert on public.reports
for each row
when (new.target_type = 'provider_profile')
execute function private.reports_provider_before_insert();

-- Depois de gravar: (1) todo relato de `seguranca` ganha prazo de 24 h desde a sua entrada, porque
-- ele já oculta o negócio e a ocultação não pode ficar sem prazo de decisão; (2) com duas FAMÍLIAS
-- distintas em relatos abertos do mesmo negócio, todos os relatos abertos dele entram em revisão com
-- prazo de 24 h (o prazo do primeiro a entrar vale para os seguintes). Um relato de conta já apagada (reporter nulo) conta como uma família à parte. O lock do
-- negócio, já tomado no BEFORE, serializa duas famílias simultâneas: a segunda enxerga a primeira.
create function private.reports_provider_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_families integer;
  v_due timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('relato:negocio:' || new.target_id::text, 0)
  );

  -- O prazo vigente do negócio: o do relato aberto mais antigo. Um relato novo herda o prazo, não
  -- reinicia o relógio.
  select min(d.due_at)
    into v_due
    from private.report_review_deadlines d
    join public.reports r on r.id = d.report_id
   where r.target_type = 'provider_profile'
     and r.target_id = new.target_id
     and r.status = 'open'
     and r.id <> new.id;

  if new.category = 'seguranca' then
    v_due := coalesce(v_due, now() + interval '24 hours');
    insert into private.report_review_deadlines (report_id, due_at)
    values (new.id, v_due)
    on conflict (report_id) do nothing;
  end if;

  select count(distinct coalesce(private.family_key(r.reporter_user_id), r.id))
    into v_families
    from public.reports r
   where r.target_type = 'provider_profile'
     and r.target_id = new.target_id
     and r.status = 'open';

  if v_families >= 2 then
    v_due := coalesce(v_due, now() + interval '24 hours');

    insert into private.report_review_deadlines (report_id, due_at)
    select r.id, v_due
      from public.reports r
     where r.target_type = 'provider_profile'
       and r.target_id = new.target_id
       and r.status = 'open'
    on conflict (report_id) do nothing;
  end if;

  return null;
end;
$$;

revoke all on function private.reports_provider_after_insert() from public, anon, authenticated;

create trigger reports_provider_relato_after_insert
after insert on public.reports
for each row
when (new.target_type = 'provider_profile')
execute function private.reports_provider_after_insert();

-- ── Ocultação na listagem e na busca ────────────────────────────────────────

-- Os ids de negócio que a pessoa veria e que estão ocultos por relato de segurança. A listagem do
-- app tira estes ids da consulta. Devolve só ids que a pessoa já enxerga (can_see_provider): quem
-- não vê um negócio não aprende nada sobre ele por aqui, e o conjunto não traz relato, contagem,
-- categoria nem quem relatou.
create function public.hidden_provider_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.target_id
    from public.reports r
   where r.target_type = 'provider_profile'
     and r.category = 'seguranca'
     and r.status = 'open'
     and private.can_see_provider(r.target_id)
   group by r.target_id
   order by max(r.created_at) desc, r.target_id;
$$;

revoke all on function public.hidden_provider_ids() from public, anon;
grant execute on function public.hidden_provider_ids() to authenticated;

-- A busca de negócios (a mesma de 20260825203815) deixa de devolver o negócio oculto.
create or replace function public.search_providers(
  p_category public.provider_category default null,
  p_community_id uuid default null,
  p_query text default null
)
returns table (
  id uuid,
  display_name text,
  category public.provider_category,
  bio text,
  reach_source public.provider_reach_source
)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (p.id)
    p.id, p.display_name, p.category, p.bio, r.source
  from public.provider_profiles p
  join public.provider_reach r on r.provider_id = p.id and r.active
  where p.is_deleted = false
    and private.can_see_provider(p.id)
    and not private.provider_hidden_by_report(p.id)
    and (p_category is null or p.category = p_category)
    and (
      p_community_id is null
      or (r.scope_type = 'community' and r.scope_id = p_community_id)
    )
    and (
      p_query is null
      or extensions.similarity(p.display_name, p_query) > 0.2
      or p.display_name ilike '%' || p_query || '%'
    )
  order by p.id, extensions.similarity(p.display_name, coalesce(p_query, '')) desc,
           p.display_name asc;
$$;

revoke all on function public.search_providers(public.provider_category, uuid, text)
  from public, anon;
grant execute on function public.search_providers(public.provider_category, uuid, text)
  to authenticated;

-- ── Decisão do operador ─────────────────────────────────────────────────────

-- Mesma decisão de 20261130192135, com uma correção: negócio sem dono (owner_user_id nulo, criado
-- pela partida a frio) existe e é decidível. Antes, "ocultar" um negócio sem dono recusava com
-- 'target missing' porque o dono nulo era lido como alvo inexistente; agora a existência da linha é
-- o que conta, e o aviso ao autor só vai quando há autor.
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
    else raise exception 'unsupported target' using errcode = '22023';
  end case;
  -- Tabela e coluna vêm apenas da lista fixa acima, nunca de entrada do cliente.
  execute format('select %I from %s where id = $1 for update',v_author_column,v_table)
    into v_author using v_report.target_id;
  -- EXECUTE não muda FOUND: a existência do alvo vem do row_count (o dono pode ser nulo).
  get diagnostics v_rows = row_count;
  if p_action in ('hide','remove') then
    if v_rows = 0 then raise exception 'target missing' using errcode = 'P0002'; end if;
    -- Remoção lógica preserva vínculos, respostas e evidência; o alvo sai da comunidade pela RLS.
    execute format('update %s set is_deleted = true where id = $1',v_table) using v_report.target_id;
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

-- ── Fila do operador ────────────────────────────────────────────────────────

-- A fila ganha o negócio como alvo (nome e responsável), a categoria do relato, o prazo de revisão
-- (24 h: todo relato de `seguranca`, ou qualquer relato quando duas famílias distintas relataram) e quantas famílias abertas há no alvo.
-- Só service_role chama. O prazo vem de private.report_review_deadlines; a quantidade de famílias é
-- só do operador e nunca carrega o titular nem o familiar. Primeiro vêm os relatos que ocultam o
-- negócio (`seguranca` aberto), depois os que têm prazo, sempre pelo prazo mais curto.
drop function public.list_open_reports();

create function public.list_open_reports()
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
