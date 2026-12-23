---
jornada: F07
titulo: Negócios e serviços
status: rascunho
conferido_em: 2026-12-14
---

# F07 — Negócios e serviços

## Objetivo

Membros encontram uma ficha no diretório da cidade e podem salvar ou consultar os contatos liberados.

## Regras

- **R1.** O servidor resolve a sessão e a cidade. A lista não inclui telefones. O detalhe respeita a autorização do servidor.
- **R2.** A ficha conta famílias distintas com indicação direta ativa, conforme o ADR 0001. A contagem exclui a carga inicial e as contas apagadas ou com exclusão pedida. Quando houver marcação de negócio em resposta, a união por família contará cada família uma vez. Pagamento e indicações não alteram a ordem. A API pagina por ID e o app ordena os resumos por nome.
- **R3.** O segmento da ficha comunitária é um filtro de descoberta. Só descrições com fato validado complementam o segmento na prévia. Não comprova serviço específico, entrega ou sede.
- **R4.** Assumir ou remover gera solicitação para análise, conforme ADR-20261130. A interface não muda o proprietário.

- **R5.** O diretório solicita até 100 resumos por página com favoritos do próprio usuário. Os clientes sem lote continuam recebendo até 20.

## Telas e estados

O servidor, a leitura de dados e a busca já existem. As telas entram com os componentes de
`apps/app/src/ds`, conforme o desenho de Negócios em andamento.

### Diretório

- **Mostra:** cidade, busca, segmentos disponíveis e resultados.
- **Ações:** filtrar por segmento ou salvos, limpar e abrir ficha.
- **Estados:** carregando, vazio, erro recuperável e sem permissão.

### Ficha

- **Mostra:** dados disponíveis, serviços, horários, contatos permitidos e total de famílias que indicaram. A lista paginada de indicações mostra o dia, a nota opcional e, se autorizado, `Família de <bairro>` para bairro civil identificado no catálogo. A ficha informa se a indicação é sua ou se outra pessoa da família já indicou.
- **Ações:** salvar, remover dos salvos, contatar, enviar solicitação, indicar, editar ou retirar a própria indicação e denunciar uma nota. A nota tem até 280 caracteres. Exibir o bairro começa desligado.
- **Permissões:** membros da cidade que enxergam a ficha podem ler as indicações. Para escrever, a associação à cidade deve estar ativa e a conta precisa poder publicar conteúdo. O responsável e a família dele não indicam a própria ficha. A lista não identifica autores e permanece igual entre contas com bloqueio. O operador pode ocultar a nota mantendo a indicação ou retirar a indicação inteira. As notas de vizinhança existentes permanecem separadas.
- **Moderação:** ocultar a nota bloqueia novas notas da família nessa ficha, mesmo após a retirada, e permite indicar sem texto. Remover a indicação bloqueia novas indicações da família nessa ficha. A ficha informa quais ações estão disponíveis sem identificar quem escreveu.
- **Limites aceitos:** se duas pessoas se vincularem como família depois de indicar a mesma ficha, aparece uma indicação só. Se quem aparece retirar a sua, a outra nota pode aparecer. A denúncia guarda a referência à nota. O operador vê a versão atual do texto, que pode ter sido editado depois da denúncia.
- **Estados:** carregando, indisponível, sem permissão, erro com nova tentativa e confirmação.

## Critérios de aceite

- Conferir sessão, paginação, filtros, ausência de contatos na lista, retorno da ficha e erros de acesso.
- Conferir a persistência de favoritos e solicitações em ambiente isolado antes da publicação.

## Fora do escopo

- A carga real aguarda oposição e autorização. Pedidos de serviço, edição da vitrine e cadastro inicial de membros permanecem em suas jornadas.
