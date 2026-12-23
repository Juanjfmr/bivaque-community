-- Denúncia de anúncio: o valor novo do enum entra sozinho neste arquivo.
--
-- `alter type ... add value` não pode ser usado na mesma transação em que o
-- valor nasce (CLI roda um arquivo por transação). Toda a integração — marca
-- de moderação, leitura, autorrelato, fila e resolução — entra no arquivo
-- seguinte, 20261223111000_report_listing.sql.

alter type public.report_target_type add value if not exists 'listing';
