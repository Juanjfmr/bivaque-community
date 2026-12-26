-- F07 — Meu negócio: "Hoje não atendo", férias, como atende e pagamento.
--
-- Tudo é dado do negócio, escrito só pelo dono e lido por quem já vê a ficha.
-- Pagamento é só o meio aceito, de lista fechada: chave Pix, banco ou conta não
-- têm coluna, e o Bivaque não recebe nem repassa dinheiro.
--
-- As datas da pausa não têm SELECT para o app: quem lê passa por
-- `provider_pauses`, que devolve só a pausa que vale hoje. Assim nenhum dia
-- passado sem atendimento fica consultável.
--
-- A escrita segue o molde de `set_business_page_details`: sessão, veto de conta,
-- dono; o gatilho `a_level_two_business` continua exigindo o nível 2 do membro.
--
-- Provado em supabase/tests/business-pause-modes-payment.sql.

alter table public.provider_profiles
  add column closed_on date,
  add column away_until date,
  add column service_modes text[] not null default '{}'
    constraint provider_profiles_service_modes_check check (
      cardinality(service_modes) <= 8
      and array_position(service_modes, null) is null
      and service_modes <@ array[
        'em_casa', 'entrega', 'retirada', 'encomenda',
        'hora_marcada', 'orcamento_gratis', 'garantia', 'emergencia'
      ]::text[]
    ),
  add column payment_methods text[] not null default '{}'
    constraint provider_profiles_payment_methods_check check (
      cardinality(payment_methods) <= 5
      and array_position(payment_methods, null) is null
      and payment_methods <@ array[
        'pix', 'dinheiro', 'debito', 'credito', 'parcelado'
      ]::text[]
    );

comment on column public.provider_profiles.closed_on is
  'Dia, na cidade do negócio, em que o dono avisou "Hoje não atendo". Vence sozinho. Sem SELECT para o app: ler por provider_pauses.';
comment on column public.provider_profiles.away_until is
  'Último dia de férias ou pausa. Vence sozinho. Sem SELECT para o app: ler por provider_pauses.';
comment on column public.provider_profiles.service_modes is
  'Como o negócio atende, de lista fechada.';
comment on column public.provider_profiles.payment_methods is
  'Meios de pagamento aceitos, de lista fechada. Nunca guarda chave Pix nem dado bancário.';

-- provider_profiles tem SELECT só por coluna desde 20261019205306.
grant select (service_modes, payment_methods) on public.provider_profiles to authenticated;

-- O dia de hoje na cidade do negócio: a pausa vence à meia-noite de lá. Fuso pela UF;
-- negócio sem cidade usa o horário de Brasília.
create function private.provider_today(p_provider_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone case (
    select l.state_code
      from public.localities l
     where l.id = private.provider_locality_id(p_provider_id)
  )
    when 'AC' then 'America/Rio_Branco'
    when 'AM' then 'America/Manaus'
    when 'RO' then 'America/Porto_Velho'
    when 'RR' then 'America/Boa_Vista'
    when 'MT' then 'America/Cuiaba'
    when 'MS' then 'America/Campo_Grande'
    else 'America/Sao_Paulo'
  end)::date;
$$;

revoke all on function private.provider_today(uuid)
  from public, anon, authenticated, service_role;

-- A trava comum das três escritas: devolve sem erro só para o dono que pode escrever.
create function private.assert_business_page_owner(p_provider_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  if not public.can_manage_provider_profile(p_provider_id) or not exists (
    select 1
      from public.provider_profiles p
     where p.id = p_provider_id
       and p.owner_user_id = (select auth.uid())
       and not p.is_deleted
  ) then
    raise exception 'only the owner may update this page' using errcode = '42501';
  end if;
end;
$$;

revoke all on function private.assert_business_page_owner(uuid)
  from public, anon, authenticated, service_role;

create function public.set_business_closed_today(p_provider_id uuid, p_closed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_business_page_owner(p_provider_id);
  if p_closed is null then
    raise exception 'invalid business pause' using errcode = '22023';
  end if;
  update public.provider_profiles
     set closed_on = case when p_closed then private.provider_today(p_provider_id) end
   where id = p_provider_id
     and owner_user_id = (select auth.uid());
end;
$$;

-- `p_back_on` é o dia da volta; nulo retira o aviso. De amanhã até 180 dias.
create function public.set_business_away(p_provider_id uuid, p_back_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
begin
  perform private.assert_business_page_owner(p_provider_id);
  v_today := private.provider_today(p_provider_id);
  if p_back_on is not null and p_back_on not between v_today + 1 and v_today + 180 then
    raise exception 'invalid business pause' using errcode = '22023';
  end if;
  update public.provider_profiles
     set away_until = p_back_on - 1
   where id = p_provider_id
     and owner_user_id = (select auth.uid());
end;
$$;

-- Nulo mantém a lista como está: cada editor grava só a sua. Valor fora da lista
-- fechada é 23514 pelo CHECK; repetido some.
create function public.set_business_service_options(
  p_provider_id uuid,
  p_service_modes text[],
  p_payment_methods text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_business_page_owner(p_provider_id);
  if cardinality(p_service_modes) > 20 or cardinality(p_payment_methods) > 20 then
    raise exception 'invalid business page options' using errcode = '22023';
  end if;
  update public.provider_profiles
     set service_modes = case
           when p_service_modes is null then service_modes
           else array(select distinct m from unnest(p_service_modes) m order by m)
         end,
         payment_methods = case
           when p_payment_methods is null then payment_methods
           else array(select distinct m from unnest(p_payment_methods) m order by m)
         end
   where id = p_provider_id
     and owner_user_id = (select auth.uid());
end;
$$;

-- Só a pausa que vale hoje, só de ficha que quem chama já vê. Férias valem mais que
-- "hoje não atendo"; as duas saem para o dono poder desligar cada uma.
create function public.provider_pauses(p_provider_ids uuid[])
returns table (provider_id uuid, closed_today boolean, back_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         p.closed_on is not distinct from d.today,
         case when p.away_until >= d.today then p.away_until + 1 end
    from public.provider_profiles p
    cross join lateral (select private.provider_today(p.id) as today) d
   where (select auth.uid()) is not null
     and cardinality(p_provider_ids) <= 200
     and p.id = any (p_provider_ids)
     and not p.is_deleted
     and (p.closed_on is not null or p.away_until is not null)
     and (p.closed_on = d.today or p.away_until >= d.today)
     and private.can_see_provider(p.id);
$$;

comment on function public.provider_pauses(uuid[]) is
  'A pausa que vale hoje, na cidade do negócio, das fichas que quem chama já vê (até 200). Não devolve pausa vencida nem ficha fora do alcance.';

revoke all on function public.set_business_closed_today(uuid, boolean),
  public.set_business_away(uuid, date),
  public.set_business_service_options(uuid, text[], text[]),
  public.provider_pauses(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.set_business_closed_today(uuid, boolean),
  public.set_business_away(uuid, date),
  public.set_business_service_options(uuid, text[], text[]),
  public.provider_pauses(uuid[])
  to authenticated;
