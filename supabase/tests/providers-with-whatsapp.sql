-- O botão Chamar da lista: quem aparece com WhatsApp e quem não pode aparecer.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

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
create function pg_temp.com_whatsapp()
returns text language sql as $$
  select string_agg(right(provider_id::text, 1), ',' order by provider_id)
  from public.providers_with_whatsapp(
    array(select ('90000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 6) n))
$$;

insert into public.provider_profiles(id, display_name, category, listing_source, contact_phone, contact_is_public, is_deleted) values
  ('90000000-0000-4000-8000-000000000001', 'Celular publico', 'alimentacao', 'seed_whatsapp', '+5592981110001', true, false),
  ('90000000-0000-4000-8000-000000000002', 'Celular privado', 'alimentacao', 'seed_whatsapp', '+5592981110002', false, false),
  ('90000000-0000-4000-8000-000000000003', 'Telefone fixo', 'alimentacao', 'seed_whatsapp', '+559232110003', true, false),
  ('90000000-0000-4000-8000-000000000004', 'Sem telefone', 'alimentacao', 'seed_whatsapp', null, false, false),
  ('90000000-0000-4000-8000-000000000005', 'Fora do ar', 'alimentacao', 'seed_whatsapp', '+5592981110005', true, true),
  ('90000000-0000-4000-8000-000000000006', 'Outra cidade', 'alimentacao', 'seed_whatsapp', '+5592981110006', true, false);
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
select ('90000000-0000-4000-8000-00000000000' || n)::uuid, 'locality',
  ('00000000-0000-4000-8000-00000000000' || case n when 6 then 2 else 1 end)::uuid, 'free', true
from generate_series(1, 6) n;

select pg_temp.agir('anon');
select throws_ok($$ select pg_temp.com_whatsapp() $$, '42501', null, 'anonimo nao pergunta');
select pg_temp.agir('02');
select is(pg_temp.com_whatsapp(), '1', 'so celular publico, no ar e na cidade de quem le');
select is(pg_get_function_result('public.providers_with_whatsapp(uuid[])'::regprocedure),
  'TABLE(provider_id uuid)', 'nunca devolve o numero');
select throws_ok($$ select * from public.providers_with_whatsapp(array(select gen_random_uuid() from generate_series(1, 101))) $$,
  '22023', 'too many businesses', 'no maximo 100 por chamada');
select pg_temp.agir('03');
select is(pg_temp.com_whatsapp(), '6', 'membro de outra cidade so ve os de la');
reset role;
update public.provider_reach set active = false where provider_id = '90000000-0000-4000-8000-000000000001';
select pg_temp.agir('02');
select is(pg_temp.com_whatsapp(), null, 'pagina sem alcance nao aparece');
reset role;
select ok(not has_function_privilege('service_role', 'public.providers_with_whatsapp(uuid[])', 'execute'),
  'service_role nao executa');
select * from finish();
rollback;
