-- V1-004 (R3, aceito por delegação — ver
-- docs/decisions/ADR-20261130-v1-lentes-ficha-indicacao-relatos.md, "Indicação com consentimento").
--
-- Um membro indica um profissional da cidade (nome, telefone, categoria). O contato de terceiro
-- só vira público depois que o PRÓPRIO profissional aceita, por POST, num link com token. Abrir o
-- link (GET) não decide nada. Recusar apaga a linha. Pendência com mais de 14 dias é apagada por
-- job pg_cron diário e, até lá, já é tratada como inexistente na leitura.
--
-- Desenho:
--   * private.professional_indications guarda o pendente (nome e telefone de terceiro). Fica no
--     schema private, com RLS habilitada e forçada e SEM nenhum grant ao cliente: nem quem indicou
--     lê o pendente (só vê "aguardando confirmação", pela RPC list_my_professional_indications).
--     Nenhuma coluna, nem created_at, é legível pelo cliente (a data de uma indicação aproxima
--     quem indicou quem).
--   * O token tem 32 bytes aleatórios; só o digest sha256 (bytea) é gravado, como nos convites
--     (20260825181742_provider_invitations.sql). O token em claro sai uma vez, na resposta da
--     criação, e nunca é gravado nem logado.
--   * read_professional_indication é STABLE (não escreve nada: o GET repetido não muda a linha) e
--     mostra o telefone MASCARADO. A decisão é dividida: refuse_professional_indication (anon ou
--     sessão) só apaga; accept_professional_indication exige SESSÃO de outra conta que não a de
--     quem indicou (o link sozinho não consente: a conta que aceita fica registrada). Token
--     malformado, desconhecido, expirado, já decidido, de conta suspensa/com exclusão pedida ou
--     de quem tenta aceitar a própria indicação: a MESMA resposta (not_found).
--   * O aceite cria ou liga a ficha: public.indicated_businesses (visível aos membros da cidade),
--     com accepted_by_user_id e accepted_via. O telefone é canonicalizado em E.164 no banco (antes
--     de validar, gravar, comparar e indexar); o número que o profissional confirma vale mais que
--     o indicado. Fica fora de provider_profiles porque aquela tabela exige um DONO.
--   * Retirar a ficha (withdraw_my_indicated_business) apaga nome e telefone e guarda só o
--     sha256 do telefone canônico (private.professional_suppressions): o mesmo número não é
--     indicado nem aceito de novo. A prova do consentimento (quem aceitou, quando) fica na linha de
--     private.professional_indications, sem dado de terceiro.
--   * Tetos por pessoa: 5 pendentes e 5 aceitas em 7 dias, sob o mesmo lock.
--   * "É seu negócio? Assumir ou remover": private.business_claim_requests, gravado pela RPC
--     request_business_claim, que responde igual com ou sem dono, com ou sem ficha visível.
--   * Limite por IP: só nas ROTAS do servidor (private.indicacao_limits, consumido por service_role).
--     A Data API não passa por ele; ali o freio é o teto por pessoa acima.
--
-- Provado em supabase/tests/v1-004-indicacao-profissional.sql.

-- ── 1. A ficha indicada, visível na cidade ──────────────────────────────────

create table public.indicated_businesses (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 80),
  category public.provider_category not null,
  -- E.164 canônico (private.canonical_phone). O cliente não tem SELECT aqui: o telefone sai pela
  -- RPC get_indicated_business_contact, que repete a regra de quem pode ver a ficha.
  contact_phone text not null check (contact_phone ~ '^\+[1-9][0-9]{9,14}$'),
  consented_at timestamptz not null default now(),
  -- Quem aceitou (a conta do profissional) e por qual porta. A conta que apagar o cadastro some
  -- daqui (set null) sem levar a ficha junto.
  accepted_by_user_id uuid references auth.users (id) on delete set null,
  accepted_via text not null default 'link_sessao' check (accepted_via in ('link_sessao')),
  -- Remoção do operador (pedido "remover"): some para todos, a linha fica como evidência.
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

-- A ficha que o aceite "liga": o mesmo telefone na mesma cidade é a mesma ficha.
create unique index indicated_businesses_phone_uniq
  on public.indicated_businesses (locality_id, contact_phone);

alter table public.indicated_businesses enable row level security;
alter table public.indicated_businesses force row level security;

-- Grants mínimos por coluna: o cliente lê só o que a lista mostra; telefone, data de aceite e data
-- de criação ficam fora. Ninguém escreve pelo cliente: a ficha nasce só dentro de
-- accept_professional_indication. service_role lê e oculta (operador).
revoke all on table public.indicated_businesses from public, anon, authenticated, service_role;
grant select (id, locality_id, display_name, category)
  on table public.indicated_businesses to authenticated;
grant select on table public.indicated_businesses to service_role;
grant update (is_deleted) on table public.indicated_businesses to service_role;

create policy indicated_businesses_select_cidade
on public.indicated_businesses
for select
to authenticated
using (not is_deleted and private.is_locality_member(locality_id));

-- ── 2. A indicação pendente ─────────────────────────────────────────────────

-- Telefone canônico: E.164, Brasil por padrão (+55). 92955550001, +5592955550001, 5592955550001 e
-- 092955550001 são o MESMO número. Fora do Brasil só com "+" e código do país. Devolve null quando
-- não é um telefone. IMMUTABLE: depende só do argumento.
create function private.canonical_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_t text := pg_catalog.regexp_replace(coalesce(p_phone, ''), '[[:space:]().-]', '', 'g');
  v_plus boolean;
  v_d text;
  v_n text;
begin
  if v_t !~ '^\+?[0-9]+$' then
    return null;
  end if;
  v_plus := pg_catalog.left(v_t, 1) = '+';
  v_d := pg_catalog.regexp_replace(v_t, '^\+', '');
  if v_plus and v_d !~ '^55' then
    return case when v_d ~ '^[1-9][0-9]{9,14}$' then '+' || v_d end;
  end if;
  if v_plus then
    v_n := pg_catalog.substr(v_d, 3);
  else
    v_d := pg_catalog.regexp_replace(v_d, '^0+', '');
    if pg_catalog.char_length(v_d) in (12, 13) and v_d ~ '^55' then
      v_n := pg_catalog.substr(v_d, 3);
    elsif pg_catalog.char_length(v_d) in (10, 11) then
      v_n := v_d;
    else
      return null;
    end if;
  end if;
  -- DDD (2 dígitos) + celular de 9 dígitos começando em 9, ou fixo de 8 começando em 2 a 5.
  if v_n ~ '^[1-9][0-9]9[0-9]{8}$' or v_n ~ '^[1-9][0-9][2-5][0-9]{7}$' then
    return '+55' || v_n;
  end if;
  return null;
end;
$$;

revoke all on function private.canonical_phone(text) from public, anon, authenticated;

-- O telefone mascarado que o profissional vê na prévia do link: (92) 9****-0001. Só o DDD e os
-- quatro últimos dígitos; o número inteiro ele digita para confirmar.
create function private.mask_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_phone ~ '^\+55[1-9][0-9]9[0-9]{8}$'
      then '(' || pg_catalog.substr(p_phone, 4, 2) || ') 9****-' || pg_catalog.right(p_phone, 4)
    when p_phone ~ '^\+55[1-9][0-9][2-5][0-9]{7}$'
      then '(' || pg_catalog.substr(p_phone, 4, 2) || ') ****-' || pg_catalog.right(p_phone, 4)
    else pg_catalog.left(p_phone, 3) || ' ****-' || pg_catalog.right(p_phone, 4)
  end;
$$;

revoke all on function private.mask_phone(text) from public, anon, authenticated;

-- Quem pediu para retirar a ficha: guarda só o sha256 do telefone canônico (nunca o número).
-- Impede indicar e aceitar de novo o mesmo número. Sem grant e sem policy.
create table private.professional_suppressions (
  phone_hash bytea primary key check (octet_length(phone_hash) = 32),
  created_at timestamptz not null default now()
);

alter table private.professional_suppressions enable row level security;
alter table private.professional_suppressions force row level security;
revoke all on table private.professional_suppressions from public, anon, authenticated, service_role;

-- A indicação e, depois dela, a PROVA do consentimento. Pendente: nome e telefone de terceiro e o
-- digest do token. Aceita ou retirada: nenhum dado de terceiro; fica quem indicou, quem aceitou e
-- quando. Quem indicou e quem aceitou viram null (set null) se a conta for apagada, e a linha da
-- prova sobrevive; a pendência de conta apagada é purgada.
create table private.professional_indications (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities (id) on delete cascade,
  indicated_by_user_id uuid references auth.users (id) on delete set null,
  accepted_by_user_id uuid references auth.users (id) on delete set null,
  status text not null default 'pending_consent'
    check (status in ('pending_consent', 'accepted', 'withdrawn')),
  display_name text check (display_name is null or char_length(display_name) between 2 and 80),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{9,14}$'),
  category public.provider_category not null,
  token_digest bytea unique check (token_digest is null or octet_length(token_digest) = 32),
  business_id uuid references public.indicated_businesses (id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  withdrawn_at timestamptz,
  constraint professional_indications_shape check (
    (status = 'pending_consent'
      and display_name is not null and contact_phone is not null
      and token_digest is not null and business_id is null
      and accepted_by_user_id is null and accepted_at is null and withdrawn_at is null)
    or (status = 'accepted'
      and display_name is null and contact_phone is null
      and token_digest is null and business_id is not null
      and accepted_at is not null and withdrawn_at is null)
    or (status = 'withdrawn'
      and display_name is null and contact_phone is null
      and token_digest is null and business_id is null
      and accepted_at is not null and withdrawn_at is not null)
  )
);

create index professional_indications_pending_by_idx
  on private.professional_indications (indicated_by_user_id)
  where status = 'pending_consent';
create index professional_indications_pending_age_idx
  on private.professional_indications (created_at)
  where status = 'pending_consent';
create index professional_indications_decided_by_idx
  on private.professional_indications (indicated_by_user_id, accepted_at)
  where status in ('accepted', 'withdrawn');

alter table private.professional_indications enable row level security;
alter table private.professional_indications force row level security;
-- Sem grant para ninguém do cliente (nem para quem indicou) e sem policy: leitura e escrita só
-- pelas funções SECURITY DEFINER abaixo.
revoke all on table private.professional_indications from public, anon, authenticated, service_role;

-- Cria a indicação. A cidade é a do membro que indica (vínculo atual e ativo), nunca enviada.
-- O token em claro volta UMA vez, aqui. Veto de conta primeiro (suspensa ou com exclusão pedida),
-- depois o lock da pessoa (duas criações simultâneas não furam o teto) e só então as contagens.
-- Telefone de quem já retirou a própria ficha (supressão): nada é gravado, mas a resposta é igual à
-- de uma criação normal (o indicador não aprende nada sobre o número; o link simplesmente não vale).
create function public.create_professional_indication(
  p_name text,
  p_phone text,
  p_category public.provider_category
)
returns table (id uuid, token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_locality_id uuid;
  v_name text;
  v_phone text;
  v_token text := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  v_id uuid;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('indicacao:' || v_me::text, 0));

  select lm.locality_id
    into v_locality_id
    from public.locality_memberships lm
   where lm.user_id = v_me
     and lm.kind = 'current'
     and lm.access = 'active';
  if v_locality_id is null then
    raise exception 'an active current locality membership is required' using errcode = '42501';
  end if;

  v_name := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g');
  -- Telefone canônico (E.164) antes de validar, comparar e gravar.
  v_phone := private.canonical_phone(p_phone);
  if pg_catalog.char_length(v_name) not between 2 and 80
     or v_name ~ '[[:cntrl:]]'
     or v_phone is null
     or p_category is null then
    raise exception 'invalid professional indication' using errcode = '22023';
  end if;

  if (
    select count(*) from private.professional_indications i
     where i.indicated_by_user_id = v_me and i.status = 'pending_consent'
  ) >= 5 then
    raise exception 'too many pending indications' using errcode = '54000';
  end if;
  -- Teto das aceitas: 5 em 7 dias (as retiradas contam: retirar e indicar de novo não zera).
  if (
    select count(*) from private.professional_indications i
     where i.indicated_by_user_id = v_me
       and i.status in ('accepted', 'withdrawn')
       and i.accepted_at > now() - interval '7 days'
  ) >= 5 then
    raise exception 'too many accepted indications' using errcode = '54000';
  end if;

  if exists (
    select 1 from private.professional_suppressions x
     where x.phone_hash = extensions.digest(v_phone, 'sha256')
  ) then
    return query select pg_catalog.gen_random_uuid(), v_token;
    return;
  end if;

  insert into private.professional_indications as i (
    locality_id, indicated_by_user_id, display_name, contact_phone, category, token_digest
  ) values (
    v_locality_id, v_me, v_name, v_phone, p_category,
    extensions.digest(pg_catalog.decode(v_token, 'hex'), 'sha256')
  )
  returning i.id into v_id;

  return query select v_id, v_token;
end;
$$;

revoke all on function public.create_professional_indication(text, text, public.provider_category)
  from public, anon;
grant execute on function public.create_professional_indication(text, text, public.provider_category)
  to authenticated;

-- O que quem indicou enxerga: só que há indicação aguardando confirmação (id e categoria).
-- Sem nome, sem telefone, sem data, sem estado além de "aguardando".
create function public.list_my_professional_indications()
returns table (id uuid, category public.provider_category, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  return query
  select i.id, i.category, i.status
    from private.professional_indications i
   where i.indicated_by_user_id = v_me
     and i.status = 'pending_consent'
     and i.created_at > now() - interval '14 days'
   order by i.created_at desc, i.id desc;
end;
$$;

revoke all on function public.list_my_professional_indications() from public, anon;
grant execute on function public.list_my_professional_indications() to authenticated;

-- Quem indicou retira a própria pendência (apaga a linha e com ela o telefone de terceiro). Não
-- leva o veto de escrita: apagar dado de terceiro nunca é bloqueado por suspensão da conta.
create function public.withdraw_professional_indication(p_id uuid)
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
  delete from private.professional_indications i
   where i.id = p_id
     and i.indicated_by_user_id = v_me
     and i.status = 'pending_consent';
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.withdraw_professional_indication(uuid) from public, anon;
grant execute on function public.withdraw_professional_indication(uuid) to authenticated;

-- Quando um token ainda vale: pendente, com menos de 14 dias e de quem pode indicar. A conta que
-- indicou foi suspensa ou pediu exclusão depois: o link morre (o profissional vê "não encontrado").
create function private.professional_indication_is_live(
  p_status text,
  p_created_at timestamptz,
  p_indicated_by_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_status = 'pending_consent'
    and p_indicated_by_user_id is not null
    and p_created_at > now() - interval '14 days'
    and not exists (
      select 1 from public.profile_suspensions s where s.user_id = p_indicated_by_user_id
    )
    and not private.account_deletion_requested(p_indicated_by_user_id);
$$;

revoke all on function private.professional_indication_is_live(text, timestamptz, uuid)
  from public, anon, authenticated;

-- GET do link: a prévia, sem consumir e sem escrever. STABLE de propósito (o PostgREST a serve por
-- GET e o Postgres recusa escrita dentro dela). Mostra ao profissional o nome, a categoria, a cidade
-- e o telefone MASCARADO; nunca o número inteiro e nunca quem indicou. Qualquer token que não vale
-- devolve zero linhas, igual: o link não vira oráculo.
create function public.read_professional_indication(p_token text)
returns table (
  display_name text,
  category public.provider_category,
  city_name text,
  phone_masked text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_token is null or p_token !~* '^[0-9a-f]{64}$' then
    return;
  end if;
  return query
  select i.display_name, i.category, l.city_name, private.mask_phone(i.contact_phone)
    from private.professional_indications i
    join public.localities l on l.id = i.locality_id
   where i.token_digest = extensions.digest(pg_catalog.decode(pg_catalog.lower(p_token), 'hex'), 'sha256')
     and private.professional_indication_is_live(i.status, i.created_at, i.indicated_by_user_id);
end;
$$;

revoke all on function public.read_professional_indication(text) from public;
grant execute on function public.read_professional_indication(text) to anon, authenticated;

-- POST recusar: apaga a linha (nome e telefone de terceiro saem do banco). Vale sem sessão: recusar
-- só remove dado. 'refused' | 'not_found' (token que não vale, igual a qualquer outro).
create function public.refuse_professional_indication(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.professional_indications;
begin
  if p_token is null or p_token !~* '^[0-9a-f]{64}$' then
    return 'not_found';
  end if;
  select * into v_row
    from private.professional_indications i
   where i.token_digest = extensions.digest(pg_catalog.decode(pg_catalog.lower(p_token), 'hex'), 'sha256')
   for update;
  if not found
     or not private.professional_indication_is_live(v_row.status, v_row.created_at, v_row.indicated_by_user_id) then
    return 'not_found';
  end if;
  delete from private.professional_indications where id = v_row.id;
  return 'refused';
end;
$$;

revoke all on function public.refuse_professional_indication(text) from public;
grant execute on function public.refuse_professional_indication(text) to anon, authenticated;

-- POST aceitar: SÓ com sessão, e de outra conta que não a de quem indicou. O link sozinho não
-- consente: a conta que aceita (accepted_by_user_id) fica registrada na ficha e na prova.
-- 'accepted' | 'not_found'. Tudo o que não vale responde 'not_found', igual: token malformado,
-- desconhecido, expirado, já decidido, conta que indicou vetada, a PRÓPRIA conta de quem indicou,
-- telefone suprimido (o dono retirou a ficha), ficha removida pelo operador e teto de 5 aceitas em
-- 7 dias do indicador. O telefone confirmado é canonicalizado e VALE mais que o indicado.
create function public.accept_professional_indication(p_token text, p_phone_confirmed text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_phone text;
  v_digest bytea;
  v_by uuid;
  v_row private.professional_indications;
  v_business_id uuid;
  v_deleted boolean;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  -- Veto da conta que aceita e validação da entrada dela: não dependem do token.
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  v_phone := private.canonical_phone(p_phone_confirmed);
  if v_phone is null then
    raise exception 'invalid confirmed phone' using errcode = '22023';
  end if;
  if p_token is null or p_token !~* '^[0-9a-f]{64}$' then
    return 'not_found';
  end if;
  v_digest := extensions.digest(pg_catalog.decode(pg_catalog.lower(p_token), 'hex'), 'sha256');

  select i.indicated_by_user_id into v_by
    from private.professional_indications i
   where i.token_digest = v_digest;
  if not found or v_by is null then
    return 'not_found';
  end if;
  -- Mesmo lock da criação: o teto de aceitas do indicador não é furado por aceites simultâneos.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('indicacao:' || v_by::text, 0));

  select * into v_row
    from private.professional_indications i
   where i.token_digest = v_digest
   for update;
  if not found
     or not private.professional_indication_is_live(v_row.status, v_row.created_at, v_row.indicated_by_user_id)
     or v_row.indicated_by_user_id = v_me then
    return 'not_found';
  end if;

  if (
    select count(*) from private.professional_indications i
     where i.indicated_by_user_id = v_row.indicated_by_user_id
       and i.status in ('accepted', 'withdrawn')
       and i.accepted_at > now() - interval '7 days'
  ) >= 5 then
    return 'not_found';
  end if;

  if exists (
    select 1 from private.professional_suppressions x
     where x.phone_hash = extensions.digest(v_phone, 'sha256')
  ) then
    delete from private.professional_indications where id = v_row.id;
    return 'not_found';
  end if;

  insert into public.indicated_businesses (
    locality_id, display_name, category, contact_phone, accepted_by_user_id, accepted_via
  ) values (
    v_row.locality_id, v_row.display_name, v_row.category, v_phone, v_me, 'link_sessao'
  )
  on conflict (locality_id, contact_phone) do nothing
  returning id into v_business_id;

  if v_business_id is null then
    select b.id, b.is_deleted into v_business_id, v_deleted
      from public.indicated_businesses b
     where b.locality_id = v_row.locality_id and b.contact_phone = v_phone;
    if v_deleted then
      -- O operador removeu esta ficha: a decisão dele vale e o aceite não a traz de volta.
      delete from private.professional_indications where id = v_row.id;
      return 'not_found';
    end if;
  end if;

  update private.professional_indications
     set status = 'accepted',
         display_name = null,
         contact_phone = null,
         token_digest = null,
         business_id = v_business_id,
         accepted_by_user_id = v_me,
         accepted_at = now()
   where id = v_row.id;
  return 'accepted';
end;
$$;

revoke all on function public.accept_professional_indication(text, text) from public, anon;
grant execute on function public.accept_professional_indication(text, text) to authenticated;

-- A ficha é "minha" se a minha conta aceitou (na ficha ou em alguma prova ligada a ela).
create function private.is_my_indicated_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      exists (
        select 1 from public.indicated_businesses b
         where b.id = p_business_id and b.accepted_by_user_id = (select auth.uid())
      )
      or exists (
        select 1 from private.professional_indications i
         where i.business_id = p_business_id and i.accepted_by_user_id = (select auth.uid())
      )
    );
$$;

revoke all on function private.is_my_indicated_business(uuid) from public, anon, authenticated;

-- O contato da ficha indicada: telefone só para membro da cidade e só de ficha não removida; e se a
-- ficha é minha (a conta que aceitou), para o app mostrar "Retirar minha ficha" só a ela.
create function public.get_indicated_business_contact(p_business_id uuid)
returns table (contact_phone text, is_mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select b.contact_phone, private.is_my_indicated_business(b.id)
    from public.indicated_businesses b
   where b.id = p_business_id
     and (select auth.uid()) is not null
     and not b.is_deleted
     and private.is_locality_member(b.locality_id);
$$;

revoke all on function public.get_indicated_business_contact(uuid) from public, anon;
grant execute on function public.get_indicated_business_contact(uuid) to authenticated;

-- "Retirar minha ficha": só a conta que aceitou. Apaga nome e telefone (a linha da ficha sai) e guarda
-- só o sha256 do telefone canônico como supressão; a prova do consentimento vira 'withdrawn', sem
-- dado de terceiro. Não leva o veto de escrita: apagar o próprio dado nunca é bloqueado.
-- Quem não é a conta que aceitou, ficha inexistente e ficha já retirada: false, igual.
create function public.withdraw_my_indicated_business(p_business_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_phone text;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not private.is_my_indicated_business(p_business_id) then
    return false;
  end if;
  select b.contact_phone into v_phone
    from public.indicated_businesses b
   where b.id = p_business_id
   for update;
  if not found then
    return false;
  end if;
  update private.professional_indications
     set status = 'withdrawn', business_id = null, withdrawn_at = now()
   where business_id = p_business_id;
  delete from public.indicated_businesses where id = p_business_id;
  insert into private.professional_suppressions (phone_hash)
  values (extensions.digest(v_phone, 'sha256'))
  on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.withdraw_my_indicated_business(uuid) from public, anon;
grant execute on function public.withdraw_my_indicated_business(uuid) to authenticated;

-- ── 3. Purga de 14 dias ─────────────────────────────────────────────────────
-- Apaga a pendência com mais de 14 dias, ou de conta que indicou e foi apagada (a linha inteira, com
-- nome e telefone). A aceita e a retirada não têm dado de terceiro e ficam como prova do
-- consentimento. Devolve quantas apagou.
create function private.purge_stale_professional_indications()
returns bigint
language sql
security definer
set search_path = ''
as $$
  with removidas as (
    delete from private.professional_indications
     where status = 'pending_consent'
       and (created_at <= now() - interval '14 days' or indicated_by_user_id is null)
    returning 1
  )
  select count(*) from removidas;
$$;

comment on function private.purge_stale_professional_indications() is
  'Apaga indicacoes de profissional pendentes ha 14 dias ou mais (ADR-20261130, indicacao com consentimento). Job diario do pg_cron; service_role pode executar para prova manual.';

revoke all on function private.purge_stale_professional_indications() from public, anon, authenticated;
grant execute on function private.purge_stale_professional_indications() to service_role;

-- Idempotente: reaplicar a migration não cria job duplicado.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'bivaque-professional-indications-purge') then
    perform cron.unschedule('bivaque-professional-indications-purge');
  end if;
end
$$;

select cron.schedule(
  'bivaque-professional-indications-purge',
  '23 4 * * *',
  'select private.purge_stale_professional_indications()'
);

-- ── 4. "É seu negócio? Assumir ou remover" ──────────────────────────────────

create table private.business_claim_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references auth.users (id) on delete cascade,
  -- Id de provider_profiles ou de indicated_businesses (sem FK: são duas tabelas).
  business_id uuid not null,
  kind text not null check (kind in ('claim', 'remove')),
  contact text check (contact is null or char_length(contact) between 3 and 120),
  message text check (message is null or char_length(message) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create unique index business_claim_requests_open_uniq
  on private.business_claim_requests (requester_user_id, business_id, kind)
  where status = 'open';

alter table private.business_claim_requests enable row level security;
alter table private.business_claim_requests force row level security;
revoke all on table private.business_claim_requests from public, anon, authenticated, service_role;

-- Grava o pedido. A resposta é SEMPRE a mesma (void): com dono ou sem dono, com ficha visível ou
-- não, pedido novo ou repetido; assim o pedido não revela se o negócio tem dono nem se existe.
-- Só o teto (5 abertos por pessoa) responde diferente, e ele não depende do negócio.
create function public.request_business_claim(
  p_business_id uuid,
  p_kind text,
  p_contact text default null,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_contact text := nullif(pg_catalog.btrim(coalesce(p_contact, '')), '');
  v_message text := nullif(pg_catalog.btrim(coalesce(p_message, '')), '');
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  if p_business_id is null
     or p_kind is null or p_kind not in ('claim', 'remove')
     or (v_contact is not null and (pg_catalog.char_length(v_contact) not between 3 and 120
                                    or v_contact ~ '[[:cntrl:]]'))
     or (v_message is not null and pg_catalog.char_length(v_message) > 500) then
    raise exception 'invalid business request' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('assumir:' || v_me::text, 0));

  if (
    select count(*) from private.business_claim_requests r
     where r.requester_user_id = v_me and r.status = 'open'
  ) >= 5 then
    raise exception 'too many open business requests' using errcode = '54000';
  end if;

  -- Só ficha que a pessoa enxerga vira pedido; as outras são descartadas em silêncio.
  if private.can_see_provider(p_business_id)
     or exists (
       select 1 from public.indicated_businesses b
        where b.id = p_business_id
          and not b.is_deleted
          and private.is_locality_member(b.locality_id)
     ) then
    insert into private.business_claim_requests (requester_user_id, business_id, kind, contact, message)
    values (v_me, p_business_id, p_kind, v_contact, v_message)
    on conflict (requester_user_id, business_id, kind) where status = 'open' do nothing;
  end if;
end;
$$;

revoke all on function public.request_business_claim(uuid, text, text, text) from public, anon;
grant execute on function public.request_business_claim(uuid, text, text, text) to authenticated;

-- A fila do operador (só service_role): quem pediu o quê sobre qual ficha.
create function public.list_business_claim_requests()
returns table (
  id uuid,
  business_id uuid,
  business_name text,
  kind text,
  contact text,
  message text,
  requester_user_id uuid,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         r.business_id,
         coalesce(p.display_name, b.display_name),
         r.kind,
         r.contact,
         r.message,
         r.requester_user_id,
         r.created_at
    from private.business_claim_requests r
    left join public.provider_profiles p on p.id = r.business_id
    left join public.indicated_businesses b on b.id = r.business_id
   where r.status = 'open'
   order by r.created_at asc, r.id asc;
$$;

revoke all on function public.list_business_claim_requests() from public, anon, authenticated;
grant execute on function public.list_business_claim_requests() to service_role;

-- ── 5. Limite por IP das rotas públicas e do pedido ─────────────────────────
-- Mesmo molde de sessao_nativa_attempt: a chave já chega como HMAC do IP (o servidor não manda o
-- IP em claro); service_role só consome esta ponte.

create table private.indicacao_limits (
  scope text not null check (scope in ('link', 'assumir')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null default now(),
  hits integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (scope, key_hash)
);

create index indicacao_limits_updated_at_idx on private.indicacao_limits (updated_at);

alter table private.indicacao_limits enable row level security;
alter table private.indicacao_limits force row level security;
revoke all on table private.indicacao_limits from public, anon, authenticated, service_role;

create function public.indicacao_limite_ip(
  p_scope text, p_key_hash text, p_max integer, p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  if p_scope is null or p_scope not in ('link', 'assumir')
     or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_max is null or p_max < 1 or p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'invalid indication limiter parameters' using errcode = '22023';
  end if;

  delete from private.indicacao_limits where updated_at < now() - interval '1 day';

  insert into private.indicacao_limits as limites (scope, key_hash)
  values (p_scope, p_key_hash)
  on conflict (scope, key_hash) do update
    set hits = case when limites.window_start <= now() - pg_catalog.make_interval(secs => p_window_seconds)
                    then 1 else limites.hits + 1 end,
        window_start = case when limites.window_start <= now() - pg_catalog.make_interval(secs => p_window_seconds)
                            then now() else limites.window_start end,
        updated_at = now()
  returning hits into v_hits;

  return v_hits <= p_max;
end;
$$;

revoke all on function public.indicacao_limite_ip(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.indicacao_limite_ip(text, text, integer, integer) to service_role;
