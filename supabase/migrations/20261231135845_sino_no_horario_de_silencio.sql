-- O ponto de não lidas no sino some no horário de silêncio (F09 R9, F10 R7).
-- O app pergunta só sobre a própria pessoa: sem parâmetro, sem sessão devolve
-- false, e `private.in_quiet_hours` continua fora do alcance da API.

create function public.my_quiet_hours_now()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.in_quiet_hours((select auth.uid())), false);
$$;

revoke all on function public.my_quiet_hours_now() from public, anon, service_role;
grant execute on function public.my_quiet_hours_now() to authenticated;
