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
--   * read_professional_indication é STABLE (não escreve nada: o GET repetido não muda a linha);
--     decide_professional_indication é a única porta que muda estado. Token malformado, desconhecido,
--     expirado, já decidido ou de conta suspensa/com exclusão pedida: a MESMA resposta (nada).
--   * O aceite cria ou liga a ficha: public.indicated_businesses (visível aos membros da cidade).
--     Fica fora de provider_profiles porque aquela tabela exige um DONO (owner_user_id not null,
--     unique) e ~20 pontos do módulo de prestador (pedido, conversa, catálogo, notas) dependem do
--     dono; uma ficha sem dono ali abriria pedido e conversa para ninguém. A ficha indicada não
--     recebe pedido, conversa nem nota; o profissional a assume ou remove pelo pedido abaixo.
--   * "É seu negócio? Assumir ou remover": private.business_claim_requests, gravado pela RPC
--     request_business_claim, que responde igual com ou sem dono, com ou sem ficha visível.
--   * Limite por IP das rotas públicas e do pedido: private.indicacao_limits, consumido pelo
--     servidor (service_role, só esta ponte).
--
-- Provado em supabase/tests/v1-004-indicacao-profissional.sql.

-- ── 1. A ficha indicada, visível na cidade ──────────────────────────────────

create table public.indicated_businesses (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 80),
  category public.provider_category not null,
  -- Mesma forma de provider_profiles.contact_phone. O cliente não tem SELECT aqui: o telefone
  -- sai pela RPC get_indicated_business_phone, que repete a regra de quem pode ver a ficha.
  contact_phone text not null check (contact_phone ~ '^\+?[0-9]{10,15}$'),
  consented_at timestamptz not null default now(),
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
-- decide_professional_indication. service_role lê e oculta (operador).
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

-- O telefone da ficha indicada: só membro da cidade, só de ficha não removida.
create function public.get_indicated_business_phone(p_business_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select b.contact_phone
    from public.indicated_businesses b
   where b.id = p_business_id
     and (select auth.uid()) is not null
     and not b.is_deleted
     and private.is_locality_member(b.locality_id);
$$;

revoke all on function public.get_indicated_business_phone(uuid) from public, anon;
grant execute on function public.get_indicated_business_phone(uuid) to authenticated;

-- ── 2. A indicação pendente ─────────────────────────────────────────────────

create table private.professional_indications (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities (id) on delete cascade,
  indicated_by_user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending_consent'
    check (status in ('pending_consent', 'accepted')),
  -- Nome e telefone de terceiro só existem enquanto pendente: ao aceitar, vão para a ficha e
  -- saem daqui. O digest do token também sai: um token usado não casa com mais nada.
  display_name text check (display_name is null or char_length(display_name) between 2 and 80),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9]{10,15}$'),
  category public.provider_category not null,
  token_digest bytea unique check (token_digest is null or octet_length(token_digest) = 32),
  business_id uuid references public.indicated_businesses (id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  constraint professional_indications_shape check (
    (status = 'pending_consent'
      and display_name is not null and contact_phone is not null
      and token_digest is not null and business_id is null and accepted_at is null)
    or (status = 'accepted'
      and display_name is null and contact_phone is null
      and token_digest is null and business_id is not null and accepted_at is not null)
  )
);

create index professional_indications_pending_by_idx
  on private.professional_indications (indicated_by_user_id)
  where status = 'pending_consent';
create index professional_indications_pending_age_idx
  on private.professional_indications (created_at)
  where status = 'pending_consent';

alter table private.professional_indications enable row level security;
alter table private.professional_indications force row level security;
-- Sem grant para ninguém do cliente (nem para quem indicou) e sem policy: leitura e escrita só
-- pelas funções SECURITY DEFINER abaixo.
revoke all on table private.professional_indications from public, anon, authenticated, service_role;

-- Cria a indicação. A cidade é a do membro que indica (vínculo atual e ativo), nunca enviada.
-- O token em claro volta UMA vez, aqui. Veto de conta primeiro (suspensa ou com exclusão pedida),
-- depois o lock da pessoa (duas criações simultâneas não furam o teto) e só então as contagens.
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
  -- Telefone: tira espaço, traço, ponto e parênteses; o resto precisa ser +? e 10 a 15 dígitos.
  v_phone := pg_catalog.regexp_replace(coalesce(p_phone, ''), '[[:space:]().-]', '', 'g');
  if pg_catalog.char_length(v_name) not between 2 and 80
     or v_name ~ '[[:cntrl:]]'
     or v_phone !~ '^\+?[0-9]{10,15}$'
     or p_category is null then
    raise exception 'invalid professional indication' using errcode = '22023';
  end if;

  if (
    select count(*) from private.professional_indications i
     where i.indicated_by_user_id = v_me and i.status = 'pending_consent'
  ) >= 5 then
    raise exception 'too many pending indications' using errcode = '54000';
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
    and p_created_at > now() - interval '14 days'
    and not exists (
      select 1 from public.profile_suspensions s where s.user_id = p_indicated_by_user_id
    )
    and not private.account_deletion_requested(p_indicated_by_user_id);
$$;

revoke all on function private.professional_indication_is_live(text, timestamptz, uuid)
  from public, anon, authenticated;

-- GET do link: a prévia, sem consumir e sem escrever. STABLE de propósito (o PostgREST a serve por
-- GET e o Postgres recusa escrita dentro dela). Mostra ao profissional o próprio nome, a categoria
-- e a cidade; nunca o telefone e nunca quem indicou. Qualquer token que não vale devolve zero
-- linhas, igual: o link não vira oráculo.
create function public.read_professional_indication(p_token text)
returns table (display_name text, category public.provider_category, city_name text)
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
  select i.display_name, i.category, l.city_name
    from private.professional_indications i
    join public.localities l on l.id = i.locality_id
   where i.token_digest = extensions.digest(pg_catalog.decode(pg_catalog.lower(p_token), 'hex'), 'sha256')
     and private.professional_indication_is_live(i.status, i.created_at, i.indicated_by_user_id);
end;
$$;

revoke all on function public.read_professional_indication(text) from public;
grant execute on function public.read_professional_indication(text) to anon, authenticated;

-- POST do link: a única porta que decide. 'accepted' | 'refused' | 'not_found'.
--   * não vale (malformado, desconhecido, expirado, já decidido, conta que indicou vetada): 'not_found';
--   * recusar apaga a linha (nome e telefone de terceiro saem do banco);
--   * aceitar cria a ficha na cidade da indicação ou liga a que já existe para o mesmo telefone
--     (uma ficha removida pelo operador continua removida), e esvazia a pendência;
--   * quem indicou, com sessão, não decide a própria indicação (42501): o consentimento é do
--     profissional. Sem sessão não há como saber; esse limite é documentado no ADR.
create function public.decide_professional_indication(p_token text, p_accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_row private.professional_indications;
  v_business_id uuid;
begin
  if p_token is null or p_token !~* '^[0-9a-f]{64}$' or p_accept is null then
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

  if v_me is not null and v_me = v_row.indicated_by_user_id then
    raise exception 'the indicated professional decides' using errcode = '42501';
  end if;

  if not p_accept then
    delete from private.professional_indications where id = v_row.id;
    return 'refused';
  end if;

  insert into public.indicated_businesses (locality_id, display_name, category, contact_phone)
  values (v_row.locality_id, v_row.display_name, v_row.category, v_row.contact_phone)
  on conflict (locality_id, contact_phone) do nothing
  returning id into v_business_id;

  if v_business_id is null then
    select b.id into v_business_id
      from public.indicated_businesses b
     where b.locality_id = v_row.locality_id and b.contact_phone = v_row.contact_phone;
  end if;

  update private.professional_indications
     set status = 'accepted',
         display_name = null,
         contact_phone = null,
         token_digest = null,
         business_id = v_business_id,
         accepted_at = now()
   where id = v_row.id;
  return 'accepted';
end;
$$;

revoke all on function public.decide_professional_indication(text, boolean) from public;
grant execute on function public.decide_professional_indication(text, boolean) to anon, authenticated;

-- ── 3. Purga de 14 dias ─────────────────────────────────────────────────────
-- Apaga a pendência com mais de 14 dias (a linha inteira, com nome e telefone). A aceita não tem
-- dado de terceiro e fica como registro do consentimento. Devolve quantas apagou.
create function private.purge_stale_professional_indications()
returns bigint
language sql
security definer
set search_path = ''
as $$
  with removidas as (
    delete from private.professional_indications
     where status = 'pending_consent'
       and created_at <= now() - interval '14 days'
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
