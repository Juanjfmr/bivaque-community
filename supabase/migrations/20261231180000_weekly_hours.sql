-- Horário por dia da semana, informado pelo dono, para o filtro "Aberto agora". O texto livre
-- (opening_hours) continua sendo o que a página mostra. Formato:
-- {"1": [[480, 1080]]} = segunda (0 é domingo), minutos desde 00:00, até três faixas por dia;
-- fechar antes de abrir atravessa a meia-noite.

alter table public.provider_profiles add column weekly_hours jsonb;

-- provider_profiles tem SELECT só por coluna desde 20261019205306. Escrita só pela função.
grant select (weekly_hours) on public.provider_profiles to authenticated;

create function private.provider_profiles_check_weekly_hours()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_day record;
  v_range jsonb;
  v_open numeric;
  v_close numeric;
begin
  -- Página removida ou que mudou de dono não herda o horário.
  if tg_op = 'UPDATE' and (
    (new.is_deleted and not old.is_deleted)
    or new.owner_user_id is distinct from old.owner_user_id
  ) then
    new.weekly_hours := null;
  end if;

  if new.weekly_hours is null or new.weekly_hours = '{}'::jsonb then
    new.weekly_hours := null;
    return new;
  end if;

  if pg_catalog.jsonb_typeof(new.weekly_hours) <> 'object' then
    raise exception 'invalid weekly hours' using errcode = '22023';
  end if;

  for v_day in select key, value from pg_catalog.jsonb_each(new.weekly_hours) loop
    if v_day.key !~ '^[0-6]$' or pg_catalog.jsonb_typeof(v_day.value) <> 'array' then
      raise exception 'invalid weekly hours' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(v_day.value) not between 1 and 3 then
      raise exception 'invalid weekly hours' using errcode = '22023';
    end if;
    for v_range in select value from pg_catalog.jsonb_array_elements(v_day.value) loop
      if pg_catalog.jsonb_typeof(v_range) <> 'array' then
        raise exception 'invalid weekly hours' using errcode = '22023';
      end if;
      if pg_catalog.jsonb_array_length(v_range) <> 2
         or pg_catalog.jsonb_typeof(v_range -> 0) <> 'number'
         or pg_catalog.jsonb_typeof(v_range -> 1) <> 'number' then
        raise exception 'invalid weekly hours' using errcode = '22023';
      end if;
      v_open := (v_range ->> 0)::numeric;
      v_close := (v_range ->> 1)::numeric;
      if v_open <> pg_catalog.trunc(v_open) or v_close <> pg_catalog.trunc(v_close)
         or v_open not between 0 and 1439 or v_close not between 1 and 1440
         or v_open = v_close then
        raise exception 'invalid weekly hours' using errcode = '22023';
      end if;
    end loop;
  end loop;

  return new;
end;
$$;

revoke all on function private.provider_profiles_check_weekly_hours()
  from public, anon, authenticated, service_role;

create trigger provider_profiles_weekly_hours
before insert or update on public.provider_profiles
for each row execute function private.provider_profiles_check_weekly_hours();

create function public.set_provider_weekly_hours(p_provider_id uuid, p_hours jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_business_page_owner(p_provider_id);

  update public.provider_profiles
     set weekly_hours = p_hours
   where id = p_provider_id;
end;
$$;

revoke all on function public.set_provider_weekly_hours(uuid, jsonb) from public, anon;
grant execute on function public.set_provider_weekly_hours(uuid, jsonb) to authenticated;
