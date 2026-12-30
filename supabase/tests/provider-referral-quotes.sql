-- "Quem já chamou, conta": quem lê, o que sai e o que nunca sai.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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
create function pg_temp.falas()
returns text language sql as $$
  select string_agg(quote || '|' || coalesce(neighborhood, '-'), ',' order by provider_id)
  from public.provider_referral_quotes(array[
    '90000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000002']::uuid[])
$$;

insert into auth.users(id, email)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'fala-' || n || '@example.invalid'
from generate_series(11, 14) n;
insert into public.locality_memberships(user_id, locality_id)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, '00000000-0000-4000-8000-000000000001'
from generate_series(11, 14) n;
insert into public.neighborhoods(locality_id, name, center_lat, center_lng)
values ('00000000-0000-4000-8000-000000000001', 'Bairro Civil', -3.1, -60.0) on conflict do nothing;
insert into private.referral_civil_neighborhoods(locality_id, name_key)
values ('00000000-0000-4000-8000-000000000001', private.neighborhood_name_key('Bairro Civil'))
on conflict do nothing;
insert into public.profiles(user_id, display_name, neighborhood)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'Pessoa ' || n,
  case n when 11 then 'Bairro Civil' else 'Vila Militar Teste' end
from generate_series(11, 14) n
on conflict (user_id) do update set neighborhood = excluded.neighborhood;

insert into public.provider_profiles(id, display_name, category, listing_source) values
  ('90000000-0000-4000-8000-000000000001', 'Clima bom', 'alimentacao', 'seed_whatsapp'),
  ('90000000-0000-4000-8000-000000000002', 'Bolo bom', 'alimentacao', 'seed_whatsapp');
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
select id, 'locality', '00000000-0000-4000-8000-000000000001', 'free', true
from public.provider_profiles where id::text like '90000000-0000-4000-8000-00000000000%';
insert into public.provider_referrals(id, provider_id, locality_id, author_user_id, body, show_neighborhood) values
  ('80000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000014', null, true),
  ('80000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 'Veio no dia', true),
  ('80000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000012', 'Segunda nota', false),
  ('80000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000013', 'Entregou quente', true);

select pg_temp.agir('anon');
select throws_ok($$ select pg_temp.falas() $$, '42501', null, 'anonimo nao le');

select pg_temp.agir('02');
select is(pg_temp.falas(), 'Veio no dia|Bairro Civil,Entregou quente|-',
  'uma nota por negocio, com bairro so quando civil e autorizado');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys((select to_jsonb(q)
    from public.provider_referral_quotes(array['90000000-0000-4000-8000-000000000001']::uuid[]) q)) k),
  'neighborhood,provider_id,quote', 'sem autor, id nem dia');
select throws_ok($$ select * from public.provider_referral_quotes(array(select gen_random_uuid() from generate_series(1, 101))) $$,
  '22023', 'too many businesses', 'no maximo 100 por chamada');
select is_empty($$ select * from public.provider_referral_quotes('{}'::uuid[]) $$, 'lista vazia nao devolve nada');

select pg_temp.agir('03');
select is(pg_temp.falas(), null, 'membro de outra cidade nao le');

reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000011');
select pg_temp.agir('02');
select is(pg_temp.falas(), 'Veio no dia|Bairro Civil,Entregou quente|-', 'bloqueio nao muda a lista: nao revela autoria');

reset role;
update public.provider_referrals set note_hidden = true where id = '80000000-0000-4000-8000-000000000002';
select pg_temp.agir('02');
select is(pg_temp.falas(), 'Segunda nota|-,Entregou quente|-', 'nota ocultada pela moderacao sai');

reset role;
update public.provider_referrals set withdrawn_at = now() where id = '80000000-0000-4000-8000-000000000003';
select pg_temp.agir('02');
select is(pg_temp.falas(), 'Entregou quente|-', 'indicacao retirada sai');

reset role;
update public.provider_referrals set removed = true where id = '80000000-0000-4000-8000-000000000004';
select pg_temp.agir('02');
select is(pg_temp.falas(), null, 'indicacao removida sai');

reset role;
update public.provider_referrals set removed = false where id = '80000000-0000-4000-8000-000000000004';
update public.provider_profiles set is_deleted = true where id = '90000000-0000-4000-8000-000000000002';
select pg_temp.agir('02');
select is(pg_temp.falas(), null, 'negocio fora do ar nao aparece');

reset role;
select ok(not has_function_privilege('service_role', 'public.provider_referral_quotes(uuid[])', 'execute'),
  'service_role nao executa');
select * from finish();
rollback;
