-- V1-003 (R3, aceito por delegação — ver
-- docs/decisions/ADR-20261130-v1-lentes-ficha-indicacao-relatos.md, "Ficha rica").
--
-- A ficha de negócio ganha horário de atendimento, bairros atendidos e notas datadas
-- da vizinhança; o preço de referência reusa provider_catalog_items.price_cents.
--
-- 1. provider_profiles.opening_hours (<= 240) e neighborhoods_served (<= 20, normalizados).
--    Só o dono muda: o prestador civil pelo UPDATE direto da policy de dono; o membro pela
--    RPC set_business_page_details, que vale para os dois tipos de conta. As duas portas
--    levam o veto de conta suspensa (private.can_write_own_content, AUTHZ-007).
-- 2. provider_neighbor_notes: a cidade da nota é a do NEGÓCIO, derivada aqui no banco
--    (private.provider_locality_id) e nunca enviada pelo cliente; só quem é membro dessa
--    cidade lê (private.is_locality_member) e só quem é membro ATIVO escreve
--    (private.is_active_locality_member); o autor nunca é devolvido (sem grant de coluna e
--    RPC de leitura sem a coluna). A nota é anônima também contra bloqueio: o filtro por
--    bloqueio foi tirado de propósito, porque esconder a nota de quem bloqueou o autor
--    viraria um oráculo de autoria (bloquear X e ver se a nota some). A defesa é a denúncia:
--    provider_neighbor_note é alvo de denúncia e o operador oculta ou remove a nota.
--    Nota de conta com exclusão pedida ou de conta apagada some. A hora exata da nota também
--    não sai: o cliente não tem SELECT em created_at (só a RPC de leitura, que dá o dia).
--    O autor remove a própria nota por remoção LÓGICA (author_deleted_at), nunca por DELETE:
--    a denúncia aberta contra ela continua resolvível pelo operador e a vaga não volta.
--
-- Provado em supabase/tests/v1-003-ficha-rica.sql.

-- ── 1. Horário e bairros atendidos ──────────────────────────────────────────

alter table public.provider_profiles
  add column opening_hours text
    constraint provider_profiles_opening_hours_check
    check (opening_hours is null or char_length(opening_hours) between 1 and 240),
  add column neighborhoods_served text[] not null default '{}'
    constraint provider_profiles_neighborhoods_served_check
    check (
      cardinality(neighborhoods_served) <= 20
      and array_position(neighborhoods_served, null) is null
    );

-- provider_profiles tem SELECT só por coluna desde 20261019205306 (o telefone fica fora):
-- as duas colunas novas são públicas aos membros que veem a ficha e entram na lista.
-- INSERT e UPDATE de coluna já vieram do GRANT de tabela; a policy de dono decide quem grava.
grant select (opening_hours, neighborhoods_served) on public.provider_profiles to authenticated;

-- Normaliza a lista de bairros: espaço simples, sem vazio, sem repetido (sem diferenciar
-- caixa), 2 a 60 caracteres cada, até 20 no fim. Entrada acima de 100 itens é recusada
-- antes de qualquer trabalho. Sempre 22023, o mesmo código das RPCs da ficha.
create function private.normalize_neighborhoods(p_input text[])
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out text[] := '{}';
  v_seen text[] := '{}';
  v_item text;
  v_key text;
begin
  if p_input is null then
    return '{}';
  end if;
  if cardinality(p_input) > 100 then
    raise exception 'invalid business page details' using errcode = '22023';
  end if;

  foreach v_item in array p_input loop
    v_item := pg_catalog.regexp_replace(
      pg_catalog.btrim(coalesce(v_item, '')), '[[:space:]]+', ' ', 'g'
    );
    if v_item = '' then
      continue;
    end if;
    if v_item ~ '[[:cntrl:]]'
       or pg_catalog.char_length(v_item) not between 2 and 60 then
      raise exception 'invalid business page details' using errcode = '22023';
    end if;
    v_key := pg_catalog.lower(v_item);
    if v_key = any (v_seen) then
      continue;
    end if;
    v_seen := v_seen || v_key;
    v_out := v_out || v_item;
  end loop;

  if cardinality(v_out) > 20 then
    raise exception 'invalid business page details' using errcode = '22023';
  end if;
  return v_out;
end;
$$;

revoke all on function private.normalize_neighborhoods(text[]) from public, anon, authenticated;

-- Aplica a normalização em QUALQUER caminho de escrita (RPC do membro ou UPDATE direto do
-- prestador civil): a tabela nunca guarda horário ou bairro fora da forma.
create function private.provider_profiles_normalize_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.opening_hours := nullif(pg_catalog.btrim(new.opening_hours), '');
  if new.opening_hours is not null
     and (
       pg_catalog.char_length(new.opening_hours) > 240
       or pg_catalog.translate(new.opening_hours, E'\n', '') ~ '[[:cntrl:]]'
     ) then
    raise exception 'invalid business page details' using errcode = '22023';
  end if;
  new.neighborhoods_served := private.normalize_neighborhoods(new.neighborhoods_served);
  return new;
end;
$$;

revoke all on function private.provider_profiles_normalize_details()
  from public, anon, authenticated;

create trigger provider_profiles_normalize_details
before insert or update of opening_hours, neighborhoods_served on public.provider_profiles
for each row execute function private.provider_profiles_normalize_details();

-- Porta do dono para os dois tipos de conta. O membro não tem UPDATE direto na ficha
-- (a policy de dono exige conta de prestador); a identidade vem do JWT, nunca de parâmetro.
create function public.set_business_page_details(
  p_provider_id uuid,
  p_opening_hours text,
  p_neighborhoods text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  if not public.can_manage_provider_profile(p_provider_id) then
    raise exception 'only the owner may update this page' using errcode = '42501';
  end if;

  update public.provider_profiles
     set opening_hours = p_opening_hours,
         neighborhoods_served = coalesce(p_neighborhoods, '{}')
   where id = p_provider_id
     and owner_user_id = v_user_id;

  if not found then
    raise exception 'only the owner may update this page' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.set_business_page_details(uuid, text, text[]) from public, anon;
grant execute on function public.set_business_page_details(uuid, text, text[]) to authenticated;

-- ── 2. Notas datadas da vizinhança ──────────────────────────────────────────

create table public.provider_neighbor_notes (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles (id) on delete cascade,
  -- Preenchida pelo gatilho a partir do alcance do negócio; o cliente não tem INSERT aqui.
  locality_id uuid not null references public.localities (id) on delete cascade,
  -- A sessão (auth.uid()) por padrão e reafirmada pelo gatilho; nunca lido nem enviado
  -- pelo cliente. O default existe para o tipo gerado do cliente não exigir o autor.
  author_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 3 and 500),
  created_at timestamptz not null default now(),
  -- Ocultação do operador (resolve_report 'hide'/'remove'): some para todos, inclusive o
  -- autor, e o autor não remove o que está oculto (a evidência da denúncia fica).
  is_deleted boolean not null default false,
  -- Remoção pelo próprio autor: lógica, some para todos (inclusive na lista dele), mas a
  -- linha fica — a denúncia aberta continua com texto e autora para o operador, e a nota
  -- removida segue contando nos limites (apagar e republicar não libera vaga). O expurgo
  -- físico fica fora do V1-003. Se a conta do autor é apagada, a FK em cascata leva a linha.
  author_deleted_at timestamptz
);

create index provider_neighbor_notes_provider_idx
  on public.provider_neighbor_notes (provider_id, created_at desc, id);
create index provider_neighbor_notes_author_idx
  on public.provider_neighbor_notes (author_user_id, provider_id);

alter table public.provider_neighbor_notes enable row level security;
alter table public.provider_neighbor_notes force row level security;

-- Grants mínimos: o cliente lê só as colunas sem o autor e SEM created_at (a hora exata de uma
-- nota anônima aproxima quem a escreveu de um atendimento; a RPC de leitura entrega o dia), escreve
-- só o texto e a ficha (pela RPC add_provider_neighbor_note) e não tem DELETE: a remoção da própria
-- nota é a RPC delete_my_provider_neighbor_note (lógica). Não há UPDATE: nota não se edita.
-- service_role só lê e oculta.
revoke all on table public.provider_neighbor_notes from public, anon, authenticated;
grant select (id, provider_id, locality_id, body)
  on table public.provider_neighbor_notes to authenticated;
grant insert (provider_id, body) on table public.provider_neighbor_notes to authenticated;
grant select on table public.provider_neighbor_notes to service_role;
grant update (is_deleted) on table public.provider_neighbor_notes to service_role;

-- A cidade do negócio: o alcance de cidade ativo; para o prestador civil (alcance de
-- comunidade) a cidade da comunidade. Determinística quando houver mais de um alcance.
create function private.provider_locality_id(p_provider_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select r.scope_id
        from public.provider_reach r
       where r.provider_id = p_provider_id
         and r.scope_type = 'locality'
         and r.active
       order by r.created_at, r.scope_id
       limit 1
    ),
    (
      select c.locality_id
        from public.provider_reach r
        join public.communities c on c.id = r.scope_id
       where r.provider_id = p_provider_id
         and r.scope_type = 'community'
         and r.active
       order by r.created_at, c.id
       limit 1
    )
  );
$$;

-- Só as funções SECURITY DEFINER abaixo a chamam: o cliente não a executa (ela devolveria a
-- cidade de qualquer negócio, visível ou não).
revoke all on function private.provider_locality_id(uuid) from public, anon, authenticated;

-- Quem pode ler uma nota: membro da cidade da nota, que é a cidade ATUAL do negócio, com
-- o negócio visível a ele; a nota própria sempre; a de outra pessoa só se ela não pediu
-- exclusão de conta. NÃO há filtro de bloqueio, em nenhum sentido: a nota é anônima e quem
-- bloqueia alguém não pode descobrir, pelo sumiço de uma nota, que essa pessoa a escreveu.
-- Recebe as colunas da linha (não relê a tabela) para não recursar na RLS forçada.
create function private.can_read_provider_note(
  p_provider_id uuid,
  p_locality_id uuid,
  p_author_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and private.is_locality_member(p_locality_id)
    and p_locality_id is not distinct from private.provider_locality_id(p_provider_id)
    and private.can_see_provider(p_provider_id)
    and (
      p_author_user_id = (select auth.uid())
      or not private.account_deletion_requested(p_author_user_id)
    );
$$;

revoke all on function private.can_read_provider_note(uuid, uuid, uuid) from public, anon;
grant execute on function private.can_read_provider_note(uuid, uuid, uuid) to authenticated;

-- Antes de gravar: a cidade vem do negócio, o autor vem da sessão e o texto vai aparado.
-- Primeiro o veto de conta, depois o lock da pessoa (duas notas simultâneas não furam o limite), depois a
-- visibilidade (negócio que não existe e negócio que a pessoa não vê dão o mesmo
-- 'business not found' 42501, antes de qualquer contagem: o limite nunca vira oráculo de
-- que o negócio existe). Limites contra spam: 3 notas por autor em cada negócio e 10 por
-- dia no total; a nota ocultada pelo operador ou removida pelo autor continua contando.
create function private.provider_neighbor_notes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_locality_id uuid;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  -- O veto de conta vem primeiro: conta suspensa ou com exclusão pedida recebe o erro do veto,
  -- nunca o do limite (a RLS restritiva também veta, mas só depois deste gatilho).
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_me::text, 0));

  v_locality_id := private.provider_locality_id(new.provider_id);
  if v_locality_id is null
     or not private.can_read_provider_note(new.provider_id, v_locality_id, v_me) then
    raise exception 'business not found' using errcode = '42501';
  end if;

  new.locality_id := v_locality_id;
  new.author_user_id := v_me;
  new.body := pg_catalog.btrim(new.body);
  new.created_at := now();
  new.is_deleted := false;
  new.author_deleted_at := null;

  if (
    select count(*) from public.provider_neighbor_notes n
     where n.author_user_id = v_me and n.provider_id = new.provider_id
  ) >= 3 then
    raise exception 'too many notes for this business' using errcode = '54000';
  end if;
  if (
    select count(*) from public.provider_neighbor_notes n
     where n.author_user_id = v_me and n.created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'too many notes today' using errcode = '54000';
  end if;

  return new;
end;
$$;

revoke all on function private.provider_neighbor_notes_before_insert()
  from public, anon, authenticated;

create trigger provider_neighbor_notes_before_insert
before insert on public.provider_neighbor_notes
for each row execute function private.provider_neighbor_notes_before_insert();

create policy provider_neighbor_notes_select_cidade
on public.provider_neighbor_notes
for select
to authenticated
using (
  not is_deleted
  and author_deleted_at is null
  and private.can_read_provider_note(provider_id, locality_id, author_user_id)
);

-- Escreve quem lê, é membro ATIVO da cidade (read_only lê, não escreve) e não é o dono do
-- negócio. A cidade e o negócio visível já vêm de can_read_provider_note.
create policy provider_neighbor_notes_insert_cidade
on public.provider_neighbor_notes
for insert
to authenticated
with check (
  author_user_id = (select auth.uid())
  and private.can_read_provider_note(provider_id, locality_id, author_user_id)
  and private.is_active_locality_member(locality_id)
  and not exists (
    select 1
      from public.provider_profiles p
     where p.id = provider_id
       and p.owner_user_id = (select auth.uid())
  )
);

-- Mesmo veto das demais tabelas de conteúdo (AUTHZ-006/007): conta suspensa ou com
-- exclusão pedida não escreve; leitura preservada. Não há policy de DELETE: a remoção do autor é
-- lógica, pela RPC delete_my_provider_neighbor_note (que leva o veto dentro).
create policy provider_neighbor_notes_veto_conta_insert
on public.provider_neighbor_notes
as restrictive
for insert
to authenticated
with check ((select private.can_write_own_content()));

-- Escrita do app: SECURITY INVOKER, então toda a RLS acima vale (cidade, membro ativo, dono,
-- veto de conta) e o gatilho põe cidade e autor. Devolve só o que o cliente pode ler.
create function public.add_provider_neighbor_note(p_provider_id uuid, p_body text)
returns table (id uuid, body text, created_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- created_at não tem SELECT para o cliente, então não pode ir em RETURNING; o gatilho grava
  -- created_at := now() e a transação é a mesma, logo now() devolve exatamente o mesmo valor.
  return query
  insert into public.provider_neighbor_notes as n (provider_id, body)
  values (p_provider_id, p_body)
  returning n.id, n.body, now();
end;
$$;

revoke all on function public.add_provider_neighbor_note(uuid, text) from public, anon;
grant execute on function public.add_provider_neighbor_note(uuid, text) to authenticated;

-- Remover a própria nota, só no negócio informado: remoção LÓGICA (author_deleted_at). A nota
-- some para todos, inclusive na lista do autor, mas a linha fica para a denúncia aberta e para
-- os limites. SECURITY DEFINER para devolver "não achei" igual para nota alheia, de outro
-- negócio, inexistente, ocultada ou já removida (sem oráculo); o veto de conta vem de dentro:
-- conta suspensa ou com exclusão pedida recebe 42501 e a rota separa isso de "não é sua".
create function public.delete_my_provider_neighbor_note(p_provider_id uuid, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_rows integer;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  update public.provider_neighbor_notes n
     set author_deleted_at = now()
   where n.id = p_id
     and n.provider_id = p_provider_id
     and n.author_user_id = v_me
     and not n.is_deleted
     and n.author_deleted_at is null;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.delete_my_provider_neighbor_note(uuid, uuid) from public, anon;
grant execute on function public.delete_my_provider_neighbor_note(uuid, uuid) to authenticated;

-- Leitura do app: as notas do negócio, mais novas primeiro, com `is_mine` para a pessoa
-- poder apagar a própria — e nenhuma coluna de autor. SECURITY DEFINER para ler a coluna
-- do autor que o cliente não pode selecionar; a regra de quem lê é a mesma da policy.
--   * Nota de outra pessoa sai só com o DIA (meio-dia no horário de Brasília): a hora exata
--     de uma nota anônima aproxima quem a escreveu de um atendimento. A própria vai com a
--     hora real.
--   * A paginação é por cursor opaco: o id da última nota entregue. Ele não carrega horário.
--     A âncora vale se for do mesmo negócio e da cidade atual dele, e a pessoa pode ler o
--     negócio — mesmo que a nota tenha sido removida, ocultada ou o autor tenha pedido exclusão
--     depois de entregue: a página seguinte vem do mesmo ponto. Cursor desconhecido devolve
--     página vazia (nunca erro que diferencie "existe" de "não existe").
create function public.list_provider_neighbor_notes(
  p_provider_id uuid,
  p_limit integer default 20,
  p_after uuid default null
)
returns table (id uuid, body text, created_at timestamptz, is_mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_cursor_at timestamptz;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  if p_after is not null then
    select c.created_at into v_cursor_at
      from public.provider_neighbor_notes c
     where c.id = p_after
       and c.provider_id = p_provider_id
       and private.can_read_provider_note(c.provider_id, c.locality_id, v_me);
    if v_cursor_at is null then
      return;
    end if;
  end if;

  return query
  select n.id,
         n.body,
         case
           when n.author_user_id = v_me then n.created_at
           else (
             pg_catalog.date_trunc('day', n.created_at at time zone 'America/Sao_Paulo')
             + interval '12 hours'
           ) at time zone 'America/Sao_Paulo'
         end,
         n.author_user_id = v_me
    from public.provider_neighbor_notes n
   where n.provider_id = p_provider_id
     and not n.is_deleted
     and n.author_deleted_at is null
     and private.can_read_provider_note(n.provider_id, n.locality_id, n.author_user_id)
     and (p_after is null or (n.created_at, n.id) < (v_cursor_at, p_after))
   order by n.created_at desc, n.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

revoke all on function public.list_provider_neighbor_notes(uuid, integer, uuid)
  from public, anon;
grant execute on function public.list_provider_neighbor_notes(uuid, integer, uuid)
  to authenticated;

-- ── 3. Denúncia da nota ─────────────────────────────────────────────────────
-- A defesa contra nota abusiva é denunciar (não bloquear): provider_neighbor_note vira alvo.
-- O valor do enum só é USADO dentro de corpos de função (resolvidos em execução), nunca em
-- policy, índice ou default desta mesma migration (a transação ainda não o enxerga).
alter type public.report_target_type add value if not exists 'provider_neighbor_note';

-- Autodenúncia continua barrada em todos os alvos (como em 20260821000032), agora também na nota.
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
    else
      v_owner_id := null;
  end case;

  if v_owner_id is not null and v_owner_id = new.reporter_user_id then
    raise exception 'cannot report your own content';
  end if;

  return new;
end;
$$;

-- Mesma decisão do operador de 20261107044654, com a nota como alvo: ocultar ou remover
-- marca is_deleted (a linha e a evidência ficam; a nota some para todos pela policy).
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
  if p_action in ('hide','remove') then
    if v_author is null then raise exception 'target missing' using errcode = 'P0002'; end if;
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

-- A fila do operador mostra o texto e o nome de quem escreveu a nota (só service_role).
create or replace function public.list_open_reports()
returns table (
  id uuid,
  target_type public.report_target_type,
  target_id uuid,
  reason text,
  created_at timestamptz,
  target_excerpt text,
  target_author_name text,
  open_reports_on_target integer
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
    ) as open_reports_on_target
  from public.reports r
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
        else null
      end as author_id
  ) t on true
  left join public.profiles pr on pr.user_id = t.author_id
  where r.status = 'open'
  order by r.created_at asc;
$$;

revoke all on function public.list_open_reports() from public, anon, authenticated;
grant execute on function public.list_open_reports() to service_role;
