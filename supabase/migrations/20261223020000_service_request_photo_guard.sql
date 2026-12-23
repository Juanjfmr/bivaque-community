-- register_service_request_photo faz UPDATE em posição existente, e o INSERT direto aceitava caminho de outro pedido.

create or replace function private.level_two_service_request_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  if private.has_level_two() or private.is_provider_account(auth.uid()) then
    return new;
  end if;

  raise exception 'level_two_required' using errcode = '42501';
end;
$$;

revoke execute on function private.level_two_service_request_photos()
  from public, anon, authenticated, service_role;

drop trigger if exists a_level_two_service_request_photos on public.service_request_photos;
create trigger a_level_two_service_request_photos
before insert or update on public.service_request_photos
for each row execute function private.level_two_service_request_photos();

alter table public.service_request_photos
  add constraint service_request_photos_path_scope
  check (left(photo_path, char_length(request_id::text) + 1) = request_id::text || '/')
  not valid;
