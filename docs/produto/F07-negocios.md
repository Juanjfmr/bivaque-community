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

- **R7.** `Meu negócio` (`/meu-negocio`) é tela de membro, aberta pela opção do Você e por `Criar → Cuidar do meu negócio`, sem aba nova. Quem ainda não tem ficha vê o começo do cadastro com nome (2 a 80 caracteres), categoria da lista do servidor e descrição opcional (até 800 caracteres); a criação usa a rota de negócio para conta de membro e a de ficha do prestador para conta de prestador. O estado exibido é o que a API devolve: sem ficha, ou página criada; não há estado de análise, publicação ou recusa no contrato, e a tela não inventa um.
- **R8.** A lista de partes mostra progresso sobre as cinco partes do conteúdo (nome, categoria e descrição; serviços e preços; fotos; horário; bairros atendidos), uma parte aberta por vez com o seu editor. Telefone e se ele é público, e alcance de atendimento para conta de prestador, aparecem como ajustes fora da conta do progresso. O que o servidor não atende não vira controle nem promessa: férias, “Hoje não atendo”, formas de pagamento, modos de atendimento, turnos estruturados, mostrar endereço e “Quem chegou” ficam de fora. Abrir uma parte foca o título do editor; fechar devolve o foco à linha; com o editor aberto no lugar da lista, as setas não trocam de parte nem roubam a rolagem.
- **R9.** Serviços seguem o catálogo do próprio negócio: adicionar título (2 a 120), descrição opcional (até 600) e preço de referência opcional (em reais, até R$ 1.000.000,00; vazio é “Sob consulta”); mudar preço, subir, descer e remover com confirmação. Fotos usam a mesma escolha e o mesmo preparo de imagem do desapego (`CampoFoto`/`reduzirFoto`) e vão ao servidor, que continua limpando a imagem; legenda (até 120 caracteres), ordem e remoção com confirmação seguem as rotas de foto. Horário é texto livre como o servidor guarda (até 240 caracteres) e bairros são até 20 nomes de 2 a 60 caracteres. Horário e bairros viajam no mesmo PATCH (`set_business_page_details`): uma trava só, cada envio usa o valor atual do outro campo e o cache da ficha mescla só o campo mudado sobre o valor atual.
- **R10.** Telefone segue exatamente a rota de conta (`PATCH /api/app/prestador/conta`), para membro e para prestador: número com DDD ou 0800 e o interruptor “Mostrar o telefone na página”, sem código simulado. A conta de membro grava pela RPC `set_member_business_contact` (só o dono ativo, sem `provider_accounts`); a de prestador segue pela policy de dono. Público só com número; vazio apaga; o número privado só o dono lê, e o público é lido por outro membro da cidade, não por outra cidade. O texto diz a quem ele aparece: público aparece para quem tem conta no Bivaque e mora na mesma cidade ou participa da comunidade do negócio, conforme o alcance real da página (`can_see_provider`); visitante sem conta não vê. O número privado não bloqueia nem revela outra ficha; a troca de telefone tem cota por conta em 24 h, e ocultar ou apagar nunca é barrado pela cota. A recusa do servidor (inclusive número público já usado em outra ficha, sem revelar outra ficha) mantém o que foi digitado e mostra a frase dele. Alcance de atendimento só aparece para conta de prestador e liga ou desliga a presença na busca pela rota própria; com o alcance desligado, a lista e a prévia avisam que a página ainda não aparece na busca, com atalho para o Alcance, sem afirmar que as famílias encontram.
- **R11.** Rascunho por parte e por conta fica só em memória, cobre texto e foto escolhida, nunca guarda telefone, é apagado ao salvar a parte e ao sair da tela. Esc, setas e cruzar a medida de coluna não perdem o que foi digitado nem a foto escolhida. Envio repetido não duplica serviço nem foto; falha do servidor mantém o que foi escrito. Fechar o Telefone descarta também o rascunho de “público”; só abrir “Mudar preço” ou “Mudar legenda” não marca “não salvou”. Resposta de envio antigo só limpa ou fecha se o rascunho ainda for o enviado e a mesma parte estiver aberta; instância remontada vê o “enviando” e a limpeza por chave, e o que for digitado durante o envio fica. Erro aparece no item que falhou (serviço ou foto), não no formulário de adicionar. Gravação de conta e alcance só entra no cache com o mesmo escopo.
- **R12.** No computador as partes ficam à esquerda e “Como as famílias veem” à direita, reutilizando a página do negócio em modo de prévia: sem ação, sem leitura e sem contagem de visita, só com o objeto montado a partir da própria ficha. O que está digitado e ainda não salvo aparece na prévia com o aviso “Ainda não salvo”. No celular a prévia abre por botão próprio. Leitura da conta falha ou pendente não vira “não informou telefone” na prévia; sem rede e sem cache, a tela mostra “sem conexão” com tentar de novo, nunca esqueleto eterno. Foto com URL vencida relê a ficha uma vez no erro da imagem; falha de rede ao criar serviço ou foto relê a ficha antes de oferecer nova tentativa, para não duplicar.
- **R14.** A parte aberta e a prévia do celular moram na URL (`?parte=`, `?previa=1`): abrir empilha, trocar substitui e fechar usa o histórico quando aberta de dentro. O Voltar do sistema fecha a parte ou a prévia sem sair nem apagar rascunho; a seta da tela volta à origem pelo histórico, ou substitui por `/voce` em link direto, sem ciclo.
- **R13.** Block-affiliation: nada de Força, OM ou vila militar da pessoa nesta tela nem na prévia. A rota entra sob demanda, fora do JS inicial, dentro do teto. A opção do Você aponta para `/meu-negocio`, sem criar aba nova.
- **R15.** Quem não tem conta pede a remoção em `/remover-negocio`, informando nome e telefone. O envio não consulta o cadastro nem remove nada, e a resposta é a mesma exista ou não a ficha. O pedido entra na fila do operador, que confirma pelo telefone e então remove ou encerra. Confirmada a remoção, o telefone fica barrado na carga e nas sugestões; ficha com conta não sai por esse caminho.
- **R16.** A lista da API traz em cada negócio `foto` (a primeira da ficha, por URL assinada curta, ou null) e `comFotos`, quantas fichas do recorte têm foto. Falha na foto não derruba a lista.

## Telas e estados

O servidor, a leitura de dados e a busca já existem. As telas entram com os componentes de
`apps/app/src/ds`, conforme o desenho de Negócios em andamento.

### Meu negócio (`/meu-negocio`)

- **Mostra:** o cadastro inicial quando não há ficha; a lista de partes com progresso e o estado real que a API devolve; o editor de uma parte aberta por vez; e a prévia da página como as famílias veem.
- **Ações:** criar a página; abrir e salvar nome, categoria e descrição; adicionar, precificar, reordenar e remover serviços; escolher, legendar, reordenar e remover fotos; salvar horário em texto e bairros atendidos; salvar telefone e se é público; ligar ou desligar alcance de atendimento; ver a prévia no celular.
- **Estados:** carregando com esqueleto; sem ficha; dados; erro de leitura com tentar de novo; sem conexão; sem permissão com saída real (Entrar no 401; Início no 403); envio em curso; falha que mantém o texto e a foto; sucesso; confirmação de remoção.

### Diretório

- **Mostra:** cidade, busca, segmentos disponíveis e resultados. A partir de 62,5 rem (com a fonte raiz em conta), a lista fica numa coluna à esquerda (22,5 rem; de 75 rem, 25,75 rem) e a ficha abre ao lado em `/negocio/$id`, cada coluna com a própria rolagem; sem ficha aberta, o painel ao lado pede para escolher um negócio. O item aberto fica marcado com `aria-current`; setas trocam de negócio com o foco na lista (ou logo após abrir pela lista, usando `replace` ao lado da ficha) e mantêm o foco na linha; no detalhe, as teclas de rolagem rolam o detalhe e não trocam de negócio. Esc fecha, trocar filtro na lista lateral mantém a ficha e a URL, e Fechar/Esc voltam a `/negocios` com os filtros pelo histórico quando a ficha veio da lista (sem repetir a entrada), ou direto com `replace` em link direto; link direto abre com a lista padrão. No celular é uma coluna e a rolagem da lista na origem é a da página.
- **Celular:** busca no topo e barra fixa com Categoria (menu) e Salvos. Com 4 negócios ou mais e sem filtro, "Veja o trabalho antes de chamar" abre um mural de até 6, em alturas alternadas, com as iniciais sobre a cor e a forma da categoria (a lista não traz foto); depois vêm "Todos em <cidade>" e a lista. A contagem só diz o total quando a lista veio inteira. Com conteúdo há o botão flutuante "Criar". Sem nenhum negócio, ficam só o título, a cidade e o convite para indicar.
- **Ações:** filtrar por segmento ou salvos, limpar e abrir ficha.
- **Estados:** carregando, vazio, erro recuperável e sem permissão.

### Ficha

- **Mostra:** dados disponíveis (descrição), "O que faz" (serviços), "Onde e quando" (bairros atendidos e horário em texto livre), total de famílias que indicaram e contatos permitidos, nessa ordem. A lista paginada de indicações mostra o dia, a nota opcional e, se autorizado, `Família de <bairro>` para bairro civil identificado no catálogo. Sem nota e com bairro autorizado, a indicação aparece como “Uma família de `<bairro>` indica”, com o dia; sem nota e sem bairro, ela só entra no total. “Ver mais” aparece apenas junto do título da lista de indicações. A ficha informa se a indicação é sua ou se outra pessoa da família já indicou.
- **Ações:** salvar, remover dos salvos, contatar, enviar solicitação, indicar, editar ou retirar a própria indicação e denunciar uma nota. A nota tem até 280 caracteres. Exibir o bairro começa desligado.
- **Permissões:** membros da cidade que enxergam a ficha podem ler as indicações. Para escrever, a associação à cidade deve estar ativa e a conta precisa poder publicar conteúdo. O responsável e a família dele não indicam a própria ficha. A lista não identifica autores e permanece igual entre contas com bloqueio. O operador pode ocultar a nota mantendo a indicação ou retirar a indicação inteira. As notas de vizinhança existentes permanecem separadas.
- **Moderação:** ocultar a nota bloqueia novas notas da família nessa ficha, mesmo após a retirada, e permite indicar sem texto. Remover a indicação bloqueia novas indicações da família nessa ficha. A ficha informa quais ações estão disponíveis sem identificar quem escreveu.
- **Limites aceitos:** se duas pessoas se vincularem como família depois de indicar a mesma ficha, aparece uma indicação só. Se quem aparece retirar a sua, a outra nota pode aparecer. A denúncia guarda a referência à nota. O operador vê a versão atual do texto, que pode ter sido editado depois da denúncia.
- **Estados:** carregando, indisponível, sem permissão, erro com nova tentativa e confirmação.

### Sugerir um negócio

- **Envio:** membro com associação ativa pode sugerir um negócio da própria cidade, com nome, categoria, bairro de 2 a 60 caracteres e telefone. Cada família pode enviar até cinco sugestões por dia; o limite é conferido antes de guardar a foto. A foto é opcional e exige nível 2. Quando o envio é recusado por limite, permissão ou dado inválido, a foto recém-guardada é descartada; em falha ambígua ela fica para a limpeza.
- **Tela:** aberta por “Sugerir um negócio” no fim da lista de Negócios, por “Indicar um negócio” no vazio da cidade (que esconde busca e filtros) e pelo Explorar e pelo Você. Sem busca nem filtro e com quatro negócios ou mais, o celular abre com um mural de até seis, com iniciais, acima da lista. Mostra a cidade atual da pessoa, sem campo de troca; pede nome (2 a 80 caracteres), categoria da lista fechada, bairro (2 a 60 caracteres) e telefone do negócio. A foto opcional só aparece para conta de nível 2. Antes do envio, avisa que a equipe revisa antes de publicar e que o telefone deve ser o contato do negócio, não o pessoal de alguém sem autorização. Depois do envio, “Recebemos sua sugestão”, sem prometer publicação, prazo ou dizer se o negócio já existia.
- **Acompanhamento:** o autor vê as próprias sugestões como recebidas ou analisadas. O andamento e o aviso de análise têm a mesma apresentação em todos os desfechos. Telefone, foto, identificação do operador e motivo da decisão ficam fora do acompanhamento.
- **Tela de acompanhamento:** na própria tela de sugerir, as sugestões aparecem com nome, categoria e o rótulo “Recebida” ou “Analisada”. Dado inválido, permissão, nível, limite, indisponibilidade ou falta de conexão mantêm o que foi digitado; o toque repetido não envia duas vezes. O rascunho fica só em memória, por conta, sem o telefone. A confirmação limpa só o que ainda é o enviado, inclusive na instância remontada, sem apagar texto novo digitado durante o envio.
- **Operação:** o operador confere a fila e recebe um alerta de nome parecido no mesmo bairro. Pode corrigir os campos, publicar ou recusar. A publicação cria uma ficha comunitária sem dono, com alcance gratuito na cidade, telefone público e as ações de assumir ou remover. A ficha pública não identifica quem sugeriu. Com pedido de exclusão de conta do autor, a publicação é recusada e não gera aviso.
- **Oposição e duplicatas:** o envio descarta o contato e a foto quando o telefone está na lista de oposição ou em uma ficha ativa ou sugestão pendente. A publicação confere novamente a oposição e as duplicatas. O recibo e a fila seguem o mesmo fluxo de análise. Quando a oposição é registrada depois de uma sugestão pendente, os contatos e a foto das pendentes com o mesmo telefone são anulados sem mudar o que o autor vê.
- **Retenção:** a decisão descarta o telefone e a foto da fila. Sugestões ainda pendentes ao completar 90 dias expiram. A operação descarta as fotos privadas pelo job de limpeza. A exclusão de conta apaga as sugestões do autor antes dos avisos.

## Critérios de aceite

- Conferir a sessão, paginação, filtros, ausência de contatos na lista, retorno da ficha e erros de acesso.
- Meu negócio: quem não tem ficha vê o cadastro com nome, categoria e descrição; quem tem vê a lista de partes, o progresso e o estado devolvido pela API; cada parte abre o seu editor e salva pela rota certa; falha mantém o que foi escrito; toque repetido não duplica serviço nem foto; foto recusada mostra o erro sem perder a escolhida; rascunho sobrevive a Esc, setas e mudança de coluna e é apagado ao salvar e ao sair, sem guardar telefone; a prévia mostra o texto não salvo com “Ainda não salvo”, sem ação nem leitura; nada de Força, OM ou vila militar aparece.
- Conferir a persistência de favoritos e solicitações em ambiente isolado antes da publicação.
- Conferir a cota por família, a oposição durante a análise, a remoção da ficha publicada e a privacidade do acompanhamento.

## Fora do escopo

- A carga real aguarda oposição e autorização. Pedidos de serviço, edição da vitrine e cadastro inicial de membros permanecem em suas jornadas.
