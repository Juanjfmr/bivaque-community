-- A foto de perfil deixa de ser legível e listável por qualquer conta autenticada
-- direto no Storage. Desde a entrada por código, "autenticado" não significa
-- membro verificado, e a policy antiga entregava a lista de user_id com foto e
-- cada arquivo, passando por cima do portão de co-localidade de
-- /api/avatar/[userId]. Os leitores do produto (/api/avatar/[userId] e
-- /api/app/voce/avatar) assinam a URL no servidor; o cliente só lê a própria pasta.

drop policy if exists "avatars_select_authenticated" on storage.objects;

create policy "avatars_select_own"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
