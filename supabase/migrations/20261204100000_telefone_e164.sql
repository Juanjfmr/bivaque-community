-- COLD-001 / decisão do dono em 04/12/2026: telefone de provider_profiles em
-- E.164 brasileiro ("+55" + nacional sem o zero de discagem), com índice único
-- parcial nas fichas ativas. Nenhuma migration existente é alterada: as funções
-- são redefinidas com a mesma assinatura, `search_path` vazio, security definer
-- e os mesmos grants.

create function private.phone_e164(p_phone text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_digitos text;
  v_sem_zero text[];
begin
  if p_phone is null or btrim(p_phone) = '' then return null; end if;
  v_digitos := regexp_replace(p_phone, '[^0-9]', '', 'g');
  if v_digitos = '' then
    -- Máscara sem dígito e sem letra é ausência de número; texto com conteúdo é erro.
    if p_phone !~ '[[:alpha:]]' then return null; end if;
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  -- DDI +55 já presente (12 ou 13 dígitos) sai antes da regra nacional.
  if left(v_digitos, 2) = '55' and length(v_digitos) in (12, 13) then
    v_digitos := substr(v_digitos, 3);
  end if;
  -- Zero de discagem (inclui o 0800 digitado como 0800...).
  v_sem_zero := regexp_match(v_digitos, '^0([0-9]{10,11})$');
  if v_sem_zero is not null then v_digitos := v_sem_zero[1]; end if;
  -- Só número brasileiro plausível: DDD 11-99, celular com 9, fixo com 2-5 e 0800.
  if v_digitos !~ '^[1-9]{2}9[0-9]{8}$'
     and v_digitos !~ '^[1-9]{2}[2-5][0-9]{7}$'
     and v_digitos !~ '^800[0-9]{7}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  return '+55' || v_digitos;
end $$;
revoke all on function private.phone_e164(text) from public, anon, authenticated, service_role;

-- Auxiliar do backfill: conversão inválida vira `false`, nunca erro por linha.
create function private.phone_e164_valido(p_phone text)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  perform private.phone_e164(p_phone);
  return true;
exception when sqlstate '22023' then
  return false;
end $$;
revoke all on function private.phone_e164_valido(text) from public, anon, authenticated, service_role;

-- Toda escrita de telefone da ficha (dono, seed, rota de serviço) passa por aqui.
create function private.normalize_provider_phone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.contact_phone := private.phone_e164(new.contact_phone);
  new.secondary_phone := private.phone_e164(new.secondary_phone);
  return new;
end $$;
revoke all on function private.normalize_provider_phone() from public, anon, authenticated, service_role;
create trigger provider_profiles_phone_normalize
  before insert or update of contact_phone, secondary_phone on public.provider_profiles
  for each row execute function private.normalize_provider_phone();

-- Antes do backfill: telefone existente que não converte é erro com SÓ a
-- contagem (o número nunca aparece), no mesmo estilo do bloco de duplicatas.
do $$
declare v_invalidos integer;
begin
  select count(*) into v_invalidos
    from public.provider_profiles
   where (contact_phone is not null and not private.phone_e164_valido(contact_phone))
      or (secondary_phone is not null and not private.phone_e164_valido(secondary_phone));
  if v_invalidos > 0 then
    raise exception 'telefones não conversíveis: %', v_invalidos using errcode = '22023';
  end if;
end $$;

-- Backfill: o lock da carga não deve segurar cada linha da conversão.
alter table public.provider_profiles disable trigger provider_profiles_phone_write_lock;
update public.provider_profiles
   set contact_phone = private.phone_e164(contact_phone),
       secondary_phone = private.phone_e164(secondary_phone);
alter table public.provider_profiles enable trigger provider_profiles_phone_write_lock;

-- Antes do índice: duplicata ativa no mesmo E.164 é erro sem expor o número.
do $$
declare v_duplicados integer;
begin
  select count(*) into v_duplicados
    from (
      select contact_phone
        from public.provider_profiles
       where contact_phone is not null and is_deleted = false
       group by contact_phone
      having count(*) > 1
    ) duplicados;
  if v_duplicados > 0 then
    raise exception 'telefones ativos duplicados: %', v_duplicados using errcode = '23505';
  end if;
end $$;

alter table public.provider_profiles
  drop constraint provider_profiles_contact_phone_check,
  drop constraint provider_profiles_secondary_phone_check,
  add constraint provider_profiles_contact_phone_check
    check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{9,14}$'),
  add constraint provider_profiles_secondary_phone_check
    check (secondary_phone is null or secondary_phone ~ '^\+[1-9][0-9]{9,14}$');

create unique index provider_profiles_contact_phone_active_uq
  on public.provider_profiles (contact_phone)
  where contact_phone is not null and is_deleted = false;

-- O canônico da carga passa a ser o E.164 (mesma assinatura).
create or replace function private.cold_start_canonical_phone(p_phone text)
returns text language sql immutable set search_path = '' as $$
  select private.phone_e164(p_phone);
$$;
revoke all on function private.cold_start_canonical_phone(text) from public, anon, authenticated, service_role;

-- Importação: dedup pelo E.164 e supressão comparando o hash atual com o legado
-- nacional gravado antes desta migration (ficha removida não volta em outro formato).
create or replace function public.import_cold_start_provider(
  p_phone text, p_secondary_phone text, p_display_name text, p_category public.provider_category,
  p_bio text, p_instagram_handle text, p_external_url text, p_seed_referrals_count integer,
  p_neighborhoods_served text[], p_locality_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_phone text := private.cold_start_canonical_phone(p_phone);
  v_secondary_phone text := private.cold_start_canonical_phone(p_secondary_phone);
  v_phone_hashes bytea[];
  v_secondary_hashes bytea[] := '{}';
begin
  if v_phone is null or v_phone !~ '^\+55[0-9]{10,11}$'
     or (v_secondary_phone is not null and v_secondary_phone !~ '^\+55[0-9]{10,11}$') then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  -- Hash E.164, hash nacional legado e, para 0800, o hash legado com o zero de
  -- discagem (o canônico antigo devolvia '0800...' como estava).
  v_phone_hashes := array[
    extensions.digest(v_phone, 'sha256'),
    extensions.digest(substr(v_phone, 4), 'sha256')
  ];
  if substr(v_phone, 4) ~ '^800[0-9]{7}$' then
    v_phone_hashes := v_phone_hashes || extensions.digest('0' || substr(v_phone, 4), 'sha256');
  end if;
  if v_secondary_phone is not null then
    v_secondary_hashes := array[
      extensions.digest(v_secondary_phone, 'sha256'),
      extensions.digest(substr(v_secondary_phone, 4), 'sha256')
    ];
    if substr(v_secondary_phone, 4) ~ '^800[0-9]{7}$' then
      v_secondary_hashes := v_secondary_hashes || extensions.digest('0' || substr(v_secondary_phone, 4), 'sha256');
    end if;
  end if;
  if exists (
    select 1 from private.cold_start_suppressed_phones where phone_hash = any(v_phone_hashes)
  ) or (v_secondary_phone is not null and exists (
    select 1 from private.cold_start_suppressed_phones where phone_hash = any(v_secondary_hashes)
  )) then
    return null;
  end if;
  select id into v_id from public.provider_profiles
   where not is_deleted and private.cold_start_canonical_phone(contact_phone) = v_phone
     and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory')
     and exists (select 1 from public.provider_reach r where r.provider_id = provider_profiles.id
       and r.scope_type = 'locality' and r.scope_id = p_locality_id and r.source = 'free' and r.active)
   for update;
  if v_id is not null then return v_id; end if;
  if exists (select 1 from public.provider_profiles where not is_deleted and
     (private.cold_start_canonical_phone(contact_phone) = v_phone or private.cold_start_canonical_phone(secondary_phone) = v_phone or
       (v_secondary_phone is not null and (private.cold_start_canonical_phone(contact_phone) = v_secondary_phone or private.cold_start_canonical_phone(secondary_phone) = v_secondary_phone)))) then
    return null;
  end if;
  insert into public.provider_profiles (owner_user_id, contact_phone, secondary_phone, display_name, category, bio, instagram_handle, external_url, seed_referrals_count, neighborhoods_served, listing_source, contact_is_public)
  values (null, v_phone, v_secondary_phone, p_display_name, p_category, p_bio, p_instagram_handle, p_external_url, p_seed_referrals_count, coalesce(p_neighborhoods_served, '{}'), 'seed_whatsapp', true)
  returning id into v_id;
  if v_id is not null then
    insert into public.provider_reach (provider_id, scope_type, scope_id, source, active) values (v_id, 'locality', p_locality_id, 'free', true);
  end if;
  return v_id;
end $$;
revoke all on function public.import_cold_start_provider(text,text,text,public.provider_category,text,text,text,integer,text[],uuid) from public, anon, authenticated;
grant execute on function public.import_cold_start_provider(text,text,text,public.provider_category,text,text,text,integer,text[],uuid) to service_role;
