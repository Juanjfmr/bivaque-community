---
jornada: F09
titulo: Conversas e avisos
status: rascunho
conferido_em: 2026-12-23
---

# F09 — Conversas e avisos

## Objetivo

Quem participa da cidade acompanha numa caixa própria as conversas abertas a partir de anúncios
e assuntos da Comunidade, troca mensagens com a outra pessoa e recebe os avisos do que
aconteceu pelo app. Ao final, a pessoa retoma uma conversa, sabe o que ainda não leu e chega à
tela certa de cada aviso sem caçar link morto.

## Regras

- **R1.** Visitante sem conta não abre a caixa, nem uma conversa, nem os avisos: a tela mostra
  o convite para entrar com a mesma saída da entrada. Toda leitura e escrita passa pela sessão
  da pessoa sob RLS; a conta é a do vínculo da sessão.
- **R2.** A caixa (`/conversas`) mostra as conversas da pessoa com o nome público do outro
  participante, a prévia da última mensagem, a hora relativa (`horaDaCaixa`) e o marcador de
  não lida. A caixa e a conversa não acendem aba na barra nem no menu lateral; no celular a
  caixa tem Voltar no cabeçalho (pelo histórico; sem histórico vai à Comunidade). A lista é paginada pelo cursor opaco do servidor (`Ver mais conversas`), sem
  repetir conversa entre páginas. Sem conversas, o vazio leva aos Desapegos
  (`/comunidade?aba=desapegos`). O atalho Conversas fica na Comunidade, no Você e nos Avisos,
  no celular e no computador, sem contagem inventada: sem número na casca, não há contador.
- **R3.** A conversa (`/conversa/$id`) carrega a última janela de mensagens (50) e acumula as
  janelas recebidas do servidor, sem repetir id e em ordem: quando a janela desliza, nenhuma
  mensagem já carregada some. Marca como lida só com a tela visível (`useTelaVisivel`): ao abrir,
  quando chega mensagem nova numa releitura visível e ao voltar a ficar visível; falha na
  marcação não tira a conversa da tela. Mensagens anteriores carregam por `antes` com o cursor
  opaco do servidor, sem repetir id; `anterior` nulo esconde o botão. O assunto (`listing`, `provider`,
  `recommendation_thread`, `shared_group`, `event_question`) vem na própria resposta do detalhe da
  conversa, lido pela sessão sob RLS: anúncio, negócio e pergunta viram link para `/anuncio/$id`,
  `/negocio/$id` e `/pergunta/$id`; grupo e encontro ainda não têm tela e ficam só no texto; sem o
  assunto (item apagado, oculto, sem permissão, fora do alcance ou falha de leitura) fica o rótulo
  do tipo, sem link.
- **R4.** Envio de mensagem usa o teto do servidor (1 a 2000 caracteres depois de aparado; a
  tela recusa vazio e acima do teto antes de chamar a API). A chave de idempotência nasce por
  conta e conversa, fora do componente, e só é reaproveitada no reenvio da mesma tentativa:
  reenviar o mesmo texto depois de falha reusa a chave; editar o texto esquece a chave (mesmo
  voltando ao texto igual) e gera outra; se a mensagem que parecia ter falhado já apareceu no
  servidor, o mesmo texto digitado depois é mensagem nova; só a confirmação do servidor esquece
  a chave. A trava de envio também vive fora do componente, por conta e conversa, contra toque
  duplo. Ao confirmar, a tela cancela a leitura em voo da conversa, põe a mensagem enviada no
  cache e relê. Sair e voltar durante o envio mostra o envio em andamento; se falhou enquanto a
  pessoa estava fora, o texto e o erro continuam lá. Mensagem já trazida pela consulta não é
  duplicada ao confirmar o envio.
- **R5.** O rascunho da mensagem fica em memória no cache do Query, por conta e conversa
  (`gcTime` infinito), some ao sair da conta e não passa de uma conta para outra no mesmo
  aparelho. Falha no envio mantém o texto no campo e no rascunho; texto novo digitado durante
  o envio não é apagado pela confirmação do anterior. O envio em curso e o último erro ficam no
  mesmo cache, por conta e conversa, e também não passam de uma conta para outra.
- **R6.** A atualização da conversa, da caixa e dos avisos é uma nova consulta em intervalo
  moderado (15 s) e só roda com a tela visível; não há tempo real novo. A consulta periódica para
  em 401, 403 e 404, e a tela de "não encontrada" ou "sem permissão" não pisca para o esqueleto.
  429 e 5xx com dados em cache mantêm a conversa e a lista na tela com aviso. Ao chegar mensagem
  nova, a rolagem só desce se a pessoa já estava no fim ou foi ela quem enviou; quem está lendo
  as antigas continua na mesma posição. Ao abrir ou reabrir a conversa, o histórico vai sempre
  ao fim, sem restaurar posição antiga, inclusive no celular. Mensagens anteriores entram
  acima preservando a posição de leitura.
- **R7.** Bloqueio usa o mesmo fluxo de `/api/app/voce/bloqueados` (a pessoa bloqueada não é
  avisada; o histórico continua legível e os dois sentidos ficam sem escrita). O aviso de
  sucesso ou falha e a invalidação da lista de bloqueios valem mesmo que a pessoa já tenha
  saído da conversa. Quando EU bloqueei, o compositor vira o estado próprio "Você bloqueou esta
  pessoa", com Desbloquear e a saída "Ver conversas". Se o envio for recusado pelo servidor
  (403), o compositor vira o estado próprio "Não é possível enviar nesta conversa", com a saída
  "Ver conversas" — o histórico continua na tela. O 403 `nivel-dois-necessario` não é bloqueio
  nem encerramento: mantém o compositor e o texto, explica que falta confirmar a conta e leva
  para `/voce?opcao=verificacao`. Denúncia de mensagem usa a denúncia que o servidor já oferece
  (`target_type = message`): motivo da lista fechada e explicação de até 300 caracteres,
  enviada, já denunciada (409) e falha mantendo o texto; o menu da conversa denuncia a última
  mensagem recebida como "Denunciar última mensagem". O resultado da denúncia só vale para a
  folha e a mensagem que ainda estão abertas; se a folha foi fechada ou trocada, o sucesso ou a
  falha vira aviso. Não existe rota para denunciar a pessoa em si.
- **R8.** Conversa inexistente, removida ou fora da cidade responde 404 e mostra "Conversa não
  encontrada" com "Ver conversas". 401 e 403 têm estado próprio; 401 oferece Entrar pela
  entrada, 403 oferece saída real (nunca "Entrar" de volta à mesma tela). 429 mostra limite,
  503 mostra indisponível, falta de rede mostra sem conexão e erro comum mostra erro com
  "Tentar de novo"; releitura que falha com dados na tela avisa sem apagar a conversa.
- **R9.** Os avisos (`/avisos`) listam o que o servidor devolve (texto pronto, título da pergunta quando o aviso é de uma, tempo, total do
  grupo e destino), paginados por `depois`, sem repetir grupo entre páginas. Marcar um aviso
  como lido usa a chave do grupo (`marcarGrupoLido`); "Marcar todas como lidas" usa
  `marcarTodosLidos`; a contagem de não lidas só desce pelo número que o servidor devolveu.
  O sino do topo do Início (na cena e no topo compacto) abre `/avisos` e mostra um ponto quando
  há aviso não lido; o nome dele diz quantos ("Notificações, 3 não lidas"). O número é o
  `naoLidos` do servidor, relido a cada minuto com a tela visível, e desce ao marcar como lida.
  Sem resposta do servidor não há ponto. No horário de silêncio da pessoa (F10 R7) o ponto some
  e a central continua mostrando tudo.
- **R10.** Destino de aviso sem tela no app novo (evento, grupo, publicação, pedido, chamados,
  guia ou endereço fora do contrato) aparece como aviso legível sem link, nunca botão morto;
  destino com tela leva à rota do catálogo (`conversa`, `pergunta`, `anuncio`, `comunidade`,
  `negocios`, `negocio`, `mudanca`, `voce`, `entrar`).
- **R11.** Nunca se mostra Força, OM, posto, telefone ou e-mail de outra pessoa: a caixa e a
  conversa só usam o nome público, o id opaco do outro participante e o texto das mensagens.
  O contato de anúncio segue [F06 — Desapegos](F06-desapegos.md), que abre a conversa existente
  e leva direto a ela; nenhuma mensagem é enviada por conta da pessoa.
- **R12.** Mensagem nova numa conversa de anúncio ou de outro contexto que ainda não avisava
  gera para o outro participante um aviso `direct_message` (ação `message`, alvo `conversation`),
  que abre a conversa em `/conversa/$id`. O aviso não copia o texto da mensagem, não aparece
  para quem enviou, respeita a preferência de mensagens, o bloqueio entre as contas e conta
  suspensa ou com exclusão pedida, e existe no máximo um aviso não lido por conversa; marcar a
  conversa como lida pelo servidor marca como lidos os avisos de mensagem direta da própria
  pessoa naquela conversa, e a mensagem seguinte volta a avisar. Conversa de pergunta de evento
  mantém o aviso próprio (`question`) e pedido de serviço mantém só o aviso da primeira
  resposta, sem duplicar; pedido antigo em conversa de outro contexto também não duplica a
  primeira resposta (avisada como pedido), e as mensagens seguintes avisam como mensagem
  direta.
- **R13.** Nos tipos de aviso em que o ator pode aparecer (`rendersWithActor`: comentário, entrada e publicação em grupo, convite de família aceito, presença e mudança de evento, mensagem direta e resposta a indicação), o texto começa pelo nome público do ator (`profiles.display_name`, lido pela sessão em lote como nas conversas); sem nome, perfil ilegível, ator nulo ou erro de leitura, começa por "Alguém" e a caixa continua respondendo. Denúncia analisada, entrada recusada, lembrete de evento e pedido de serviço nunca nomeiam ninguém. Num grupo de avisos, vale o nome do aviso mais recente.
- **R14.** Lembretes (tipo `reminder`) são avisos do Bivaque para a própria pessoa, sem ator, com
  uma preferência só ("Lembretes", F10 R7). Saem de hora em hora, entre 8h e 20h no fuso da cidade
  dela, para quem mora na cidade com acesso ativo e não está com a conta suspensa ou de saída:
  - **"Deu certo com X?"**: a pessoa chamou o negócio há 20 horas ou mais e não respondeu (F07
    R26). Abre a página do negócio. O mesmo negócio só volta depois de 30 dias. Não sai se há
    bloqueio com o dono, se o dono está suspenso, se a família já indicou, se a pessoa mudou de
    cidade ou se ela não pode mais ver o negócio. Bloqueio posterior, em qualquer dos sentidos,
    tira o aviso da caixa e da contagem. O aviso, o registro dele e o envio ao celular são apagados
    em 30 dias.
  - **"Já vendeu?"** (ou "Já doou?"): o desapego dela está parado há 10 dias, ou falta menos de 3
    dias para sair da lista e ela não mexe nele há 3 (F06 R18). Abre o anúncio. Um por dia, o que
    acaba antes primeiro. Quando o prazo termina, sai mais um, uma vez, até 7 dias depois do
    último dia, no lugar do anterior do mesmo anúncio. O texto diz como o anúncio está na hora de
    ler: "continua na lista" ou "o prazo terminou e ele saiu da lista".
  - **Passo da mudança**: o título do passo aberto com data a até 7 dias de hoje (F12 R15). Abre a
    Minha Mudança. Um por semana.

  A mesma ocasião nunca avisa duas vezes. Responder na tela (indicar, "Não deu", mexer no
  anúncio, fazer ou dispensar o passo) dá o aviso por lido. O nome do negócio e o título do
  anúncio são lidos na hora de mostrar, pela sessão; sem leitura, a frase fica sem nome. No
  celular a frase é fixa, sem nome nem título. Não há e-mail. A exclusão da conta apaga a última
  chamada, o registro dos lembretes e os envios ao celular.
- **R15.** "Apareceu o que você procura" (tipo `wanted_item`): um desapego novo combina com uma
  pergunta aberta da própria pessoa que é pedido de compra ("Procuro berço", "Quero comprar sofá
  usado"). A comparação é de títulos, no banco: vale a coisa pedida, sem acento, com plural e
  apelidos ("bike" é bicicleta, "tv" é televisão); conserto, aluguel, montagem e "vendo" ficam
  fora. Conta o anúncio das últimas 24 horas, publicado depois do pedido e ainda na lista, e o
  pedido dos últimos 90 dias, os dois da cidade em que a pessoa mora; a cidade de onde ela está
  saindo não conta. Só sai para quem pode abrir o
  anúncio, sem bloqueio em nenhum dos sentidos, com as duas contas ativas e a preferência "O que
  você procura" ligada (F10 R7); no máximo três em 24 horas, e nunca duas vezes o mesmo anúncio.
  Mostra o título, o preço e o bairro do anúncio, sem dizer quem anuncia, e abre o anúncio; vendido
  ou apagado, fica só a frase. Bairro que é vila militar, ou que parece ser pelo nome, só aparece
  para quem tem o mesmo bairro no perfil; na dúvida, ou sem leitura, fica de fora. No celular a
  frase não traz bairro. Quem anuncia não fica sabendo do pedido. Não há e-mail.

## Telas e estados

### Conversas (`/conversas`)

- **Mostra:** título, explicação, Voltar no cabeçalho em uma coluna, lista de conversas com nome público, prévia da última
  mensagem, hora, marcador de não lida e paginação.
- **Ações:** abrir uma conversa, ver mais conversas, ir aos Desapegos no vazio.
- **Estados:** esqueleto de carregamento, vazio com saída para Desapegos, erro recuperável,
  sem conexão (inclusive consulta pausada sem dado), sem permissão (401 com Entrar pela
  entrada; 403 com Ver desapegos), limite e erro de releitura/paginação avisando sem apagar a
  lista.

### Conversa (`/conversa/$id`)

- **Mostra:** Voltar, avatar de iniciais e nome público, menu de opções (com "Denunciar última
  mensagem"), assunto com link quando há tela e leitura, histórico de mensagens (próprias à
  direita, recebidas à esquerda com o menu de denunciar), "Ver mensagens anteriores", compositor
  com contador e erro por campo, e o estado de bloqueio ou de envio recusado no lugar do
  compositor.
- **Ações:** voltar, abrir o assunto, carregar mensagens anteriores, denunciar uma mensagem
  ou a pessoa pela última mensagem recebida, bloquear e desbloquear a pessoa, enviar a
  mensagem, confirmar a conta quando o servidor pede verificação de documento, ver conversas
  na saída dos estados.
- **Estados:** carregando, conversa não encontrada, sem permissão, sem conexão, limite, erro
  com tentar de novo, conversa sem mensagens, erro ao carregar anteriores, bloqueada, envio
  recusado, envio em curso ou com erro guardado ao voltar, verificação de documento pedida
  (`nivel-dois-necessario`) e denúncia (enviando, enviada, já denunciada, falha). A partir de
  62,5 rem (com a fonte raiz em conta), a lista fica ao lado da conversa (22,5 rem; 25,75 rem a
  partir de 75 rem), cada coluna rola sozinha e guarda a própria rolagem entre trocas e ao
  cruzar o corte; ao abrir a conversa, o histórico vai sempre ao fim (mensagem mais nova), sem
  restaurar posição antiga. A caixa `/conversas` usa a mesma coluna com painel vazio até
  escolher uma conversa, e a conversa aberta marca o item com `aria-current`. Setas trocam de
  conversa com o foco na lista (ou logo após abrir pela lista, usando `replace`); no detalhe,
  as teclas de rolagem rolam a conversa e não trocam de item. Esc fecha, e nenhum dos dois
  descarta rascunho de mensagem. Cruzar o corte troca só classes (mesma árvore, sem remontar
  mensagens, campo e assunto, preservando foco, estado de envio recusado e posição); a lateral
  só existe em colunas. O campo de escrever fica no rodapé da coluna da conversa e é alcançável
  em janela baixa, sem as mensagens sumirem; a chegada de mensagem nova não desce a rolagem de
  quem está lendo acima. A marcação de lida acontece só com a conversa aberta; a lista ao lado
  não marca nada. Fechar/Esc voltam à caixa pelo histórico quando a conversa veio da lista (sem
  repetir a entrada) ou direto com `replace` em link direto; no celular é tela cheia com
  Voltar, que usa o histórico quando há origem.

### Avisos (`/avisos`)

- **Onde abre:** no celular, uma folha alta por cima do Explorar, que fecha de volta para onde a
  pessoa estava; no computador, uma página.
- **Mostra:** título "Notificações" (o mesmo nome do sino), atalhos para Conversas e para as preferências de aviso, quantos faltam ler,
  "Marcar todas como lidas" quando há não lidos, e a lista com ícone do tipo, texto, a pergunta de que o aviso fala, e total
  do grupo. O dia vem do título de cada parte; o aviso não repete data nem hora. Os não lidos ficam em Hoje, Ontem e Antes; os lidos, em "Já lidas". Sem não lidos, a
  tela diz "Tudo em dia".
- **Ações:** abrir o aviso com destino (marca o grupo como lido e navega), marcar como lida
  um aviso sem abrir, abrir as preferências de aviso, marcar todas como lidas, ver mais avisos.
- **Estados:** esqueleto, vazio ("Nenhum aviso por enquanto", com o que vai aparecer ali e sem
  botão além das preferências e, no celular, das Conversas), erro recuperável, sem conexão, sem
  permissão (401 com Entrar; 403 com Ir para o início), limite, erro de releitura e de
  paginação avisando sem apagar a lista.

## Critérios de aceite

- Pedido de compra aberto recebe o desapego que combina, uma vez; serviço, coisa diferente,
  pedido resolvido, outra cidade, bloqueio, conta suspensa e preferência desligada não recebem.
- Cada lembrete sai uma vez por ocasião, só para a própria pessoa, só com a preferência ligada, e
  leva à tela em que ela responde; bloqueio, conta suspensa e mudança de cidade o impedem.
- Com aviso não lido, o sino tem ponto e o nome com a contagem; marcar todas como lidas tira o
  ponto na hora; no horário de silêncio e quando a leitura falha não há ponto.
- A caixa lista nome público, última mensagem, hora e marcador de não lida; paginar não
  repete conversa; o vazio leva a Desapegos; 401, 403, 404, 429, 503, rede e troca de conta
  têm cada um o seu estado, e a conta B não lê o cache da conta A.
- Abrir a conversa marca como lida só com a tela visível; ao voltar a ficar visível marca o que
  chegou enquanto estava oculta; mensagens anteriores e janelas que deslizam não repetem nem
  somem; conversa inexistente mostra estado próprio com "Ver conversas".
- Enviar com toque duplo gera uma única chamada; o reenvio da mesma tentativa depois de falha
  reusa a chave; editar o texto esquece a chave (mesmo voltando ao texto igual); mensagem igual
  que já apareceu no servidor vira tentativa nova; a confirmação cancela a leitura em voo, não
  duplica a mensagem e relê a conversa; sair e voltar durante o envio mostra o envio em curso e,
  se falhou, o texto e o erro continuam lá.
- Falha no envio mantém o texto no campo; o rascunho, o envio em curso e o último erro são por
  conta e conversa e somem ao sair da conta.
- 401, 403 e 404 param a consulta periódica e não piscam para o esqueleto; 429 e 5xx com dados em
  cache mantêm a conversa e a lista na tela com aviso.
- A rolagem não desce quando chega mensagem e a pessoa está lendo as antigas; desce quando
  ela está no fim ou mandou a mensagem.
- Bloqueada, envio recusado, conversa inexistente, 401 e 403 têm estado próprio com saída; o
  aviso e a invalidação do bloqueio valem mesmo depois de sair da conversa; o 403
  `nivel-dois-necessario` mantém o compositor e o texto e leva a confirmar a conta.
- O resultado da denúncia só aparece na folha e na mensagem abertas; folha fechada ou trocada
  vira aviso; o menu denuncia a última mensagem recebida como "Denunciar última mensagem".
- Avisos com destino sem tela aparecem sem link; os demais navegam à rota do catálogo;
  marcar grupo e marcar todos usam o número devolvido pelo servidor.
- "Tenho interesse" no anúncio (F06) abre ou reaproveita a conversa e leva direto a ela; a
  pessoa escreve a primeira mensagem e nada é enviado por ela.
- Nunca aparecem Força, OM, telefone ou e-mail de outra pessoa; visitante vê o convite.

## Fora do escopo

- Tempo real (WebSocket, canais, push próprio): a atualização é a nova consulta periódica
  com a tela visível.
- Contagem de não lidas nos atalhos de Conversas: sem leitura que sustente o número na casca,
  não há contador.
- Tela própria para evento, grupo, publicação, pedido, chamados e guia: os avisos desses
  destinos aparecem sem link até essas telas existirem.
- Editar ou excluir mensagem enviada, anexos, "digitando…", contagem por mensagem e
  denunciar a pessoa sem mensagem recebida: o servidor não oferece essas capacidades.
- Conversa "encerrada" com estado próprio no banco: o servidor não tem esse status para DMs;
  a recusa de escrita (403 que não seja `nivel-dois-necessario`) é que mostra o estado de envio
  indisponível.
