-- Saúde e escolas da cidade, de bases públicas (CNES e Catálogo de Escolas do
-- INEP). Aparecem só na busca do app. Não é o Guia (curado, com artigo e
-- sugestão) nem Negócios (ficha com dono): é referência em volume, escrita só
-- pela carga (service_role) e lida pelos membros da cidade. Sem rua e número:
-- o schema public não guarda endereço; só o bairro.

create table public.local_services (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities (id) on delete restrict,
  source_key text not null check (char_length(source_key) between 3 and 40),
  kind text not null check (kind in ('health', 'school')),
  name text not null check (char_length(name) between 2 and 120),
  service_type text not null check (char_length(service_type) between 2 and 60),
  specialties text[] not null default '{}',
  neighborhood text check (char_length(neighborhood) <= 80),
  phone text check (phone ~ '^[0-9]{8,13}$'),
  has_childcare boolean not null default false,
  source text not null check (char_length(source) between 2 and 160),
  source_date date not null,
  -- Minúsculas e sem acento, montado pela carga; é o único alvo da busca.
  search_text text not null check (char_length(search_text) between 2 and 4000),
  created_at timestamptz not null default now(),
  -- Momento da carga que gravou a linha; o que a carga nova não trouxe sai.
  loaded_at timestamptz not null default now(),
  unique (locality_id, source_key)
);

create index local_services_locality_name_idx on public.local_services (locality_id, name);

alter table public.local_services enable row level security;
alter table public.local_services force row level security;

revoke all on table public.local_services from anon, authenticated;
grant select on table public.local_services to authenticated;
grant all on table public.local_services to service_role;

create policy local_services_select_locality_member
on public.local_services
for select
to authenticated
using (private.is_locality_member(locality_id));

-- Quem pediu para não aparecer vale aqui também. As bases públicas trazem
-- celular sem o nono dígito, então a comparação tenta as duas formas.
create function private.local_service_phone_suppressed(p_phone text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from (values
        (p_phone),
        (case when p_phone ~ '^[1-9]{2}[6-9][0-9]{7}$'
              then left(p_phone, 2) || '9' || substr(p_phone, 3) end)
      ) as forma (numero)
      join private.cold_start_suppressed_phones s
        on s.phone_hash in (
          extensions.digest(forma.numero, 'sha256'),
          extensions.digest('+55' || forma.numero, 'sha256'))
  );
$$;
revoke all on function private.local_service_phone_suppressed(text)
  from public, anon, authenticated, service_role;

create function private.local_services_drop_suppressed_phone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.phone is not null and private.local_service_phone_suppressed(new.phone) then
    new.phone := null;
  end if;
  return new;
end $$;
revoke all on function private.local_services_drop_suppressed_phone()
  from public, anon, authenticated, service_role;

create trigger local_services_drop_suppressed_phone
  before insert or update of phone on public.local_services
  for each row execute function private.local_services_drop_suppressed_phone();

-- Remoção decidida depois da carga também apaga o telefone já gravado.
create function private.local_services_apply_suppression()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.local_services set phone = null
   where phone is not null and private.local_service_phone_suppressed(phone);
  return null;
end $$;
revoke all on function private.local_services_apply_suppression()
  from public, anon, authenticated, service_role;

create trigger local_services_apply_suppression
  after insert on private.cold_start_suppressed_phones
  for each statement execute function private.local_services_apply_suppression();
