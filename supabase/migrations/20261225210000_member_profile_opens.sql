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
