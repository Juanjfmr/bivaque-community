-- "O que você procura" (F09 R15). O valor novo do enum precisa estar confirmado
-- antes de qualquer função o usar: por isso a migration é só dele.
alter type public.notification_type add value if not exists 'wanted_item';
