-- Negócios da vila: só quem declarou a vila como bairro lê a marca. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

\ir fixtures/foundation.inc

create function pg_temp.agir(p_pessoa text)
returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub',
    case when p_pessoa = 'anon' then '' else '10000000-0000-4000-8000-0000000000' || p_pessoa end, true);
  perform set_config('request.jwt.claim.role', case when p_pessoa = 'anon' then 'anon' else 'authenticated' end, true);
  if p_pessoa = 'anon' then set local role anon; else set local role authenticated; end if;
end;
$$;
create function pg_temp.marcas()
returns text language sql as $$
  select string_agg(right(provider_id::text, 1) || '=' || relation, ',' order by provider_id)
  from public.provider_village_marks
$$;

-- 11: mora na vila. 12: outro bairro. 13: sem bairro. 14: outra cidade, mesma vila escrita.
-- 15: escreveu com caixa e acento diferentes. 16: dono de negócio, mora em outro bairro.
insert into auth.users(id, email)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'vila-' || n || '@example.invalid'
from generate_series(11, 16) n;
insert into public.locality_memberships(user_id, locality_id)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid,
  case n when 14 then '00000000-0000-4000-8000-000000000002'::uuid
         else '00000000-0000-4000-8000-000000000001'::uuid end
from generate_series(11, 16) n;
insert into public.profiles(user_id, display_name, neighborhood)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'Pessoa ' || n,
  case n when 11 then 'Vila Exemplo' when 12 then 'Bairro Civil' when 14 then 'Vila Exemplo'
         when 15 then ' vila  exêmplo ' when 16 then 'Bairro Civil' end
from generate_series(11, 16) n
on conflict (user_id) do update set neighborhood = excluded.neighborhood;

insert into public.provider_profiles(id, display_name, category, listing_source) values
  ('90000000-0000-4000-8000-000000000001', 'Negócio um', 'alimentacao', 'seed_whatsapp'),
  ('90000000-0000-4000-8000-000000000002', 'Negócio dois', 'alimentacao', 'seed_whatsapp'),
  ('90000000-0000-4000-8000-000000000003', 'Negócio sem marca', 'alimentacao', 'seed_whatsapp');
insert into public.provider_profiles(id, display_name, category, owner_user_id) values
  ('90000000-0000-4000-8000-000000000004', 'Negócio com dono', 'alimentacao', '10000000-0000-4000-8000-000000000016');
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
select id, 'locality', '00000000-0000-4000-8000-000000000001', 'free', true
from public.provider_profiles where id::text like '90000000-0000-4000-8000-00000000000%'
on conflict do nothing;

-- escrita
set local role service_role;
select lives_ok($$ insert into public.provider_village_marks(provider_id, locality_id, village, relation) values
  ('90000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Vila Exemplo', 'lives'),
  ('90000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Vila Exemplo', 'delivers'),
  ('90000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Vila Exemplo', 'lives') $$,
  'a carga grava');
select throws_ok($$ insert into public.provider_village_marks(provider_id, locality_id, village, relation) values
  ('90000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Vila Exemplo', 'outro') $$,
  '23514', null, 'so mora ou entrega');

select ok(c.relrowsecurity and c.relforcerowsecurity, 'RLS habilitada e forcada')
from pg_class c where c.oid = 'public.provider_village_marks'::regclass;
select hasnt_column('public', 'provider_profiles', 'village', 'a marca nao fica no negocio');

-- quem lê
select pg_temp.agir('11');
select is(pg_temp.marcas(), '1=lives,2=delivers,4=lives', 'quem mora na vila le mora e entrega');
select throws_ok($$ insert into public.provider_village_marks(provider_id, locality_id, village, relation) values
  ('90000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Vila Exemplo', 'lives') $$,
  '42501', null, 'membro nao cria marca');
select throws_ok($$ update public.provider_village_marks set relation = 'delivers' $$, '42501', null, 'membro nao muda marca');
select throws_ok($$ delete from public.provider_village_marks $$, '42501', null, 'membro nao apaga marca');

select pg_temp.agir('15');
select is(pg_temp.marcas(), '1=lives,2=delivers,4=lives', 'caixa, acento e espaco nao mudam o bairro');

-- quem não lê
select pg_temp.agir('12');
select is(pg_temp.marcas(), null, 'outro bairro nao le');
select is((select count(*)::int from public.provider_village_marks), 0, 'nem a contagem');
select pg_temp.agir('13');
select is(pg_temp.marcas(), null, 'sem bairro nao le');
select pg_temp.agir('14');
select is(pg_temp.marcas(), null, 'outra cidade nao le, mesmo com o mesmo nome de bairro');
select pg_temp.agir('16');
select is(pg_temp.marcas(), null, 'o dono de fora da vila nao le nem a propria marca');
select pg_temp.agir('anon');
select throws_ok($$ select * from public.provider_village_marks $$, '42501', null, 'visitante nao le');

-- a declaração vale na hora, nos dois sentidos
reset role;
update public.profiles set neighborhood = 'Vila Exemplo' where user_id = '10000000-0000-4000-8000-000000000012';
update public.profiles set neighborhood = 'Bairro Civil' where user_id = '10000000-0000-4000-8000-000000000015';
select pg_temp.agir('12');
select is(pg_temp.marcas(), '1=lives,2=delivers,4=lives', 'declarou a vila, passa a ler');
select pg_temp.agir('15');
select is(pg_temp.marcas(), null, 'mudou de bairro, para de ler');

-- cidade que não é mais a atual
reset role;
update public.locality_memberships set kind = 'leaving', leaving_at = current_date + 30
 where user_id = '10000000-0000-4000-8000-000000000012';
select pg_temp.agir('12');
select is(pg_temp.marcas(), null, 'cidade que a pessoa esta deixando nao basta');

-- bloqueio, nos dois sentidos
reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000016');
select pg_temp.agir('11');
select is(pg_temp.marcas(), '1=lives,2=delivers', 'quem bloqueou o dono nao ve a marca');
reset role;
delete from public.dm_blocks where blocker_user_id = '10000000-0000-4000-8000-000000000011';
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000011');
select pg_temp.agir('11');
select is(pg_temp.marcas(), '1=lives,2=delivers', 'quem o dono bloqueou nao ve a marca');

-- negócio fora do alcance, oculto ou removido
reset role;
update public.provider_reach set active = false where provider_id = '90000000-0000-4000-8000-000000000002';
select pg_temp.agir('11');
select is(pg_temp.marcas(), '1=lives', 'negocio que a pessoa nao enxerga nao traz marca');
reset role;
update public.provider_reach set active = true where provider_id = '90000000-0000-4000-8000-000000000002';
insert into public.reports(reporter_user_id, target_type, target_id, category, reason)
values ('10000000-0000-4000-8000-000000000002', 'provider_profile', '90000000-0000-4000-8000-000000000002', 'seguranca', 'Relato sintetico');
select pg_temp.agir('11');
select is(pg_temp.marcas(), '1=lives', 'negocio oculto por relato de seguranca nao traz marca');
reset role;
update public.provider_profiles set is_deleted = true where id = '90000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.provider_village_marks where provider_id = '90000000-0000-4000-8000-000000000001'),
  0, 'negocio removido apaga a marca');

-- conta suspensa
delete from public.dm_blocks where blocker_user_id = '10000000-0000-4000-8000-000000000016';
select pg_temp.agir('11');
select is(pg_temp.marcas(), '4=lives', 'antes da suspensao, le');
reset role;
insert into public.profile_suspensions(user_id) values ('10000000-0000-4000-8000-000000000011');
select pg_temp.agir('11');
select is(pg_temp.marcas(), null, 'conta suspensa nao le');

reset role;
select ok(not has_table_privilege('anon', 'public.provider_village_marks', 'select'), 'anon sem privilegio');
select ok(not has_table_privilege('authenticated', 'public.provider_village_marks', 'insert,update,delete,truncate'),
  'membro so tem leitura');
select * from finish();
rollback;
