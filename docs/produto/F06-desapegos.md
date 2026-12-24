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
- **R5.** Criar desapego exige nível 2; o corpo traz a chave idempotente `chave`, os campos obrigatórios do anúncio e, opcionalmente, `retirada` (até 120 caracteres, guardada em `pickup_note`) e `disponivelAte` (`AAAA-MM-DD`, guardada em `available_until`). O anúncio nasce `draft` e é publicado na mesma chamada; repetir a chave com o anúncio já ativo devolve o mesmo id marcado com `jaExistia: true`, sem regravar os dados novos. O cliente só trata a repetição como sucesso quando os campos são iguais aos do envio que se perdeu; se mudaram ou não dá para saber, mantém o texto, gera chave nova e avisa com caminho para o anúncio anterior.
- **R6.** Editar o próprio desapego grava título, descrição, preço, categoria, condição, bairro, endereço/CEP e os mesmos `retirada` e `disponivelAte`. Campo ausente preserva o gravado; vazio ou nulo apaga. Retirada acima de 120 caracteres, tipo errado ou data inexistente é 400 com o campo. Anúncio de outra pessoa é 404 sem gravar. Na edição, o rascunho só fica quando os campos diferem do anúncio (iguais, apaga); se o anúncio mudou no servidor desde o rascunho, os campos que a pessoa não mudou vêm do anúncio atual e só as mudanças dela são enviadas.
- **R7.** Editar foto continua exigindo nível 2; editar só o texto não consulta nível. Cada anúncio tem uma foto (capa na posição 0). Enquanto a foto é preparada, publicar e salvar ficam bloqueados com o rótulo claro.
- **R8.** O detalhe mostra `retirada` e `disponivelAte`; "meus anúncios" devolve os mesmos campos para o dono. Ambos saem nulos quando não informados.
- **R9.** O endereço segue a escolha do anunciante: o desapego só publica localização aproximada, e o endereço exato só sai para o dono e, na Mudança, para nível 2 autorizado. O CEP do anúncio só é devolvido ao dono. O detalhe mostra o endereço quando o servidor o devolve.
- **R10.** Contato usa o fluxo de interesse: abre ou reaproveita a conversa com quem anunciou e devolve só o id da conversa; a tela leva direto para a conversa aberta (`/conversa/$id`), onde a pessoa escreve a primeira mensagem — nada é enviado por ela. Nenhuma rota devolve telefone, e-mail, Força ou OM de membro. O detalhe mostra "Tenho interesse" para quem não é o dono (`conversasDisponiveis = true` em `src/desapegos`).
- **R11.** Anúncio de valor zero encerrado com a ação `sell` fica `sold` no banco; o cliente o marca como `doado` na leitura. Não existe estado `doado` no banco.
- **R12.** Quem não é o dono pode denunciar o anúncio ativo pelo motivo fechado da denúncia (Spam, Conteúdo inadequado, Informação enganosa, Outro) e explicação opcional de até 300 caracteres. A denúncia guarda o alvo `listing` sem expor quem denunciou; repetir no mesmo anúncio responde 409, o próprio anúncio não pode ser denunciado (403) e anúncio fora do ar ou ocultado responde 404. O envio confirma "Recebemos sua denúncia. Vamos analisar.", sem prometer prazo, e a falha mantém o texto digitado.
- **R13.** O anúncio ocultado pela moderação some para terceiros: detalhe e denúncia respondem 404, com saída para a lista. O dono continua vendo o próprio anúncio, mas não consegue reexibi-lo nem apagá-lo; pausar e reativar não tira a marca, que é separada do status do anunciante.

## Telas e estados

O servidor, a leitura de dados, os filtros de URL e as telas de Comunidade, publicar, editar e detalhe existem em `apps/app/src/desapegos` e `apps/app/src/telas/comunidade`, sobre os componentes de `apps/app/src/ds`. No computador (a partir de 62,5 rem, com a fonte raiz em conta) a aba Desapegos mostra uma grade de cartões e, ao abrir um anúncio, a lista fica ao lado do detalhe (22,5 rem; 25,75 rem de 75 rem em diante); abaixo de 62,5 rem é uma coluna com Voltar. Setas trocam o anúncio aberto com o foco no body ou na lista, deixando o foco na linha; com o foco no detalhe, rolam o detalhe, e clicar ou Enter leva ao detalhe. Esc fecha; Esc e setas não descartam formulário alterado no detalhe. Com a lista ao lado, Fechar e Esc voltam à lista da mesma seção; no celular o Voltar não muda. O item aberto fica com `aria-current` e cada coluna rola sozinha e guarda a própria rolagem, inclusive ao cruzar o corte; a folha de filtros aberta mantém o rascunho.

- **Listagem:** a aba Desapegos mora em `/comunidade?aba=desapegos`; mostra cidade, busca, barra com seletor de Categoria e de Ordem e o botão Filtrar, filtros (categoria, condição, só doação, bairro, faixa de preço e ordem) na URL, contagem de filtros ativos, limpar e carregar mais; no computador a lista vira grade de cinco colunas de cartões com foto, preço ou "Doação", título, bairro e condição, com o coração de salvar em cada cartão e, na lista inteira (sem busca, filtro nem ordem trocada), o primeiro anúncio do bairro da conta em destaque de duas colunas na primeira linha, com o rótulo "Perto de você, em <bairro>", o título e o preço visíveis sobre a foto; no celular continua em linhas. Estados de carregando, vazio com próximo passo, erro recuperável, sem conexão e sem permissão. Não há contagem por bairro nem total antes de filtrar.
- **Publicar e editar:** uma foto, título (3 a 120), categoria, condição, preço ou doação, descrição (até 2000), bairro opcional, retirada (até 120) e disponível até. A tela recusa data passada só no anúncio novo; na edição a data passada continua gravada. O rascunho fica neste aparelho por conta, some ao sair da conta (neste aparelho e no aviso remoto de saída) e não se perde na falha; apagar todos os campos apaga o rascunho. Na edição ele só existe enquanto os campos diferem do anúncio, e a tela não sobrescreve calado o que mudou no servidor desde o rascunho. O envio repetido não duplica (a chave é reaproveitada); se a chave já estava publicada com outros dados, o texto fica, a chave é trocada e a tela avisa com caminho para o anúncio anterior. Publicar e salvar ficam bloqueados enquanto a foto é preparada, com rótulo claro. O 403 `nivel-dois-necessario` explica a verificação de documento e mantém o rascunho.
- **Detalhe e dono:** `/anuncio/$id` mostra foto, preço ou "Doação", condição, retirada, disponível até ("Prazo encerrado" quando a data passou, sem mudar o estado), localização pública permitida, endereço quando o servidor o devolve, salvar e, quando não é o dono, o interesse pelo fluxo de conversa existente, que abre ou reaproveita a conversa e leva direto a ela (`/conversa/$id`), sem telefone nem e-mail e sem mandar mensagem pela pessoa. Vendido de valor zero aparece como "Doado"; vendido, doado, pausado, inexistente e imóvel têm estado próprio com saída para a lista. O dono edita, pausa, reativa e marca "Já vendi" ou "Já doei" (ação `sell`, preço zero), no detalhe. No computador (62,5 rem ou mais) a lista de desapegos fica ao lado do detalhe, com o anúncio aberto marcado por `aria-current`, setas para trocar e Esc para fechar; abaixo disso o detalhe toma a tela com Voltar. Quem não é o dono vê "Denunciar anúncio" como ação discreta no fim do detalhe, que abre a mesma folha de denúncia usada em pergunta e resposta, com os estados de enviando, enviado, já denunciado, anúncio fora do ar (404 com saída para a lista), sem conexão, sessão vencida e conta sem permissão; o dono não vê a ação e anúncio ocultado não abre para terceiros.

## Critérios de aceite

- Conferir sessão, cidade, paginação por cursor e cada filtro sozinho e combinado, inclusive valor inválido (400) e preço máximo zero; na tela, filtros e busca sobrevivem à recarga e à volta do detalhe.
- Conferir criação e edição de retirada e prazo, com ausência, vazio, tamanho e data inválidos, outro dono e nível insuficiente com foto; falha mantém o rascunho e o toque duplo não duplica.
- Conferir que detalhe, "meus", lista e interesse não expõem telefone, e-mail nem Força/OM, e que o endereço respeita a escolha publicada.
- Conferir que "Tenho interesse" abre ou reaproveita a conversa e leva direto a ela, sem enviar mensagem pela pessoa; a conversa e a caixa seguem [F09 — Conversas e avisos](F09-conversas-e-avisos.md).
- Conferir no cliente que vendido de valor zero aparece como doado sem mudar o estado no banco, e que 401, 403 e 404 têm saída própria.
- Conferir a denúncia de anúncio: motivo e explicação, enviado, já denunciado, 404 de anúncio ocultado com saída para a lista, falha mantendo o texto, dono sem a ação e aviso de denúncia resolvida só abrindo o anúncio quando ele ainda é legível.
- Conferir no navegador, em 375, 768, 1366 e 1920 px, com texto a 200%: alvo de 44 px, sem corte nem rolagem lateral, a grade de desapegos e a lista ao lado do detalhe a partir de 62,5 rem, e uma coluna com a letra a 200%.

## Fora do escopo

- Várias fotos por anúncio, excluir desapego, remover a foto atual na edição (só trocar), pagamento e reserva.
- Estado `doado` no banco, renovação automática de prazo e "continua na lista".
- Tela própria de "meus anúncios": o dono gerencia o anúncio pelo detalhe; anúncio pausado ou encerrado não volta pela lista pública.
- Filtro de bairro com contagem por bairro e total antes de filtrar; visitante sem conta.
- Aprovação de novo estado de transição para doação: usa-se `sell`.
