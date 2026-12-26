begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

\ir fixtures/foundation.inc

insert into public.provider_profiles(id, display_name, category, listing_source, seed_referrals_count)
values
  ('90000000-0000-4000-8000-000000000001', 'Ficha comunitaria', 'alimentacao', 'seed_whatsapp', 0),
  ('90000000-0000-4000-8000-000000000002', 'Outra ficha', 'alimentacao', 'seed_whatsapp', 0);
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
values
  ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000002', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);

create function pg_temp.agir(p_pessoa text)
returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub',
    case when p_pessoa = '' then '' else '10000000-0000-4000-8000-0000000000' || p_pessoa end, true);
  perform set_config('request.jwt.claim.role', case when p_pessoa = '' then 'anon' else 'authenticated' end, true);
  if p_pessoa = '' then set local role anon; else set local role authenticated; end if;
end;
$$;

select pg_temp.agir('');
select throws_ok($$ select public.list_my_provider_referrals() $$, '42501', null, 'anon nao lista');

reset role;
select ok(not has_function_privilege('service_role', 'public.list_my_provider_referrals()', 'execute'),
  'service_role nao ganha a lista');
set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select throws_ok($$ select public.list_my_provider_referrals() $$, '42501', 'authentication required',
  'sessao sem pessoa nao lista');

select pg_temp.agir('02');
select is(public.list_my_provider_referrals(), '[]'::jsonb, 'sem indicacao a lista e vazia');
select lives_ok($$ select public.add_provider_referral('90000000-0000-4000-8000-000000000001', 'Boa entrega') $$,
  'pessoa indica a primeira ficha');
select lives_ok($$ select public.add_provider_referral('90000000-0000-4000-8000-000000000002') $$,
  'pessoa indica a segunda ficha');
select is(jsonb_array_length(public.list_my_provider_referrals()), 2, 'as duas indicacoes aparecem');
select ok(public.list_my_provider_referrals() @> '[{"negocio":"Ficha comunitaria","nota":"Boa entrega","mostrarBairro":false}]',
  'a linha traz o negocio e a nota');
select set_eq($$ select jsonb_object_keys(public.list_my_provider_referrals()->0) $$,
  $$ values ('id'),('nota'),('dia'),('bairro'),('mostrarBairro'),('notaOcultada'),('negocioId'),('negocio'),('categoria') $$,
  'nenhum campo de autoria ou familia');

select pg_temp.agir('04');
select is(public.list_my_provider_referrals(), '[]'::jsonb, 'outra pessoa nao recebe indicacao alheia');

select pg_temp.agir('02');
select is(public.withdraw_provider_referral('90000000-0000-4000-8000-000000000002'), true, 'autor retira');
select is(jsonb_array_length(public.list_my_provider_referrals()), 1, 'indicacao retirada sai da lista');

reset role;
delete from public.locality_memberships where user_id = '10000000-0000-4000-8000-000000000002';
select pg_temp.agir('02');
select is(public.list_my_provider_referrals(), '[]'::jsonb, 'sem vinculo com a cidade a lista fica vazia');

select * from finish();
rollback;
