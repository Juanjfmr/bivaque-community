## O que muda
<!-- Uma frase. -->

## Por quê
<!-- A issue ou o item do docs/LANCAMENTO.md que isto resolve. -->

## Documentação
<!-- Qual especificação (docs/produto) ou ADR (docs/decisoes) mudou junto.
     Se nenhuma, diga o motivo: "não muda comportamento" é motivo; "atualizo depois" não é. -->

## Evidência do gate
<!-- Saída verde do `npx pnpm@11.18.0 gate` na última revisão. Se rodou só `--fast`, diga por que basta. -->

## Testes
<!-- O que entrou ou mudou, e onde. Mudança de comportamento: prova de vermelho para verde.
     Banco: trecho do `npx pnpm@11.18.0 test:db`. E2E: as specs. -->

## Privacidade e fronteira de confiança
<!-- Obrigatório ao tocar autenticação, RLS, a schema `private`, verificação, família ou qualquer
     dado de CPF, Portal, Força, OM, posto, endereço ou documento. Coluna de escopo e políticas na
     mesma migration, com testes positivos e negativos. Decisão R3: ADR aceita pelo dono em docs/decisoes. -->

## Riscos
<!-- O que o revisor deve olhar com cuidado: migration, ordem, backfill, bloqueio. -->

## Fora do escopo
<!-- O que ficou para depois, com a issue. -->
