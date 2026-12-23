-- F07 — telefone da página do membro pela RPC `set_member_business_contact`
-- (migration 20261223160000_member_business_contact.sql).
-- O dono grava, torna público e apaga; outro membro, visitante, prestador,
-- conta suspensa, filiação inativa e ficha alheia são recusados; o número
-- privado só o dono lê, o público é lido por outro membro da cidade e não por
-- outra cidade; o UPDATE direto na tabela continua filtrado pela RLS e o
-- número repetido é recusado.
-- Execução somente em Supabase LOCAL: fixtures de exemplo e rollback.
begin;

create extension if not exists pgtap with schema extensions;
select plan(71);

\ir fixtures/foundation.inc
\ir fixtures/communities.inc

-- member-two também precisa de nível 2 para criar a própria página (gatilho
-- a_level_two_business); member-one já tem o documento em foundation.inc.
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values
  ('10000000-0000-4000-8000-000000000002', 'verified', 'active_federal_military', now()),
  ('10000000-0000-4000-8000-000000000004', 'verified', 'active_federal_military', now())
on conflict (user_id) do nothing;
insert into private.member_confirmations (user_id, method)
select user_id, 'document' from private.verification_outcomes
where user_id in (
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000004'
)
on conflict do nothing;

-- Prestador civil (conta convidada) com página própria: a RPC do membro recusa
-- quem tem provider_accounts, e a página dele serve de "ficha alheia".
insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000020', 'civil-provider@example.invalid');
insert into public.provider_accounts (auth_user_id, invited_by, community_id, locality_id)
values (
  '10000000-0000-4000-8000-000000000020',
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001'
);
insert into public.provider_profiles (id, owner_user_id, display_name, category)
values (
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000020',
  'Climatiza',
  'assistencia_tecnica'
);

-- Página do dono (member-one, Manaus) e página de outro membro da mesma cidade.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'test.provider_id',
  public.create_member_business_page('Marmitas da Ju', 'alimentacao', 'Comida caseira')::text,
  true
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'test.provider_b',
  public.create_member_business_page('Costura do Zé', 'assistencia_tecnica', null)::text,
  true
);

-- ── Dono grava, torna público e apaga ──────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', false
     ) $$,
  'owner member saves a private phone'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'phone is stored normalized in E.164'
);
select is(
  (select contact_is_public from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  false,
  'private flag is saved'
);
select is(
  (select display_name from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  'Marmitas da Ju',
  'only the contact columns change'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', true
     ) $$,
  'owner member makes the phone public'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'public keeps the normalized phone'
);
select is(
  (select contact_is_public from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  true,
  'public flag is saved'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '', true
     ) $$,
  'owner member erases the phone with an empty value'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  null::text,
  'empty value erases the phone'
);
select is(
  (select contact_is_public from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  false,
  'public is only kept with a number: empty also clears the flag'
);

-- ── Leitura: privado só o dono; público outro membro da cidade, não de outra ─
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', false
     ) $$,
  'owner saves the phone private again'
);
select is(
  (select contact_phone from public.get_provider_contact_phones(
     current_setting('test.provider_id')::uuid)),
  '+5592988887777',
  'owner reads the private phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is_empty(
  $$ select 1 from public.get_provider_contact_phones(
       current_setting('test.provider_id')::uuid)
      where contact_phone is not null $$,
  'another member of the same city does not read a private phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is_empty(
  $$ select 1 from public.get_provider_contact_phones(
       current_setting('test.provider_id')::uuid)
      where contact_phone is not null $$,
  'a member of another city does not read a private phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', true
     ) $$,
  'owner saves the phone public'
);
select is(
  (select contact_phone from public.get_provider_contact_phones(
     current_setting('test.provider_id')::uuid)),
  '+5592988887777',
  'owner reads the public phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is(
  (select contact_phone from public.get_provider_contact_phones(
     current_setting('test.provider_id')::uuid)),
  '+5592988887777',
  'another member of the same city reads the public phone'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is_empty(
  $$ select 1 from public.get_provider_contact_phones(
       current_setting('test.provider_id')::uuid)
      where contact_phone is not null $$,
  'a member of another city does not read the public phone either'
);

-- ── UPDATE direto na tabela continua filtrado pela RLS ─────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ update public.provider_profiles
        set contact_phone = '+5592977776666', contact_is_public = false
      where id = current_setting('test.provider_id')::uuid $$,
  'owner direct update is filtered by RLS, as before'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'direct update does not change the phone'
);
select is(
  (select contact_is_public from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  true,
  'direct update does not change the visibility'
);

-- ── Recusas: outro membro, ficha alheia, prestador, visitante ──────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'another member cannot set the owner phone'
);
select lives_ok(
  $$ update public.provider_profiles
        set contact_phone = '+5592977776666'
      where id = current_setting('test.provider_id')::uuid $$,
  'another member direct update is filtered by RLS'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'another member direct update leaves the phone untouched'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       '30000000-0000-4000-8000-000000000001'::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'member cannot set the phone of another page'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000020', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       '30000000-0000-4000-8000-000000000001'::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'civil provider account cannot use the member contact RPC'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'authenticated user without a page cannot set the owner phone'
);

reset role;
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'anonymous visitor cannot execute the member contact RPC'
);

-- ── Conta suspensa ─────────────────────────────────────────────────────────
reset role;
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'suspended owner cannot set the page phone'
);
reset role;
delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000001';
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'suspended account leaves the phone untouched'
);

-- ── Filiação inativa (read-only e em saída) ────────────────────────────────
reset role;
update public.locality_memberships
   set access = 'read_only'
 where user_id = '10000000-0000-4000-8000-000000000001'
   and locality_id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'owner with an inactive membership cannot set the page phone'
);
reset role;
update public.locality_memberships
   set access = 'active', kind = 'leaving', leaving_at = current_date + 30
 where user_id = '10000000-0000-4000-8000-000000000001'
   and locality_id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'owner with a leaving membership cannot set the page phone'
);
reset role;
update public.locality_memberships
   set access = 'active', kind = 'current', leaving_at = null
 where user_id = '10000000-0000-4000-8000-000000000001'
   and locality_id = '00000000-0000-4000-8000-000000000001';

-- ── Número repetido: privado passa, público é recusado ─────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', false
     ) $$,
  'owner hides the phone before the private duplicate test'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '(92) 98888-7777', false
     ) $$,
  'a repeated private phone is accepted on another page'
);
reset role;
select ok(
  (select contact_phone = '+5592988887777' and contact_is_public = false
     from public.provider_profiles
    where id = current_setting('test.provider_b')::uuid),
  'the repeated private phone is saved in E.164 and stays private'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 98888-7777', true
     ) $$,
  'owner makes the original phone public again'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '(92) 98888-7777', true
     ) $$,
  '23505', null,
  'a repeated public phone is refused by the unique index'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '', true
     ) $$,
  'the other member erases the repeated private phone'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_b')::uuid),
  null::text,
  'the erased repeated phone is null'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '123', true
     ) $$,
  '22023', null,
  'invalid phone is refused by the format trigger'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'invalid phone leaves the saved phone untouched'
);

-- ── Conta com exclusão pedida ──────────────────────────────────────────────
reset role;
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000001', now() + interval '7 days');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'account with pending deletion cannot set the page phone'
);
reset role;
delete from public.account_deletion_requests
 where user_id = '10000000-0000-4000-8000-000000000001';
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'pending deletion leaves the page phone untouched'
);

-- ── Prestador revogado continua fora da RPC de membro ──────────────────────
reset role;
update public.provider_accounts set revoked_at = now()
 where auth_user_id = '10000000-0000-4000-8000-000000000020';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000020', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       '30000000-0000-4000-8000-000000000001'::uuid, '(92) 97777-6666', true
     ) $$,
  '42501', null,
  'revoked provider account cannot use the member contact RPC'
);
reset role;
update public.provider_accounts set revoked_at = null
 where auth_user_id = '10000000-0000-4000-8000-000000000020';

-- ── Sessão sem sub ─────────────────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 94444-0000', true
     ) $$,
  '28000', null,
  'session without sub is refused as unauthenticated'
);

-- ── Cota de trocas de telefone por conta ───────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'test.provider_quota',
  public.create_member_business_page('Cota de Contato', 'alimentacao', null)::text,
  true
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0001', false
     ) $$,
  'the first phone of the account is saved'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0001', false
     ) $$,
  'repeating the same phone does not spend quota'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0001', true
     ) $$,
  'repeating the same phone as public does not spend quota'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0001', false
     ) $$,
  'repeating the same phone privately again does not spend quota'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0002', false
     ) $$,
  'a second distinct phone passes'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0003', false
     ) $$,
  'a third distinct phone passes'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0004', false
     ) $$,
  'a fourth distinct phone passes'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0005', false
     ) $$,
  'a fifth distinct phone passes'
);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0006', false
     ) $$,
  '54000', 'too many phone changes today',
  'a sixth distinct phone in 24 hours is refused by the quota'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_quota')::uuid),
  '+5592910000005',
  'the quota refusal leaves the last phone untouched'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0005', true
     ) $$,
  'making the same phone public does not spend quota'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '(92) 91000-0005', false
     ) $$,
  'hiding the phone is never blocked by the quota'
);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_quota')::uuid, '', true
     ) $$,
  'erasing the phone is never blocked by the quota'
);
reset role;
select ok(
  (select contact_phone is null and contact_is_public = false
     from public.provider_profiles
    where id = current_setting('test.provider_quota')::uuid),
  'the erased phone is null and private'
);

-- ── Quem perdeu o nível 2: ocultar e apagar passam; trocar continua recusado ─
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '(92) 93333-4444', true
     ) $$,
  'member with level 2 sets the phone public before losing it'
);
reset role;
delete from private.member_confirmations
 where user_id = '10000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '(92) 93333-5555', false
     ) $$,
  '42501', 'level_two_required',
  'without level 2 a new phone is refused'
);
reset role;
select ok(
  (select contact_phone = '+5592933334444' and contact_is_public
     from public.provider_profiles
    where id = current_setting('test.provider_b')::uuid),
  'the refused change without level 2 leaves the phone untouched'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '(92) 93333-4444', false
     ) $$,
  'without level 2 the owner can still hide the phone'
);
reset role;
select ok(
  (select contact_phone = '+5592933334444' and not contact_is_public
     from public.provider_profiles
    where id = current_setting('test.provider_b')::uuid),
  'hiding without level 2 clears only the public flag'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_b')::uuid, '', true
     ) $$,
  'without level 2 the owner can still erase the phone'
);
reset role;
select ok(
  (select contact_phone is null and contact_is_public = false
     from public.provider_profiles
    where id = current_setting('test.provider_b')::uuid),
  'erasing without level 2 clears the phone and the public flag'
);

-- ── Ficha apagada é recusada ───────────────────────────────────────────────
reset role;
update public.provider_profiles set is_deleted = true
 where id = current_setting('test.provider_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.set_member_business_contact(
       current_setting('test.provider_id')::uuid, '(92) 94444-5555', true
     ) $$,
  '42501', 'business page not found',
  'a deleted page is refused by the member contact RPC'
);
reset role;
select is(
  (select contact_phone from public.provider_profiles
    where id = current_setting('test.provider_id')::uuid),
  '+5592988887777',
  'the deleted page keeps its phone untouched'
);

-- ── Grants: authenticated executa; anon e service_role não ─────────────────
select is(
  has_function_privilege(
    'authenticated', 'public.set_member_business_contact(uuid, text, boolean)', 'EXECUTE'
  ),
  true,
  'authenticated can execute the member contact RPC'
);
select is(
  has_function_privilege(
    'anon', 'public.set_member_business_contact(uuid, text, boolean)', 'EXECUTE'
  ),
  false,
  'anon cannot execute the member contact RPC'
);
select is(
  has_function_privilege(
    'service_role', 'public.set_member_business_contact(uuid, text, boolean)', 'EXECUTE'
  ),
  false,
  'service_role cannot execute the member contact RPC'
);

reset role;
select * from finish();
rollback;
