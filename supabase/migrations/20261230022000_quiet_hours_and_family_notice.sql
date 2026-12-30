-- Duas escolhas novas nas preferências de aviso (F10 R7), as duas respeitadas
-- por quem envia:
--   quiet_hours        das 22h às 7h, no fuso da cidade da pessoa, nenhum push;
--                      o aviso continua na central. Nasce desligada.
--   invitation_updates aviso de convite da Chave Familiar aceito. Nasce ligada,
--                      que é o que já acontece hoje.
-- Os grants e as políticas da tabela (só a própria linha) valem para as colunas
-- novas.

alter table public.notification_preferences
  add column quiet_hours boolean not null default false,
  add column invitation_updates boolean not null default true;

create function private.state_time_zone(p_state_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_state_code
    when 'AC' then 'America/Rio_Branco'
    when 'AM' then 'America/Manaus'
    when 'RO' then 'America/Porto_Velho'
    when 'RR' then 'America/Boa_Vista'
    when 'MT' then 'America/Cuiaba'
    when 'MS' then 'America/Campo_Grande'
    else 'America/Sao_Paulo'
  end;
$$;

revoke all on function private.state_time_zone(text)
  from public, anon, authenticated, service_role;

create function private.in_quiet_hours(p_user_id uuid, p_at timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.notification_preferences np
     where np.user_id = p_user_id
       and np.quiet_hours
  )
  and (
    select h.local_time >= time '22:00' or h.local_time < time '07:00'
      from (
        select (p_at at time zone private.state_time_zone((
          select l.state_code
            from public.locality_memberships m
            join public.localities l on l.id = m.locality_id
           where m.user_id = p_user_id
             and m.kind = 'current'
           limit 1
        )))::time as local_time
      ) h
  );
$$;

revoke all on function private.in_quiet_hours(uuid, timestamptz)
  from public, anon, authenticated, service_role;

-- Porta única do push: a fila, a reserva do lote e a reserva do aparelho passam
-- por aqui. No silêncio o aviso não fica para a manhã seguinte; ele já está na
-- central.
create or replace function private.push_channel_enabled(p_type text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then false
    when private.notification_type_key(p_type) is null then false
    else private.notification_type_enabled(p_type, p_user_id)
      and exists (
        select 1
        from public.notification_channel_preferences ncp
        where ncp.user_id = p_user_id
          and ncp.notification_type = private.notification_type_key(p_type)
          and ncp.channel = 'push'
          and ncp.enabled
      )
      and not private.in_quiet_hours(p_user_id)
  end;
$$;

create or replace function private.notify_invitation_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status = 'accepted' and new.accepted_by_user_id is not null then
    -- Quem aceita é o ator; quem convidou recebe, se não desligou este aviso.
    if new.inviter_user_id <> new.accepted_by_user_id
      and coalesce(
        (select np.invitation_updates
           from public.notification_preferences np
          where np.user_id = new.inviter_user_id),
        true
      ) then
      insert into public.notifications
        (recipient_user_id, actor_user_id, type, action, target_type, target_id)
      values
        (new.inviter_user_id, new.accepted_by_user_id,
         'invitation_accepted', 'accepted', 'family_invitation', new.id);
    end if;
  end if;

  return new;
end;
$$;
