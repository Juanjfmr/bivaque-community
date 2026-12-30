-- Denúncia de "O que tem hoje": o valor novo do enum entra sozinho, porque `alter type
-- ... add value` não pode ser usado na transação que o cria. O resto está em
-- 20261226061000_provider_day_offers.sql.
alter type public.report_target_type add value if not exists 'provider_day_offer';
