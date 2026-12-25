-- O "Resumo do Bivaque" ganha saída: a fonte oficial citada e o recorte de
-- Negócios que ele aponta. A contagem é feita na leitura, nunca escrita no texto.

alter table public.question_summaries
  add column source_name text check (char_length(source_name) between 2 and 80),
  add column source_url text
    check (source_url ~ '^https://' and char_length(source_url) <= 300),
  add column business_category public.provider_category,
  add column business_term text check (char_length(business_term) between 3 and 40),
  add constraint question_summaries_source_pair
    check ((source_name is null) = (source_url is null)),
  add constraint question_summaries_term_needs_category
    check (business_term is null or business_category is not null);
