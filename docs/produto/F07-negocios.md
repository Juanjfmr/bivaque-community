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
- **R2.** O histórico de menções não gera reputação nem ordenação. A API pagina por ID e o app ordena os resumos por nome.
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

- **Mostra:** dados disponíveis, serviços, horários e contatos permitidos.
- **Ações:** salvar, remover dos salvos, contatar e enviar solicitação.
- **Estados:** carregando, indisponível, sem permissão, erro com nova tentativa e confirmação.

## Critérios de aceite

- Conferir sessão, paginação, filtros, ausência de contatos na lista, retorno da ficha e erros de acesso.
- Conferir a persistência de favoritos e solicitações em ambiente isolado antes da publicação.

## Fora do escopo

- A carga real aguarda oposição e autorização. Pedidos de serviço, edição da vitrine e cadastro inicial de membros permanecem em suas jornadas.
