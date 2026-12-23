-- Limitador do chamado sem conta e retenção do chamado sem conta.
--
-- Duas peças pequenas, no molde do que já existe:
--   * `private.support_guest_attempt` + ponte `public.support_guest_attempt`:
--     contadores por IP, global da hora (200) e contato (hash SHA-256, nunca o
--     valor em claro), só service_role executa. O IP é contado primeiro; o
--     contato só é contado se o IP (e o teto global) passarem. A rota falha
--     fechado quando a função não responde;
--   * `private.purge_answered_guest_support_tickets` com pg_cron diário: 90 dias
--     depois de respondido, o chamado sem conta perde contato, texto e o teor da
--     resposta (que vira frase fixa), e a linha do outbox daquela resposta sai;
--     180 dias sem resposta também perdem contato e texto, sem marcar como
--     respondido.

-- ── 1. Limitador por IP, global e por contato ───────────────────────────────

create table private.support_guest_limits (
  scope text not null,
  key_hash text not null,
  window_start timestamptz not null default now(),
  hits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (scope, key_hash),
  constraint support_guest_limits_scope check (scope in ('ip', 'contact', 'global')),
  constraint support_guest_limits_hash check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint support_guest_limits_hits check (hits >= 0)
);

comment on table private.support_guest_limits is
  'Contadores do limitador do chamado sem conta. A chave é HMAC-SHA256 (hex) do IP confiável, do contato normalizado ou da chave fixa do teto global; nunca o valor em claro.';

create index support_guest_limits_updated_at_idx
  on private.support_guest_limits (updated_at);

alter table private.support_guest_limits enable row level security;
alter table private.support_guest_limits force row level security;
revoke all on table private.support_guest_limits
  from public, anon, authenticated, service_role;

create function private.support_guest_attempt(
  p_ip_hash text,
  p_contact_hash text,
  p_ip_max integer,
  p_contact_max integer,
  p_window_seconds integer,
  p_global_hash text,
  p_global_max integer,
  p_global_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip_hits integer;
  v_global_hits integer;
  v_contact_hits integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$'
     or p_contact_hash is null or p_contact_hash !~ '^[0-9a-f]{64}$'
     or p_global_hash is null or p_global_hash !~ '^[0-9a-f]{64}$'
     or p_ip_max is null or p_ip_max < 1
     or p_contact_max is null or p_contact_max < 1
     or p_global_max is null or p_global_max < 1
     or p_window_seconds is null or p_window_seconds < 1
     or p_global_window_seconds is null or p_global_window_seconds < 1 then
    raise exception 'invalid support limiter parameters' using errcode = '22023';
  end if;

  delete from private.support_guest_limits where updated_at < now() - interval '1 day';

  -- Ordem fixa em todas as chamadas (IP, global, contato) para duas chamadas
  -- concorrentes não travarem uma na outra. O contato só é contado depois de o
  -- IP passar: um IP barrado não gasta a cota de contato de ninguém.
  insert into private.support_guest_limits as limites (scope, key_hash, hits)
  values ('ip', p_ip_hash, 1)
  on conflict (scope, key_hash) do update
    set hits = case
                 when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                   then 1
                 else limites.hits + 1
               end,
        window_start = case
                         when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                           then now()
                         else limites.window_start
                       end,
        updated_at = now()
  returning hits into v_ip_hits;

  if v_ip_hits > p_ip_max then
    return false;
  end if;

  insert into private.support_guest_limits as limites (scope, key_hash, hits)
  values ('global', p_global_hash, 1)
  on conflict (scope, key_hash) do update
    set hits = case
                 when limites.window_start <= now() - make_interval(secs => p_global_window_seconds)
                   then 1
                 else limites.hits + 1
               end,
        window_start = case
                         when limites.window_start <= now() - make_interval(secs => p_global_window_seconds)
                           then now()
                         else limites.window_start
                       end,
        updated_at = now()
  returning hits into v_global_hits;

  if v_global_hits > p_global_max then
    return false;
  end if;

  insert into private.support_guest_limits as limites (scope, key_hash, hits)
  values ('contact', p_contact_hash, 1)
  on conflict (scope, key_hash) do update
    set hits = case
                 when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                   then 1
                 else limites.hits + 1
               end,
        window_start = case
                         when limites.window_start <= now() - make_interval(secs => p_window_seconds)
                           then now()
                         else limites.window_start
                       end,
        updated_at = now()
  returning hits into v_contact_hits;

  return v_contact_hits <= p_contact_max;
end;
$$;

revoke all on function private.support_guest_attempt(
  text, text, integer, integer, integer, text, integer, integer
) from public, anon, authenticated;
grant execute on function private.support_guest_attempt(
  text, text, integer, integer, integer, text, integer, integer
) to service_role;

create function public.support_guest_attempt(
  p_ip_hash text,
  p_contact_hash text,
  p_ip_max integer,
  p_contact_max integer,
  p_window_seconds integer,
  p_global_hash text,
  p_global_max integer,
  p_global_window_seconds integer
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select private.support_guest_attempt(
    p_ip_hash, p_contact_hash, p_ip_max, p_contact_max, p_window_seconds,
    p_global_hash, p_global_max, p_global_window_seconds
  );
$$;

revoke all on function public.support_guest_attempt(
  text, text, integer, integer, integer, text, integer, integer
) from public, anon, authenticated;
grant execute on function public.support_guest_attempt(
  text, text, integer, integer, integer, text, integer, integer
) to service_role;

-- ── 2. Retenção: respondido há 90 dias ou aberto há 180 dias ─────────────────

create function private.purge_answered_guest_support_tickets()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count bigint := 0;
  v_parcial bigint;
begin
  -- A resposta enfileirada carrega o endereço do contato e o texto; some junto.
  delete from public.outbox o
   where o.type = 'support_answered'
     and exists (
       select 1
       from public.support_tickets t
       where t.id::text = o.payload ->> 'ticket_id'
         and t.user_id is null
         and t.status = 'answered'
         and t.answered_at <= now() - interval '90 days'
     );

  -- Respondido há 90 dias: perde contato, texto e o teor da resposta. A
  -- resposta vira a frase fixa para a constraint de situação seguir coerente.
  update public.support_tickets
     set contact = null,
         body = null,
         reply = 'Resposta apagada pelo prazo de guarda.'
   where user_id is null
     and status = 'answered'
     and answered_at <= now() - interval '90 days'
     and (
       contact is not null
       or body is not null
       or reply is distinct from 'Resposta apagada pelo prazo de guarda.'
     );

  get diagnostics v_parcial = row_count;
  v_count := v_count + v_parcial;

  -- Sem conta e sem resposta há 180 dias: perde contato e texto, mas segue
  -- aberto — não se marca como respondido o que não foi.
  update public.support_tickets
     set contact = null,
         body = null
   where user_id is null
     and status = 'open'
     and created_at <= now() - interval '180 days'
     and (contact is not null or body is not null);

  get diagnostics v_parcial = row_count;
  v_count := v_count + v_parcial;

  return v_count;
end;
$$;

comment on function private.purge_answered_guest_support_tickets() is
  'Apaga contato, texto e teor da resposta do chamado sem conta respondido há 90 dias, e a resposta na fila de envio; chamados sem conta abertos há 180 dias perdem contato e texto sem virar respondidos. Chamada pelo job diário do pg_cron; service_role pode executar para prova manual.';

revoke all on function private.purge_answered_guest_support_tickets()
  from public, anon, authenticated;
grant execute on function private.purge_answered_guest_support_tickets()
  to service_role;

-- Idempotente: reaplicar a migration não cria job duplicado.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'bivaque-support-tickets-purge') then
    perform cron.unschedule('bivaque-support-tickets-purge');
  end if;
end
$$;

select cron.schedule(
  'bivaque-support-tickets-purge',
  '23 4 * * *',
  'select private.purge_answered_guest_support_tickets()'
);
