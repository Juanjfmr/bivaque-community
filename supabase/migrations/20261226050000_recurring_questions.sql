-- F04 — "Perguntas que sempre voltam": só perguntas que já existem na cidade e já
-- têm o que ler. Nada é escrito nem agrupado por nós.
--
-- Entra a pergunta com o "Resumo do Bivaque" ou, se já tem resposta de outra pessoa,
-- a que três famílias seguem (count_question_followers, só o número) ou que três
-- pessoas responderam.
-- SECURITY INVOKER: a RLS de pergunta, resposta e negócio continua valendo.
--
-- Provado em supabase/tests/recurring-questions.sql.
create function public.list_recurring_questions(p_locality_id uuid)
returns table (
  id uuid,
  title text,
  reply_count integer,
  has_summary boolean,
  business_count integer,
  business_id uuid,
  business_name text,
  business_category public.provider_category
)
language sql
stable
security invoker
set search_path = ''
as $$
  with candidates as materialized (
    select q.id, q.title, q.created_at, n.replies, n.people,
      exists (select 1 from public.question_summaries s where s.request_id = q.id) as has_summary
    from public.recommendation_requests q
    cross join lateral (
      select count(*)::integer as replies,
        (count(distinct y.author_id) filter (where y.author_id <> q.author_id))::integer as people
      from public.recommendation_replies y where y.request_id = q.id
    ) n
    where q.locality_id = p_locality_id
      and not exists (
        select 1 from public.hidden_questions h
        where h.request_id = q.id and h.user_id = (select auth.uid())
      )
      and (n.people > 0 or exists (
        select 1 from public.question_summaries s where s.request_id = q.id
      ))
    -- count_question_followers aceita até 100.
    order by has_summary desc, n.people desc, q.created_at desc
    limit 100
  ),
  followed as (
    select f.request_id, f.total
    from public.count_question_followers(array(select c.id from candidates c)) f
  )
  select c.id, c.title, c.replies, c.has_summary, coalesce(b.total, 0), b.ids[1], b.names[1], b.categories[1]
  from candidates c
  left join followed f on f.request_id = c.id
  left join lateral (
    select count(*)::integer as total,
      array_agg(k.id order by k.first_cited, k.id) as ids,
      array_agg(k.display_name order by k.first_cited, k.id) as names,
      array_agg(k.category order by k.first_cited, k.id) as categories
    from (
      select r.provider_id as id, r.display_name, r.category, min(y.created_at) as first_cited
      from public.list_reply_businesses(c.id) r
      join public.recommendation_replies y on y.id = r.reply_id
      where r.provider_id is not null
      group by r.provider_id, r.display_name, r.category
    ) k
  ) b on true
  where c.has_summary or greatest(coalesce(f.total, 0), c.people) >= 3
  order by greatest(coalesce(f.total, 0), c.people) desc, c.has_summary desc, c.created_at desc, c.id
  limit 6;
$$;

comment on function public.list_recurring_questions(uuid) is
  'Até seis perguntas da cidade que têm resposta ou resumo e que mais gente acompanha ou responde. Nunca diz quem.';

revoke all on function public.list_recurring_questions(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_recurring_questions(uuid) to authenticated;
