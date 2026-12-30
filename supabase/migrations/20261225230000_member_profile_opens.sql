-- Tela de perfil de outra pessoa (GET /api/app/membros/[id]): bloqueio em
-- qualquer sentido e alvo suspenso passam a fechar o perfil inteiro, com a
-- mesma resposta de perfil inexistente.
--
-- Checagem própria da rota, e não mudança em profile_is_visible_to_viewer: o
-- resumo da cidade por e-mail (private.city_digest_content) também usa aquela
-- função para decidir o nome de quem respondeu, e mudaria junto.
--
-- O leitor é sempre o auth.uid(): não há parâmetro de viewer para falsificar.
create function public.member_profile_opens(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    -- Mesma cidade e alvo sem exclusão de conta pedida: a regra de sempre.
    and public.profile_is_visible_to_viewer(p_target_user_id, (select auth.uid()))
    and (
      -- O próprio dono continua vendo o seu perfil, mesmo suspenso.
      p_target_user_id = (select auth.uid())
      or (
        not exists (
          select 1
          from public.profile_suspensions s
          where s.user_id = p_target_user_id
            and (s.expires_at is null or s.expires_at > now())
        )
        and not exists (
          select 1
          from public.dm_blocks b
          where (b.blocker_user_id = (select auth.uid()) and b.blocked_user_id = p_target_user_id)
             or (b.blocker_user_id = p_target_user_id and b.blocked_user_id = (select auth.uid()))
        )
      )
    );
$$;

comment on function public.member_profile_opens(uuid) is
  'Decide se o perfil do alvo abre para quem chama (GET /api/app/membros/[id]): visibilidade de sempre, sem bloqueio em dm_blocks nos dois sentidos e sem suspensão vigente do alvo. O próprio dono não passa pelos dois vetos. Devolve só booleano, sem dizer o motivo.';

revoke all on function public.member_profile_opens(uuid) from public, anon, authenticated, service_role;
grant execute on function public.member_profile_opens(uuid) to authenticated;

-- A cidade do cabeçalho do perfil. Quem está de mudança tem duas cidades, então
-- a do leitor nem sempre é a que os dois têm em comum. Devolve só a cidade em
-- comum (a atual do leitor primeiro), nunca outra cidade do alvo.
create function public.member_profile_shared_city(p_target_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select l.city_name
  from public.locality_memberships mine
  join public.locality_memberships theirs
    on theirs.locality_id = mine.locality_id
   and theirs.user_id = p_target_user_id
  join public.localities l on l.id = mine.locality_id
  where mine.user_id = (select auth.uid())
    and public.member_profile_opens(p_target_user_id)
  order by (mine.kind = 'current') desc
  limit 1;
$$;

comment on function public.member_profile_shared_city(uuid) is
  'Nome da cidade que quem chama e o alvo têm em comum, só quando member_profile_opens permite; senão, nulo. Não revela outra cidade do alvo.';

revoke all on function public.member_profile_shared_city(uuid) from public, anon, authenticated, service_role;
grant execute on function public.member_profile_shared_city(uuid) to authenticated;

-- "Conta confirmada" no perfil: nível 2 do alvo; o familiar herda do titular.
-- Falso é a mesma resposta para conta não confirmada e perfil que não abre.
create function public.member_profile_is_confirmed(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.member_profile_opens(p_target_user_id)
    -- A marca é entre contas confirmadas: quem só tem o CPF não a consulta,
    -- para não montar uma lista de quem é confirmado na cidade.
    and (
      p_target_user_id = (select auth.uid())
      or private.access_level((select auth.uid())) = 2
    )
    and private.access_level(p_target_user_id) = 2;
$$;

comment on function public.member_profile_is_confirmed(uuid) is
  'Diz se a conta do alvo é confirmada (nível 2, com herança do familiar), só quando member_profile_opens permite. Devolve só booleano: nunca o nível, o método, o posto ou o motivo.';

revoke all on function public.member_profile_is_confirmed(uuid) from public, anon, authenticated, service_role;
grant execute on function public.member_profile_is_confirmed(uuid) to authenticated;
