-- F02 — "Desde a sua última visita": a resposta mais importante que chegou.
--
-- O horário da última visita não tem coluna nem tabela: fica no aparelho e vem
-- como argumento. SECURITY INVOKER: só devolve o que a RLS já deixa a pessoa ler.
-- Primeiro a pergunta dela, depois a que ela segue, depois a da cidade.
--
-- Provado em supabase/tests/latest-question-news.sql.
create function public.latest_question_news(p_locality_id uuid, p_since timestamptz)
returns table (
  request_id uuid,
  reply_id uuid,
  title text,
  author_id uuid,
  reason text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select q.id, y.id, q.title, y.author_id, m.reason
  from public.recommendation_replies y
  join public.recommendation_requests q on q.id = y.request_id
  cross join lateral (
    select case
      when q.author_id = (select auth.uid()) then 'minha'
      when exists (
        select 1 from public.recommendation_saves s
        where s.request_id = q.id and s.user_id = (select auth.uid())
      ) then 'seguida'
      else 'cidade'
    end as reason
  ) m
  where q.locality_id = p_locality_id
    -- Quem ficou muito tempo fora não relê meses de conversa.
    and y.created_at > greatest(p_since, now() - interval '60 days')
    and y.author_id <> (select auth.uid())
    and not exists (
      select 1 from public.hidden_questions h
      where h.request_id = q.id and h.user_id = (select auth.uid())
    )
    and not exists (
      select 1 from public.dm_blocks b
      where b.blocker_user_id = (select auth.uid())
        and b.blocked_user_id in (y.author_id, q.author_id)
    )
  order by array_position(array['minha', 'seguida', 'cidade'], m.reason), y.created_at desc, y.id
  limit 1;
$$;

comment on function public.latest_question_news(uuid, timestamptz) is
  'A resposta nova mais importante para quem chama desde o instante informado pelo aparelho. Não grava a visita.';

revoke all on function public.latest_question_news(uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.latest_question_news(uuid, timestamptz) to authenticated;
