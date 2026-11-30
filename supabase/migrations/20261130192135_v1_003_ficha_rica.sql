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
--    cidade lê e escreve (private.is_locality_member, nunca comparação de enum); o autor
--    nunca é devolvido (sem grant de coluna e RPC de leitura sem a coluna); nota de autor
--    bloqueado (nos dois sentidos), de conta com exclusão pedida ou de conta apagada some.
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
  -- Preenchido pelo gatilho com a sessão; nunca lido nem enviado pelo cliente.
  author_user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 3 and 500),
  created_at timestamptz not null default now()
);

create index provider_neighbor_notes_provider_idx
  on public.provider_neighbor_notes (provider_id, created_at desc, id);
create index provider_neighbor_notes_author_idx
  on public.provider_neighbor_notes (author_user_id, provider_id);

alter table public.provider_neighbor_notes enable row level security;
alter table public.provider_neighbor_notes force row level security;

-- Grants mínimos: o cliente lê só as colunas sem o autor, escreve só o texto e a ficha,
-- apaga a própria nota (a policy decide). Não há UPDATE: nota não se edita, apaga-se e
-- escreve-se outra.
revoke all on table public.provider_neighbor_notes from public, anon, authenticated;
grant select (id, provider_id, locality_id, body, created_at)
  on table public.provider_neighbor_notes to authenticated;
grant insert (provider_id, body) on table public.provider_neighbor_notes to authenticated;
grant delete on table public.provider_neighbor_notes to authenticated;
grant all on table public.provider_neighbor_notes to service_role;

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

revoke all on function private.provider_locality_id(uuid) from public, anon;
grant execute on function private.provider_locality_id(uuid) to authenticated;

-- Quem pode ler uma nota: membro da cidade da nota, que é a cidade ATUAL do negócio, com
-- o negócio visível a ele; a nota própria sempre; a de outra pessoa só se ela não pediu
-- exclusão de conta e não há bloqueio entre as duas (nos dois sentidos). Recebe as
-- colunas da linha (não relê a tabela) para não recursar na RLS forçada.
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
      or (
        not private.account_deletion_requested(p_author_user_id)
        and not exists (
          select 1
            from public.dm_blocks b
           where (b.blocker_user_id = (select auth.uid())
                  and b.blocked_user_id = p_author_user_id)
              or (b.blocker_user_id = p_author_user_id
                  and b.blocked_user_id = (select auth.uid()))
        )
      )
    );
$$;

revoke all on function private.can_read_provider_note(uuid, uuid, uuid) from public, anon;
grant execute on function private.can_read_provider_note(uuid, uuid, uuid) to authenticated;

-- Antes de gravar: a cidade vem do negócio, o autor vem da sessão e o texto vai aparado.
-- Negócio que não existe e negócio que a pessoa não vê dão o mesmo 42501. Limites contra
-- spam: 3 notas por autor em cada negócio e 10 por dia no total.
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

  v_locality_id := private.provider_locality_id(new.provider_id);
  if v_locality_id is null then
    raise exception 'business not found' using errcode = '42501';
  end if;

  new.locality_id := v_locality_id;
  new.author_user_id := v_me;
  new.body := pg_catalog.btrim(new.body);
  new.created_at := now();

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
using (private.can_read_provider_note(provider_id, locality_id, author_user_id));

-- Escreve quem lê (mesma cidade, negócio visível, sem bloqueio) e não é o dono do negócio.
create policy provider_neighbor_notes_insert_cidade
on public.provider_neighbor_notes
for insert
to authenticated
with check (
  author_user_id = (select auth.uid())
  and private.can_read_provider_note(provider_id, locality_id, author_user_id)
  and not exists (
    select 1
      from public.provider_profiles p
     where p.id = provider_id
       and p.owner_user_id = (select auth.uid())
  )
);

create policy provider_neighbor_notes_delete_autor
on public.provider_neighbor_notes
for delete
to authenticated
using (author_user_id = (select auth.uid()));

-- Mesmo veto das demais tabelas de conteúdo (AUTHZ-006/007): conta suspensa ou com
-- exclusão pedida não escreve nem apaga; leitura preservada.
create policy provider_neighbor_notes_veto_conta_insert
on public.provider_neighbor_notes
as restrictive
for insert
to authenticated
with check ((select private.can_write_own_content()));

create policy provider_neighbor_notes_veto_conta_delete
on public.provider_neighbor_notes
as restrictive
for delete
to authenticated
using ((select private.can_write_own_content()));

-- Leitura do app: as notas do negócio, mais novas primeiro, com `is_mine` para a pessoa
-- poder apagar a própria — e nenhuma coluna de autor. SECURITY DEFINER para ler a coluna
-- do autor que o cliente não pode selecionar; a regra de quem lê é a mesma da policy.
create function public.list_provider_neighbor_notes(
  p_provider_id uuid,
  p_limit integer default 20,
  p_before timestamptz default null
)
returns table (id uuid, body text, created_at timestamptz, is_mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  return query
  select n.id, n.body, n.created_at, n.author_user_id = (select auth.uid())
    from public.provider_neighbor_notes n
   where n.provider_id = p_provider_id
     and private.can_read_provider_note(n.provider_id, n.locality_id, n.author_user_id)
     and (p_before is null or n.created_at < p_before)
   order by n.created_at desc, n.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

revoke all on function public.list_provider_neighbor_notes(uuid, integer, timestamptz)
  from public, anon;
grant execute on function public.list_provider_neighbor_notes(uuid, integer, timestamptz)
  to authenticated;
