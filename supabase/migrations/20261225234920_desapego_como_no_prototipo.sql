-- Desapego como no protótipo: até cinco fotos em ordem, quatro condições,
-- forma de pagamento e descrição opcional.
--
-- O prazo não muda de coluna nem de estado: `available_until` já existe e a
-- situação do anúncio continua vindo só de `transition_listing` (ADR-20260909,
-- D2). Sair da lista no fim do prazo é filtro de leitura, feito na API.
--
-- Nenhuma linha existente é reescrita: `used` continua valendo e passa a ser a
-- faixa "Usado, bom estado"; pagamento sem escolha fica nulo ("A combinar").

-- ── 1. Condição: quatro faixas ───────────────────────────────────────────────
-- Os valores novos não são usados nesta migration (o Postgres não deixa usar na
-- mesma transação que os cria).

alter type public.listing_condition add value if not exists 'like_new' after 'new';
alter type public.listing_condition add value if not exists 'needs_repair' after 'used';

-- ── 2. Forma de pagamento ────────────────────────────────────────────────────
-- Lista fechada e só o meio aceito: chave Pix, banco ou qualquer dado de quem
-- anuncia não tem coluna. O Bivaque não recebe nem repassa dinheiro.

alter table public.listings
  add column payment_method text;

comment on column public.listings.payment_method is
  'Como quem anuncia aceita receber, de uma lista fechada. Só em desapego com preço; nulo é "A combinar". Nunca guarda chave Pix nem dado bancário.';

alter table public.listings
  add constraint listings_payment_method_value
  check (payment_method is null or payment_method in ('pix_or_cash', 'pix', 'pix_cash_or_card'));

-- `is true`: preço nulo não pode passar por resultado desconhecido.
alter table public.listings
  add constraint listings_payment_method_priced_item_only
  check (payment_method is null or (kind = 'item' and price_cents > 0) is true);

-- listings tem SELECT só por coluna desde 20261116143824: quem lê o anúncio lê
-- a forma de pagamento.
grant select (payment_method) on public.listings to authenticated;

-- ── 3. Descrição opcional no desapego ────────────────────────────────────────

alter table public.listings
  drop constraint listings_item_required_fields;

alter table public.listings
  add constraint listings_item_required_fields check (
    kind <> 'item'
    or (
      category is not null
      and price_cents is not null
      and condition is not null
    )
  );

-- ── 4. Até cinco fotos por desapego ──────────────────────────────────────────
-- O imóvel segue com doze. A guarda vale para toda escrita nova; fotos antigas
-- além da quinta, se houver, continuam guardadas e legíveis.

create function private.listing_item_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.position >= 5 and exists (
    select 1 from public.listings l where l.id = new.listing_id and l.kind = 'item'
  ) then
    raise exception 'an item listing takes at most 5 photos' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.listing_item_photo_limit() from public, anon, authenticated;

create trigger listing_item_photo_limit
before insert or update of position, listing_id on public.listing_photos
for each row execute function private.listing_item_photo_limit();

-- Grava o conjunto inteiro de fotos, na ordem recebida (a primeira é a capa), e
-- devolve os caminhos que saíram para o servidor apagar do bucket. SECURITY
-- INVOKER: RLS, veto de conta e nível 2 continuam valendo para quem chama.
--
-- `p_new_paths` são os objetos que o servidor acabou de enviar. Todo outro
-- caminho precisa ainda estar no anúncio: sem isso, duas edições ao mesmo tempo
-- trariam de volta a linha de uma foto cujo arquivo já foi apagado.
create function public.set_listing_photos(
  p_listing_id uuid,
  p_paths text[],
  p_new_paths text[] default '{}'::text[]
)
returns text[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_current text[];
  v_paths text[] := coalesce(p_paths, '{}'::text[]);
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  -- A linha do anúncio é o lock da troca, como em replace_listing_photo.
  perform 1
     from public.listings l
    where l.id = p_listing_id
      and l.owner_user_id = v_me
      and l.kind = 'item'
    for update;

  if not found then
    raise exception 'listing not found or not owned' using errcode = '42501';
  end if;

  if cardinality(v_paths) > 5 then
    raise exception 'an item listing takes at most 5 photos' using errcode = '22023';
  end if;

  select coalesce(array_agg(lp.path), '{}'::text[]) into v_current
    from public.listing_photos lp
   where lp.listing_id = p_listing_id;

  if exists (
       select 1 from unnest(v_paths) as p(path)
        where p.path is null
           or left(p.path, char_length(p_listing_id::text) + 1) <> p_listing_id::text || '/'
           or not (p.path = any(v_current) or p.path = any(coalesce(p_new_paths, '{}'::text[])))
     )
     or (select count(distinct p.path) from unnest(v_paths) as p(path)) <> cardinality(v_paths) then
    raise exception 'invalid photo set' using errcode = '22023';
  end if;

  delete from public.listing_photos where listing_id = p_listing_id;

  insert into public.listing_photos (listing_id, path, position)
  select p_listing_id, p.path, (p.ordem - 1)::integer
    from unnest(v_paths) with ordinality as p(path, ordem);

  return array(
    select c.path from unnest(v_current) as c(path) where not (c.path = any(v_paths))
  );
end;
$$;

revoke all on function public.set_listing_photos(uuid, text[], text[]) from public, anon;
grant execute on function public.set_listing_photos(uuid, text[], text[]) to authenticated;
