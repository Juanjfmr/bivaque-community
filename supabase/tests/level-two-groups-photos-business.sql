begin;
create extension if not exists pgtap with schema extensions;
select plan(48);
\ir fixtures/foundation.inc
\ir fixtures/groups.inc
\ir fixtures/communities.inc

create function pg_temp.atualizar_pagina() returns integer language plpgsql as $$
declare linhas integer;
begin
  update public.provider_profiles set display_name='Outro' where id='30000000-0000-4000-8000-000000000001';
  get diagnostics linhas = row_count;
  return linhas;
end $$;

delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';
insert into public.operators (auth_user_id) values ('10000000-0000-4000-8000-000000000001');
insert into public.listings (id, owner_user_id, kind, status, title, description, locality_id, neighborhood, category, price_cents, condition)
values ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','item','draft','Anuncio','Descricao','00000000-0000-4000-8000-000000000001','Centro','outros',100,'used');
insert into public.listing_photos (listing_id,path,position) values ('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001/a.jpg',0);
insert into public.provider_profiles (id,owner_user_id,display_name,category) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Negocio','alimentacao');
insert into public.provider_reach (provider_id,scope_type,scope_id,source) values ('30000000-0000-4000-8000-000000000001','locality','00000000-0000-4000-8000-000000000001','free');
insert into public.provider_profiles (id,owner_user_id,display_name,category) values ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','Outro negocio','alimentacao');
insert into public.provider_reach (provider_id,scope_type,scope_id,source) values ('30000000-0000-4000-8000-000000000004','locality','00000000-0000-4000-8000-000000000001','free');
insert into public.provider_catalog_items (provider_id,title) values ('30000000-0000-4000-8000-000000000001','Item');
insert into public.provider_portfolio_photos (provider_id,photo_path) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001/a.jpg');
insert into public.posts (id,locality_id,user_id,group_id,post_type,content,photo_paths) values ('71000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','photo','Foto',array['10000000-0000-4000-8000-000000000001/a.jpg','10000000-0000-4000-8000-000000000001/b.jpg']);
update public.groups set pinned_post_id = '71000000-0000-4000-8000-000000000001' where id = '40000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select lives_ok($$select public.set_group_default('40000000-0000-4000-8000-000000000001',true)$$,'operador nivel 1 marca grupo padrao');
select ok((select is_default from public.groups where id='40000000-0000-4000-8000-000000000001'),'grupo foi marcado como padrao');
select throws_ok($$select public.create_group('Novo','public','00000000-0000-4000-8000-000000000001')$$,'42501','level_two_required','nivel 1 nao cria grupo por RPC');
select throws_ok($$insert into public.groups (name,visibility,locality_id,created_by,owner_user_id) values ('Novo','public','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001')$$,'42501','level_two_required','nivel 1 nao cria grupo diretamente');
select throws_ok($$update public.groups set name='Outro' where id='40000000-0000-4000-8000-000000000001'$$,'42501','level_two_required','nivel 1 nao altera nome');
select throws_ok($$select public.set_group_rules('40000000-0000-4000-8000-000000000001','Regra')$$,'42501','level_two_required','nivel 1 nao altera regras por RPC');
select throws_ok($$select public.approve_group_member('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002')$$,'42501','level_two_required','nivel 1 nao aprova');
select throws_ok($$select public.add_group_moderator('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')$$,'42501','level_two_required','nivel 1 nao promove');
select lives_ok($$select public.unpin_group_post('40000000-0000-4000-8000-000000000001')$$,'nivel 1 desafixa');
select throws_ok($$select public.pin_group_post('40000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001')$$,'42501','level_two_required','nivel 1 nao fixa');
select throws_ok($$insert into public.posts (locality_id,user_id,group_id,post_type,content,photo_paths) values ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','photo','Foto',array['10000000-0000-4000-8000-000000000001/c.jpg'])$$,'42501','level_two_required','nivel 1 nao publica foto');
select throws_ok($$update public.posts set photo_paths=array['10000000-0000-4000-8000-000000000001/c.jpg'] where id='71000000-0000-4000-8000-000000000001'$$,'42501','level_two_required','nivel 1 nao acrescenta foto');
select lives_ok($$update public.posts set photo_paths=array['10000000-0000-4000-8000-000000000001/b.jpg','10000000-0000-4000-8000-000000000001/a.jpg'] where id='71000000-0000-4000-8000-000000000001'$$,'nivel 1 reordena fotos');
select lives_ok($$update public.posts set photo_paths=array['10000000-0000-4000-8000-000000000001/b.jpg'] where id='71000000-0000-4000-8000-000000000001'$$,'nivel 1 retira foto');
select throws_ok($$insert into public.listing_photos (listing_id,path,position) values ('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001/b.jpg',1)$$,'42501','level_two_required','nivel 1 nao insere foto de anuncio');
select throws_ok($$select public.replace_listing_photo('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001/b.jpg',0)$$,'42501','level_two_required','nivel 1 nao substitui por RPC');
select throws_ok($$update public.listing_photos set path='a1000000-0000-4000-8000-000000000001/b.jpg' where listing_id='a1000000-0000-4000-8000-000000000001'$$,'42501','level_two_required','nivel 1 nao muda caminho');
select lives_ok($$update public.listing_photos set position=1 where listing_id='a1000000-0000-4000-8000-000000000001'$$,'nivel 1 renumera');
select is(pg_temp.atualizar_pagina(),0,'RLS impede update direto da pagina de membro');
select is((select display_name from public.provider_profiles where id='30000000-0000-4000-8000-000000000001'),'Negocio','update direto nao alterou a pagina');
select throws_ok($$select public.update_member_business_page('30000000-0000-4000-8000-000000000001','Outro','alimentacao',null)$$,'42501','level_two_required','nivel 1 nao edita pagina por RPC');
select throws_ok($$insert into public.provider_catalog_items (provider_id,title) values ('30000000-0000-4000-8000-000000000001','Novo')$$,'42501','level_two_required','nivel 1 nao cria item');
select throws_ok($$update public.provider_catalog_items set title='Outro' where provider_id='30000000-0000-4000-8000-000000000001'$$,'42501','level_two_required','nivel 1 nao edita item');
select throws_ok($$insert into public.provider_portfolio_photos (provider_id,photo_path) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001/b.jpg')$$,'42501','level_two_required','nivel 1 nao cria foto de negocio');
select throws_ok($$update public.provider_portfolio_photos set caption='Outra' where provider_id='30000000-0000-4000-8000-000000000001'$$,'42501','level_two_required','nivel 1 nao edita foto de negocio');
select lives_ok($$insert into public.provider_neighbor_notes (provider_id,body) values ('30000000-0000-4000-8000-000000000004','Uma boa experiencia.')$$,'nivel 1 escreve nota de negocio');
select lives_ok($$delete from public.provider_catalog_items where provider_id='30000000-0000-4000-8000-000000000001'$$,'nivel 1 apaga item');
select lives_ok($$delete from public.provider_portfolio_photos where provider_id='30000000-0000-4000-8000-000000000001'$$,'nivel 1 apaga foto');
select lives_ok($$update public.provider_profiles set display_name=display_name where id='30000000-0000-4000-8000-000000000001'$$,'alteracao vazia passa');
reset role;
select throws_ok($$select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','claim','teste',null)$$,'42501','level_two_required','nivel 1 nao reivindica');
select lives_ok($$select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','remove','teste',null)$$,'nivel 1 pede remocao');
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('level_two_groups','level_two_group_memberships','level_two_post_photos','level_two_listing_photos','level_two_business') and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))),'helpers sem execute');
insert into private.member_confirmations (user_id,method) values ('10000000-0000-4000-8000-000000000001','document');
select lives_ok($$select public.approve_group_member('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002')$$,'nivel 2 aprova membro');
select lives_ok($$select public.add_group_moderator('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')$$,'nivel 2 promove moderador');
select lives_ok($$update public.provider_profiles set display_name='Editado' where id='30000000-0000-4000-8000-000000000001'$$,'nivel 2 edita negocio');
delete from private.member_confirmations where user_id='10000000-0000-4000-8000-000000000001';
select lives_ok($$select public.remove_group_moderator('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')$$,'nivel 1 rebaixa moderador');
select lives_ok($$delete from public.group_memberships where group_id='40000000-0000-4000-8000-000000000002' and user_id='10000000-0000-4000-8000-000000000002'$$,'nivel 1 remove membro');
select lives_ok($$update public.provider_profiles set is_deleted=true where id='30000000-0000-4000-8000-000000000001'$$,'nivel 1 pode apagar pagina');
select lives_ok($$select public.transfer_group_ownership('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')$$,'nivel 1 transfere propriedade');
select lives_ok($$select public.delete_group('40000000-0000-4000-8000-000000000002')$$,'nivel 1 apaga grupo');
select set_config('request.jwt.claim.sub','',true);
select lives_ok($$insert into public.provider_catalog_items (provider_id,title) values ('30000000-0000-4000-8000-000000000001','Job')$$,'sem sessao nao e afetado');
insert into private.member_confirmations (user_id,method) values ('10000000-0000-4000-8000-000000000001','document');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select lives_ok($$select public.create_group('Novo','public','00000000-0000-4000-8000-000000000001')$$,'nivel 2 cria grupo');
select lives_ok($$insert into public.listing_photos (listing_id,path,position) values ('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001/b.jpg',2)$$,'nivel 2 insere foto de anuncio');
select lives_ok($$insert into public.posts (locality_id,user_id,group_id,post_type,content,photo_paths) values ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','photo','Foto',array['10000000-0000-4000-8000-000000000001/c.jpg'])$$,'nivel 2 publica foto');
reset role;
update private.family_invitations set status='accepted', accepted_by_user_id='10000000-0000-4000-8000-000000000002', accepted_at=now() where id='20000000-0000-4000-8000-000000000001';
insert into private.family_account_links (invitation_id,holder_user_id,family_user_id) values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');
select is(private.access_level('10000000-0000-4000-8000-000000000002'),2,'familiar herda nivel 2');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select lives_ok($$update public.groups set name='Familiar' where id='40000000-0000-4000-8000-000000000001'$$,'familiar de nivel 2 administra grupo');
select set_config('request.jwt.claim.sub','',true);
insert into auth.users (id,email) values ('10000000-0000-4000-8000-000000000025','prestador@example.invalid');
insert into public.provider_accounts (auth_user_id,invited_by,community_id,locality_id) values ('10000000-0000-4000-8000-000000000025','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000025',true);
select lives_ok($$insert into public.provider_profiles (owner_user_id,display_name,category) values ('10000000-0000-4000-8000-000000000025','Prestador','alimentacao')$$,'prestador mantem pagina');
select lives_ok($$update public.provider_profiles set display_name='Prestador editado' where owner_user_id='10000000-0000-4000-8000-000000000025'$$,'prestador edita pagina');
select * from finish();
rollback;
