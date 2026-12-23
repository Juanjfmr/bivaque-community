---
jornada: F06
titulo: Desapegos
status: rascunho
conferido_em: 2026-12-23
---

# F06 — Desapegos

## Objetivo

Membros anunciam, encontram, filtram e gerenciam desapegos (`item`) na cidade da sessão. Moradia (`property`) segue as mesmas rotas com regras próprias de filtro.

## Regras

- **R1.** O servidor resolve a sessão e a cidade atual; a lista de desapegos só mostra anúncios `active` da cidade, sob RLS. Falha de leitura responde 503, nunca lista vazia.
- **R2.** A listagem filtra no servidor por busca no título, bairro, categoria (`casa_moveis`, `eletronicos`, `esporte`, `infantil`, `veiculos`, `outros`), condição (`new`, `used`), somente doação (`price_cents = 0`), faixa de preço em centavos e ordem (`recent`, `price_asc`, `price_desc`). Categoria e condição repetidas somam com OU; os demais critérios se somam com E.
- **R3.** O cursor da listagem (`depois`) é opaco e continua valendo com qualquer combinação de filtros. A ordenação por preço exclui anúncios sem preço.
- **R4.** Valores inválidos na query (chave fechada fora da lista, `doacao` diferente de `1`, cursor malformado, filtro de desapego em `tipo=property` e vice-versa) são 400 sem consultar o banco. `preco_max=0` e `preco_min=0` são aceitos.
- **R5.** Criar desapego exige nível 2; o corpo traz a chave idempotente `chave`, os campos obrigatórios do anúncio e, opcionalmente, `retirada` (até 120 caracteres, guardada em `pickup_note`) e `disponivelAte` (`AAAA-MM-DD`, guardada em `available_until`). O anúncio nasce `draft` e é publicado na mesma chamada; repetir a chave com o anúncio já ativo devolve o mesmo id.
- **R6.** Editar o próprio desapego grava título, descrição, preço, categoria, condição, bairro, endereço/CEP e os mesmos `retirada` e `disponivelAte`. Campo ausente preserva o gravado; vazio ou nulo apaga. Retirada acima de 120 caracteres, tipo errado ou data inexistente é 400 com o campo. Anúncio de outra pessoa é 404 sem gravar.
- **R7.** Editar foto continua exigindo nível 2; editar só o texto não consulta nível. Cada anúncio tem uma foto (capa na posição 0).
- **R8.** O detalhe mostra `retirada` e `disponivelAte`; "meus anúncios" devolve os mesmos campos para o dono. Ambos saem nulos quando não informados.
- **R9.** O endereço segue a escolha do anunciante: o desapego só publica localização aproximada, e o endereço exato só sai para o dono e, na Mudança, para nível 2 autorizado. O CEP do anúncio só é devolvido ao dono.
- **R10.** Contato usa o fluxo de interesse: abre ou reaproveita a conversa com quem anunciou e devolve só o id da conversa. Nenhuma rota devolve telefone, e-mail, Força ou OM de membro.
- **R11.** Anúncio de valor zero encerrado com a ação `sell` fica `sold` no banco; o cliente o marca como `doado` na leitura. Não existe estado `doado` no banco.

## Telas e estados

O servidor, a leitura de dados e os filtros de URL já existem; as telas de Comunidade, publicar e gestão entram com os componentes de `apps/app/src/ds`.

- **Listagem:** mostra cidade, busca, filtros (categoria, condição, só doação, faixa de preço, bairro) e resultados paginados; estados de carregando, vazio com próximo passo, erro recuperável, sem conexão e sem permissão.
- **Publicar e editar:** mostra foto única, campos do anúncio, retirada (com "a combinar" quando vazia), prazo de disponibilidade e escolha de localização; valida no servidor e preserva o digitado no erro.
- **Detalhe e meus:** detalhe mostra condição, retirada, prazo, localização permitida e ação de interesse; "meus" lista os anúncios do dono, inclusive encerrados, com o marcador de doado derivado do preço zero.

## Critérios de aceite

- Conferir sessão, cidade, paginação por cursor e cada filtro sozinho e combinado, inclusive valor inválido (400) e preço máximo zero.
- Conferir criação e edição de retirada e prazo, com ausência, vazio, tamanho e data inválidos, outro dono e nível insuficiente com foto.
- Conferir que detalhe, "meus", lista e interesse não expõem telefone, e-mail nem Força/OM, e que o endereço respeita a escolha publicada.
- Conferir no cliente que vendido de valor zero aparece como doado sem mudar o estado no banco.

## Fora do escopo

- Várias fotos por anúncio, excluir desapego, pagamento e reserva.
- Estado `doado` no banco, renovação automática de prazo e "continua na lista".
- Filtro de bairro com contagem por bairro e total antes de filtrar; visitante sem conta.
- Aprovação de novo estado de transição para doação: usa-se `sell`.
