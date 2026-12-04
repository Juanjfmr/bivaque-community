-- COLD-001 / 04/12/2026: telefone em E.164 com índice único parcial.
-- O backfill da migration roda antes das constraints novas; a conversão dos
-- formatos antigos é provada aqui pelas mesmas funções que ele usa.
begin;
select plan(22);
\ir fixtures/foundation.inc

select is(private.phone_e164('(92) 98888-7777'), '+5592988887777', 'mascara vira E.164');
select is(private.phone_e164('+55 92 98888-7777'), '+5592988887777', 'DDI nao duplica');
select is(private.phone_e164('092 98888-7777'), '+5592988887777', 'zero de discagem sai');
select is(private.phone_e164('0800 123 4567'), '+558001234567', '0800 vira +55800');
select is(private.phone_e164('+5508001234567'), '+558001234567', '0800 com 55 e zero');
select is(private.phone_e164(''), null, 'vazio vira nulo');
select throws_ok($$select private.phone_e164('nao e telefone')$$, '22023', null, 'lixo recusado');
select throws_ok($$select private.phone_e164('+123456')$$, '22023', null, 'numero curto recusado');
select throws_ok($$select private.phone_e164('+442071234567')$$, '22023', null, 'numero estrangeiro recusado');
select throws_ok($$select private.phone_e164('12125551234')$$, '22023', null, 'celular nacional sem o nono digito recusado');
select throws_ok($$select private.phone_e164('9888877777')$$, '22023', null, 'fixo com terceiro digito implausivel recusado');
select is(private.phone_e164('(92) 3232-1234'), '+559232321234', 'fixo valido converte');

-- Escrita pelo dono/rota: o trigger normaliza antes do índice.
insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, contact_is_public)
values ('9d000000-0000-4000-8000-000000000001', null, 'Ficha E164', 'alimentacao', '(92) 98888-7777', true);
select is((select contact_phone from public.provider_profiles where id = '9d000000-0000-4000-8000-000000000001'), '+5592988887777', 'trigger grava E.164');

select throws_ok(
  $$insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, contact_is_public)
    values ('9d000000-0000-4000-8000-000000000002', null, 'Ficha Repetida', 'alimentacao', '+5592988887777', true)$$,
  '23505', null, 'mesmo numero em outro formato e recusado pelo indice');

alter table public.provider_profiles disable trigger provider_profiles_phone_normalize;
select throws_ok(
  $$insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, contact_is_public)
    values ('9d000000-0000-4000-8000-000000000003', null, 'Ficha Lixo', 'alimentacao', 'lixo', true)$$,
  '23514', null, 'check recusa telefone fora do E.164');
-- O trigger desligado acima nao existe mais para o resto da transacao ate religar.
alter table public.provider_profiles enable trigger provider_profiles_phone_normalize;

-- Importação: 0800 no E.164 e dedup pelo E.164 em qualquer formato.
select set_config('test.phone_import', public.import_cold_start_provider(
  '0800 555 1234', null, 'Loja 0800', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001')::text, true);
select is((select contact_phone from public.provider_profiles where id = current_setting('test.phone_import')::uuid), '+558005551234', '0800 importado como +55800');
select is(public.import_cold_start_provider('08005551234', null, 'Loja 0800', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001'), current_setting('test.phone_import')::uuid, 'dedup pelo E.164');

-- Supressão: hash legado nacional continua bloqueando a volta em E.164.
insert into private.cold_start_suppressed_phones (phone_hash)
values (extensions.digest('92977776666', 'sha256'));
select ok(public.import_cold_start_provider('+5592977776666', null, 'Volta Indevida', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001') is null, 'hash nacional gravado antes ainda suprime');

-- Supressão legada do 0800: o canônico antigo devolvia '0800...' como estava.
insert into private.cold_start_suppressed_phones (phone_hash)
values (extensions.digest('08005559999', 'sha256'));
select ok(public.import_cold_start_provider('0800 555 9999', null, 'Volta 0800', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001') is null, 'hash legado do 0800 com zero ainda suprime');

-- Fixo legado gravado com zero de discagem ('0' + DDD + número) também suprime.
insert into private.cold_start_suppressed_phones (phone_hash)
values (extensions.digest('09232325555', 'sha256'));
select ok(public.import_cold_start_provider('(92) 3232-5555', null, 'Volta Fixo', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001') is null, 'hash legado de fixo com zero ainda suprime');

select ok(public.remove_cold_start_provider(current_setting('test.phone_import')::uuid), 'remocao guarda o hash E.164');
select ok(public.import_cold_start_provider('0800 555 1234', null, 'Loja 0800', 'alimentacao', null, null, null, 0, '{}',
  '00000000-0000-4000-8000-000000000001') is null, 'ficha removida nao volta');

select * from finish();
rollback;
