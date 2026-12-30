-- F01 R10: antes da conta a pessoa vê só a quantidade de negócios (decisão do
-- dono, 26/12/2026). A função devolve um inteiro e nada mais, só para o servidor
-- (service_role), e o pedido vem de uma lista fechada: texto livre viraria um jeito
-- de descobrir se um nome está no app.
--
-- Provado em supabase/tests/visitor-business-count.sql.

-- ── 1. limitador, no molde de private.support_guest_limits ──────────────────
create table private.visitor_count_limits (
  scope text not null check (scope in ('ip', 'global')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null default now(),
  hits integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (scope, key_hash)
);

comment on table private.visitor_count_limits is
  'Contadores da quantidade de negócios sem conta. A chave é HMAC-SHA256 (hex) do IP confiável ou da chave fixa do teto global; nunca o valor em claro.';

create index visitor_count_limits_updated_at_idx on private.visitor_count_limits (updated_at);

alter table private.visitor_count_limits enable row level security;
alter table private.visitor_count_limits force row level security;
revoke all on table private.visitor_count_limits from public, anon, authenticated, service_role;

create function private.visitor_count_attempt(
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
  if p_scope is null or p_scope not in ('ip', 'global')
     or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_max is null or p_max < 1
     or p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'invalid visitor limiter parameters' using errcode = '22023';
  end if;

  insert into private.visitor_count_limits as limites (scope, key_hash)
  values (p_scope, p_key_hash)
  on conflict (scope, key_hash) do update
    set hits = case when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                    then 1 else limites.hits + 1 end,
        window_start = case when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                            then now() else limites.window_start end,
        updated_at = now()
  returning hits into v_hits;

  return v_hits <= p_max;
end;
$$;

revoke all on function private.visitor_count_attempt(text, text, integer, integer)
  from public, anon, authenticated, service_role;

-- ── 2. quantos negócios um membro novo da cidade veria ──────────────────────
-- As regras de private.can_see_provider para quem acabou de entrar: alcance na
-- cidade, sem comunidade. Relato de segurança aberto tira o negócio, como na lista.
create function private.count_city_businesses(p_ibge_code text, p_need text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_category public.provider_category;
begin
  -- Os atalhos de apps/app/src/inicio/atalhos.ts e a categoria que cada um abre.
  v_category := case p_need
    when 'aparelho' then 'assistencia_tecnica'
    when 'conserto' then 'casa_e_reformas'
    when 'faxina' then 'casa_e_reformas'
    when 'comida' then 'alimentacao'
    when 'frete' then 'mudanca_e_transporte'
    when 'festa' then 'eventos_e_festas'
    when 'beleza' then 'beleza'
  end::public.provider_category;
  if v_category is null then
    raise exception 'unknown need' using errcode = '22023';
  end if;

  return (
    select count(*)
    from public.provider_profiles p
    where not p.is_deleted
      and p.category = v_category
      -- A lista abre com a busca "faxina", que também acha "diarista".
      and (
        p_need <> 'faxina'
        or concat_ws(' ', p.display_name, p.bio) ~* '\m(faxina|diaristas?\M)'
      )
      and not private.provider_hidden_by_report(p.id)
      and exists (
        select 1
        from public.provider_reach r
        join public.localities l on l.id = r.scope_id
        where r.provider_id = p.id
          and r.active
          and r.scope_type = 'locality'
          and l.ibge_code = p_ibge_code
          and (
            (p.owner_user_id is null and r.source = 'free')
            or exists (
              select 1 from public.provider_accounts a
              where a.auth_user_id = p.owner_user_id and a.revoked_at is null
            )
            or (
              r.source = 'free'
              and not exists (
                select 1 from public.provider_accounts a where a.auth_user_id = p.owner_user_id
              )
              and exists (
                select 1 from public.locality_memberships m
                where m.user_id = p.owner_user_id
                  and m.locality_id = r.scope_id
                  and m.kind = 'current'
                  and m.access = 'active'
              )
            )
          )
      )
  )::integer;
end;
$$;

revoke all on function private.count_city_businesses(text, text)
  from public, anon, authenticated, service_role;

-- ── 3. a ponte: conta a tentativa e só então o número ───────────────────────
-- Nulo é limite atingido. IP antes do global: um IP barrado não gasta o global.
create function public.count_businesses_for_visitor(
  p_ibge_code text,
  p_need text,
  p_ip_hash text,
  p_ip_max integer,
  p_ip_window_seconds integer,
  p_global_hash text,
  p_global_max integer,
  p_global_window_seconds integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.visitor_count_limits where updated_at < now() - interval '1 day';

  if not private.visitor_count_attempt('ip', p_ip_hash, p_ip_max, p_ip_window_seconds) then
    return null;
  end if;
  if not private.visitor_count_attempt(
    'global', p_global_hash, p_global_max, p_global_window_seconds
  ) then
    return null;
  end if;

  return private.count_city_businesses(p_ibge_code, p_need);
end;
$$;

revoke all on function public.count_businesses_for_visitor(
  text, text, text, integer, integer, text, integer, integer
) from public, anon, authenticated, service_role;
grant execute on function public.count_businesses_for_visitor(
  text, text, text, integer, integer, text, integer, integer
) to service_role;
