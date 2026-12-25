-- "Resumo do Bivaque": resposta escrita pela equipe, marcada como tal, para uma
-- pergunta que já entra com conteúdo. Não é resposta de membro: não conta, não
-- avisa e não tem autoria de pessoa. Só a carga (service_role) escreve.

create table public.question_summaries (
  request_id uuid primary key
    references public.recommendation_requests (id) on delete cascade,
  body text not null check (char_length(body) between 10 and 2000),
  created_at timestamptz not null default now()
);

alter table public.question_summaries enable row level security;
alter table public.question_summaries force row level security;

revoke all on table public.question_summaries from anon, authenticated;
grant select on table public.question_summaries to authenticated;
grant all on table public.question_summaries to service_role;

-- Lê quem lê a pergunta: a RLS de recommendation_requests vale na subconsulta.
create policy question_summaries_select_with_request
on public.question_summaries
for select
to authenticated
using (
  exists (
    select 1 from public.recommendation_requests r
     where r.id = request_id and not r.is_deleted
  )
);
