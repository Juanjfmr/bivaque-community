-- Assuntos novos do chamado de ajuda (decisão do dono, 23/12/2026).
--
-- `alter type ... add value` não pode ser usado na mesma transação em que o
-- valor nasce (o CLI roda um arquivo por transação). As funções e a tabela que
-- usam o tipo entram em 20261223130100_support_tickets_guest.sql.
--
-- Os valores antigos (conta, comunidade, anuncios, seguranca, outro) seguem
-- válidos para as linhas já gravadas.

alter type public.support_ticket_topic add value if not exists 'entrar';
alter type public.support_ticket_topic add value if not exists 'defeito';
