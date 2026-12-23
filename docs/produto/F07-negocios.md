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
- **R6.** Enquanto não houver leitura pública de Negócios, a guarda do app manda o visitante para o convite em `/negocios` e `/negocio/$id`, como nas demais abas; a API responde 401 a quem não tem sessão.

## Telas e estados

O servidor, a leitura de dados e a busca já existem. As telas entram com os componentes de
`apps/app/src/ds`, conforme o desenho de Negócios em andamento.

### Diretório

- **Mostra:** cidade, busca, segmentos disponíveis e resultados. A partir de 62,5 rem (com a fonte raiz em conta), a lista fica numa coluna à esquerda (22,5 rem; de 75 rem, 25,75 rem) e a ficha abre ao lado em `/negocio/$id`, cada coluna com a própria rolagem; sem ficha aberta, o painel ao lado pede para escolher um negócio. O item aberto fica marcado com `aria-current`; setas trocam de negócio com o foco na lista (ou logo após abrir pela lista, usando `replace` ao lado da ficha) e mantêm o foco na linha; no detalhe, as teclas de rolagem rolam o detalhe e não trocam de negócio. Esc fecha, trocar filtro na lista lateral mantém a ficha e a URL, e Fechar/Esc voltam a `/negocios` com os filtros pelo histórico quando a ficha veio da lista (sem repetir a entrada), ou direto com `replace` em link direto; link direto abre com a lista padrão. No celular é uma coluna e a rolagem da lista na origem é a da página.
- **Ações:** filtrar por segmento ou salvos, limpar e abrir ficha.
- **Estados:** carregando, vazio, erro recuperável e sem permissão.

### Ficha

- **Mostra:** dados disponíveis, serviços, horários, contatos permitidos e total de famílias que indicaram. A lista paginada de indicações mostra o dia, a nota opcional e, se autorizado, `Família de <bairro>` para bairro civil identificado no catálogo. Sem nota e com bairro autorizado, a indicação aparece como “Uma família de `<bairro>` indica”, com o dia; sem nota e sem bairro, ela só entra no total. “Ver mais” aparece apenas junto do título da lista de indicações. A ficha informa se a indicação é sua ou se outra pessoa da família já indicou.
- **Ações:** salvar, remover dos salvos, contatar, enviar solicitação, indicar, editar ou retirar a própria indicação e denunciar uma nota. A nota tem até 280 caracteres. Exibir o bairro começa desligado.
- **Permissões:** membros da cidade que enxergam a ficha podem ler as indicações. Para escrever, a associação à cidade deve estar ativa e a conta precisa poder publicar conteúdo. O responsável e a família dele não indicam a própria ficha. A lista não identifica autores e permanece igual entre contas com bloqueio. O operador pode ocultar a nota mantendo a indicação ou retirar a indicação inteira. As notas de vizinhança existentes permanecem separadas.
- **Moderação:** ocultar a nota bloqueia novas notas da família nessa ficha, mesmo após a retirada, e permite indicar sem texto. Remover a indicação bloqueia novas indicações da família nessa ficha. A ficha informa quais ações estão disponíveis sem identificar quem escreveu.
- **Limites aceitos:** se duas pessoas se vincularem como família depois de indicar a mesma ficha, aparece uma indicação só. Se quem aparece retirar a sua, a outra nota pode aparecer. A denúncia guarda a referência à nota. O operador vê a versão atual do texto, que pode ter sido editado depois da denúncia.
- **Estados:** carregando, indisponível, sem permissão, erro com nova tentativa e confirmação.

### Sugerir um negócio

- **Envio:** membro com associação ativa pode sugerir um negócio da própria cidade, com nome, categoria, bairro de 2 a 60 caracteres e telefone. Cada família pode enviar até cinco sugestões por dia; o limite é conferido antes de guardar a foto. A foto é opcional e exige nível 2. Quando o envio é recusado por limite, permissão ou dado inválido, a foto recém-guardada é descartada; em falha ambígua ela fica para a limpeza.
- **Tela:** aberta por “Sugerir um negócio” na lista de Negócios, inclusive no vazio. Mostra a cidade atual da pessoa, sem campo de troca; pede nome (2 a 80 caracteres), categoria da lista fechada, bairro (2 a 60 caracteres) e telefone do negócio. A foto opcional só aparece para conta de nível 2. Antes do envio, avisa que a equipe revisa antes de publicar e que o telefone deve ser o contato do negócio, não o pessoal de alguém sem autorização. Depois do envio, “Recebemos sua sugestão”, sem prometer publicação, prazo ou dizer se o negócio já existia.
- **Acompanhamento:** o autor vê as próprias sugestões como recebidas ou analisadas. O andamento e o aviso de análise têm a mesma apresentação em todos os desfechos. Telefone, foto, identificação do operador e motivo da decisão ficam fora do acompanhamento.
- **Tela de acompanhamento:** na própria tela de sugerir, as sugestões aparecem com nome, categoria e o rótulo “Recebida” ou “Analisada”. Dado inválido, permissão, nível, limite, indisponibilidade ou falta de conexão mantêm o que foi digitado; o toque repetido não envia duas vezes. O rascunho fica só em memória, por conta, sem o telefone. A confirmação limpa só o que ainda é o enviado, inclusive na instância remontada, sem apagar texto novo digitado durante o envio.
- **Operação:** o operador confere a fila e recebe um alerta de nome parecido no mesmo bairro. Pode corrigir os campos, publicar ou recusar. A publicação cria uma ficha comunitária sem dono, com alcance gratuito na cidade, telefone público e as ações de assumir ou remover. A ficha pública não identifica quem sugeriu. Com pedido de exclusão de conta do autor, a publicação é recusada e não gera aviso.
- **Oposição e duplicatas:** o envio descarta o contato e a foto quando o telefone está na lista de oposição ou em uma ficha ativa ou sugestão pendente. A publicação confere novamente a oposição e as duplicatas. O recibo e a fila seguem o mesmo fluxo de análise. Quando a oposição é registrada depois de uma sugestão pendente, os contatos e a foto das pendentes com o mesmo telefone são anulados sem mudar o que o autor vê.
- **Retenção:** a decisão descarta o telefone e a foto da fila. Sugestões ainda pendentes ao completar 90 dias expiram. A operação descarta as fotos privadas pelo job de limpeza. A exclusão de conta apaga as sugestões do autor antes dos avisos.

## Critérios de aceite

- Conferir sessão, paginação, filtros, ausência de contatos na lista, retorno da ficha e erros de acesso.
- Conferir a persistência de favoritos e solicitações em ambiente isolado antes da publicação.
- Conferir a cota por família, a oposição durante a análise, a remoção da ficha publicada e a privacidade do acompanhamento.

## Fora do escopo

- A carga real aguarda oposição e autorização. Pedidos de serviço, edição da vitrine e cadastro inicial de membros permanecem em suas jornadas.
