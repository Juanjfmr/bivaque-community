-- Decisão do dono de 25/12/2026 ("Duas chaves, no perfil"): Força Armada e OM
-- podem aparecer a outros membros se o próprio dono ligar, e só no perfil.
--
-- 1. As linhas antigas com is_visible = true foram marcadas no site antigo, sem
--    este consentimento (o toggle web saiu com o BLOCK-AFFILIATION). Zerar a
--    visibilidade não apaga o valor: o dono continua lendo a própria linha e
--    pode religar cada campo depois.
-- A checagem de termos da OM é NOT VALID e vale também em UPDATE: ela sai e
-- volta em volta da limpeza para uma linha antiga não abortar a migration.
alter table public.profile_affiliations
  drop constraint profile_affiliations_om_no_rank_or_address;

update public.profile_affiliations
   set is_visible = false
 where is_visible;

alter table public.profile_affiliations
  add constraint profile_affiliations_om_no_rank_or_address
  check (
    field <> 'om'
    or (
      value !~* '\m(CPF|CEP|rua|avenida|alameda|travessa|rodovia|estrada|bairro|n[ºo]|numero|número|km)\M'
      and value !~* '\m(capit[ãa]o|tenente|coronel|major|sargento|subtenente|cabo|soldado|almirante|brigadeiro|aspirante|cel|sgt|ten|cap)\M'
    )
  ) not valid;

-- Como a OM agora pode ser lida por outros, o número de documento ou de código postal também é
-- barrado no banco (a escrita direta pela Data API pula o validador do app).
alter table public.profile_affiliations
  add constraint profile_affiliations_om_no_cpf_or_cep
  check (
    field <> 'om'
    or (
      value !~ '[0-9]{3}[. ]?[0-9]{3}[. ]?[0-9]{3}[- ]?[0-9]{2}'
      and value !~ '[0-9]{5}-?[0-9]{3}'
    )
  ) not valid;

-- 2. A leitura de OUTRA pessoa passa a existir de novo, só pela RPC por alvo.
--    A tabela continua sem leitura de terceiro (policy só do dono, RLS
--    habilitada e forçada). A porta volta para authenticated, com os vetos da
--    decisão: leitor autenticado de nível 2, visibilidade do perfil (mesma
--    cidade ou o próprio dono), bloqueios nos dois sentidos, leitor e alvo não
--    suspensos e sem exclusão de conta pedida. Só volta o campo que o dono
--    ligou (is_visible), nunca o outro.
create or replace function public.profile_affiliations_for(p_target_user_id uuid)
returns table (field text, value text, is_visible boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.field, a.value, true
  from public.profile_affiliations a
  where a.user_id = p_target_user_id
    -- So o que o dono marcou como visivel. Oculto nao vira linha nula: nao vira
    -- linha nenhuma, e e indistinguivel de "nunca declarado" (ver o pgTAP).
    and a.is_visible
    -- Quem pergunta precisa ser gente: sem sessao nao ha perfil para ler.
    and (select auth.uid()) is not null
    -- Decisao de 25/12: o leitor precisa ter nivel 2 (documento ou e-mail
    -- funcional confirmados). Nivel 0/1 nao le afiliacao de terceiro.
    and private.access_level((select auth.uid())) = 2
    -- A3: conta suspensa nao le. O veto existia so em WITH CHECK de INSERT, o
    -- que deixava um suspenso com JWT valido (1h) enumerando normalmente.
    and not public.is_account_suspended((select auth.uid()))
    -- Quem pediu exclusao da propria conta tambem nao le terceiro.
    and not private.account_deletion_requested((select auth.uid()))
    -- Titular suspenso nao e exposto (respeitando o prazo da suspensao).
    and not exists (
      select 1
      from public.profile_suspensions s
      where s.user_id = p_target_user_id
        and (s.expires_at is null or s.expires_at > now())
    )
    -- A4: titular que pediu exclusao e ainda nao foi purgado nao e exposto. A
    -- policy de profiles ja tinha esta guarda; a de afiliacao nao tinha.
    and not exists (
      select 1
      from public.account_deletion_requests r
      where r.user_id = p_target_user_id
        and r.finalized_at is null
    )
    -- O mesmo alcance de sempre (visibilidade do perfil): o proprio dono, ou
    -- quem compartilha cidade.
    and (
      p_target_user_id = (select auth.uid())
      or private.shares_locality_with(p_target_user_id)
    )
    -- Bloqueio corta nos dois sentidos: quem bloqueou e quem foi bloqueado nao
    -- ve a afiliacao um do outro.
    and not exists (
      select 1
      from public.dm_blocks b
      where (b.blocker_user_id = (select auth.uid()) and b.blocked_user_id = p_target_user_id)
         or (b.blocker_user_id = p_target_user_id and b.blocked_user_id = (select auth.uid()))
    );
$$;

comment on function public.profile_affiliations_for(uuid) is
  'Leitura por alvo das declaracoes VISIVEIS (Forca Armada e OM), decidida pelo dono em 25/12/2026 ("Duas chaves, no perfil"). Exige leitor autenticado de nivel 2, respeita a visibilidade do perfil, bloqueios nos dois sentidos, suspensao e exclusao de conta pedida; devolve so o campo que o dono ligou. A tabela continua sem leitura de terceiro.';

revoke all on function public.profile_affiliations_for(uuid) from public;
revoke all on function public.profile_affiliations_for(uuid) from anon;
revoke all on function public.profile_affiliations_for(uuid) from authenticated;
grant execute on function public.profile_affiliations_for(uuid) to authenticated;
