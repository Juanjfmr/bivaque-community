---
jornada: F10
titulo: Você, família e conta
status: rascunho
conferido_em: 2026-12-26
---

# F10 — Você, família e conta

## Objetivo

Quem já tem conta cuida do próprio perfil, confere o estado da verificação, acompanha o que
publicou e o que guardou, ajusta avisos, família, bloqueios e a própria conta, e pode sair ou
pedir a exclusão com o prazo que o servidor informa. Só o próprio dono vê estes dados.

## Regras

- **R1.** Visitante em `/voce` e nas opções é convidado a entrar, exceto em `/voce?opcao=ajuda`, que abre para pedir ajuda sem conta (F11); quem está com a entrada incompleta também só abre `/voce?opcao=ajuda` nessa área (F11). A área inteira lê pela sessão sob RLS e cada consulta leva o escopo da conta na chave, então a conta A nunca lê o cache da conta B. Toda escrita é feita pelo cliente único com o cabeçalho do app.
- **R2.** O resumo do Você mostra nome, foto (quando há), cidade e bairro do próprio perfil, o estado da verificação vindo de `GET /api/app/entry/verification` e atalhos. Não existe porcentagem, contagem ou selo inventado. Bairro (R4a) vem da leitura do Início; se ela falhar, a cidade continua e o bairro não é inventado. Quando há algo que pede uma ação, "Para você agora" vem antes de tudo o que a pessoa publicou: até dois anúncios do que ela procura (F09 R15), as perguntas dela com resposta nova e os lembretes (F09 R14), sempre tirados dos avisos não lidos. Abrir um anúncio ou uma resposta dá o aviso por lido; o lembrete fica até a pessoa responder no destino. Sem nada pendente, ou se a leitura falhar, a seção não aparece. O resumo também traz "O que você publicou" (os três itens mais novos entre perguntas, desapegos e indicações da conta, com "Ver tudo"), os salvos num trilho e as "Perguntas que você segue". Quem ainda não publicou nada vê "Quem você indicaria?"; esse convite só aparece depois de as três leituras responderem. Se houver saída em transferência registrada no perfil, a tela mostra a cidade de saída e a data quando o servidor a informa.
- **R3.** O estado da verificação fala a verdade do nível 0/1/2 e da situação do documento: nível 0 pede CPF ou documento como próximo passo; nível 1 sem documento oferece o e-mail funcional ou um documento; documento em análise pede espera e lembra que o e-mail funcional libera na hora; documento recusado oferece o e-mail funcional ou outro documento; nível 2 está confirmado. O CPF só vai no corpo da consulta, nunca em URL, log, rascunho ou armazenamento, e o campo é limpo depois de cada consulta; CPF inválido não chega à rede. O documento aceita PDF, JPEG ou PNG de até 10 MB e é enviado em multipart.
- **R3a.** Todo nível 1, inclusive com documento em análise, pode confirmar a conta pelo e-mail funcional (`POST /api/app/entry/work-email` e `/confirm`), em dois passos: endereço e código de seis números, que vale 10 minutos. O servidor decide o domínio aceito (fab.mil.br, eb.mil.br, marinha.mil.br e subdomínios). O sexto número já confere; o botão serve para repetir depois de falha passageira. Código inválido limpa o campo e relê a situação; falha de rede ou 5xx mantém o código. Reenviar e trocar de endereço respeitam a espera que o servidor manda. Conta de família, conta não elegível e conta já confirmada têm frase própria. Endereço que já confirmou outra conta recebe a mesma resposta de envio: a tela não revela isso. O endereço e o código vivem só no estado da tela: nunca em cache, rascunho, URL ou armazenamento. Os níveis 0 e 2 não veem este formulário.
- **R3b.** Ação que pede nível 2 avisa antes: anunciar (F06), “Tenho interesse” (F06), criar a página do negócio como membro e assumir um negócio (F07) e convidar familiar (R8) mostram “Falta um passo para ...” com o e-mail funcional e o documento, ou “Estamos conferindo seu documento”, só com o e-mail, quando ele está em análise. Os dois levam à Verificação; com a conta confirmada, ela oferece “Continuar de onde parei”, que só aceita endereço do próprio app. Sem a sessão lida a tela não segura ninguém: quem decide é o servidor.
- **R4.** Editar perfil grava nome de 2 a 80 caracteres (espaços colapsados), sem CPF nem CEP, e apresentação de até 300 caracteres, sem CPF nem CEP. A mesma varredura de CPF/CEP vale para o nome gravado no provisionamento da entrada. A foto é opcional: pode ser enviada (multipart) ou removida. O rascunho fica em memória por conta e não vaza para outra conta; falha mantém o texto digitado; toque duplo grava uma vez. Falha na foto depois do perfil gravado mantém o perfil gravado e avisa; prévia de foto torta falha antes de qualquer chamada. Ao salvar, o aviso "Perfil atualizado." traz Desfazer, que devolve nome, apresentação e bairro; se a foto mudou não há Desfazer, porque o servidor já apagou a anterior.
- **R4a.** O bairro do perfil é opcional e privado (`GET/PUT /api/app/voce/bairro`): só a própria pessoa o lê, muda ou apaga, e nenhuma rota o devolve a outro membro. Em Editar perfil ele vem da lista de bairros da cidade, com "Outro bairro" para escrever e "Ainda não sei" para apagar; texto com CEP é recusado. "Preencher pelo CEP" (`POST /api/app/cep`, só para quem tem conta) acha o bairro no oitavo número e mostra “Achado pelo CEP”, com “Outro CEP”, até a pessoa mudar o bairro: o servidor manda à BrasilAPI só os oito números, sem nada da pessoa, e não guarda o CEP no perfil, no cache nem em log. CEP de outra cidade avisa em vez de preencher; CEP sem bairro, não achado, limite de 20 buscas por hora e falha do serviço dizem para escrever o nome. Gravar o bairro nunca liga a exibição dele.
- **R5.** Minhas contribuições tem três abas na URL (`&aba=indicacoes|perguntas|desapegos`; valor desconhecido abre Indicações). Indicações vêm de `GET /api/app/voce/indicacoes`, que devolve só as da própria conta, e levam ao negócio; as sugestões de negócio ficam na mesma aba, com a situação. Perguntas trazem as respostas e a situação, e levam a `/pergunta/$id`. Desapegos aparecem em qualquer situação (ativo, pausado, vendido, doado, rascunho ou encerrado) e levam a `/anuncio/$id`. Perguntas e desapegos são paginados pelo cursor do servidor. Marcar como resolvida, reabrir, pausar e reativar têm Desfazer quando há ação inversa; excluir pede confirmação, porque não tem volta. Anúncio de imóvel não entra na lista de desapegos.
- **R6.** Salvos mostra perguntas que a pessoa segue, desapegos salvos do tipo item, negócios salvos e referências do Guia salvas, cada um levando à tela própria. Negócios e desapegos aparecem em cartões com foto e podem sair dos salvos ali mesmo. Negócios salvos vêm de `GET /api/app/negocios?salvos=1`, que devolve só os favoritos da sessão; se os favoritos não puderem ser lidos, a rota responde 503, nunca a lista geral. Referências do Guia vêm da leitura própria, na ordem em que foram salvas. O que a API não devolve não vira cartão fantasma. Seções vazias só dizem “você ainda não salvou” depois de ler todas as páginas e oferecem o caminho real de cada uma; falha na página seguinte sem nenhum item encontrado mostra o erro com “Tentar de novo”, nunca esqueleto para sempre.
- **R7.** Preferências de aviso mostram os tipos Respostas, Perguntas que você pode responder, Mensagens e Novidades do Bivaque, mais "O que você procura" (desapego que combina com um pedido seu, F09 R15) e "Lembretes" ("Deu certo?", "já vendeu?" e os passos da mudança, F09 R14), os dois ligados por padrão, na central e, por escolha, no celular, sem e-mail (Encontros fica oculto enquanto não há tela de eventos, sem mudar o contrato do servidor, que continua com os cinco tipos), "Chave Familiar" (convite aceito, só na central), "Horário de silêncio", "O que tem hoje" (o resumo da cidade por e-mail: não receber, diário ou semanal) e os canais aplicativo, e-mail e celular. O horário de silêncio nasce desligado e vale das 22h às 7h no fuso da cidade da conta: nada toca no celular, o sino fica sem o ponto (F09 R9), o aviso fica na central e não é enviado de manhã; o e-mail não muda. Só entra preferência que o envio respeita: "Novas cidades" fica fora enquanto não houver esse aviso. "Avisar no celular" e "Avisar por e-mail" ligam ou desligam o canal em todos os tipos de uma vez; a escolha por tipo fica em "Escolher por onde cada aviso chega". Cada mudança grava o conjunto inteiro pelo PATCH e mostra o estado que o servidor gravou; falha reverte ao estado anterior e avisa; toque duplo grava uma vez. Se a gravação termina depois de a pessoa sair da tela, o cache da conta que gravou ainda é atualizado, e não é atualizado se o escopo mudou. Sem linha gravada, a tela diz que valem os padrões.
- **R8.** Família mostra o estado real do vínculo aceito e se a conta pode convidar. O convite é por e-mail (link que vale 7 dias), com validação de endereço antes do envio e as recusas do servidor traduzidas (nível 2, teto de 5 convites, limite, e-mail inválido). Convite pendente mostra o e-mail mascarado e a validade, e pode ser cancelado depois de confirmação; cancelar não existe para convite cancelado ou alheio (o servidor responde 404 igual). Falha no envio mantém o e-mail digitado.
- **R9.** Pessoas bloqueadas lista quem o próprio membro bloqueou, com o nome quando o servidor o entrega e “Pessoa bloqueada” quando não, e permite desbloquear com uma chamada por vez. Vazio não inventa pessoa nem botão morto.
- **R10.** Força e unidade mostra o que o próprio dono declarou (`GET/PUT /api/app/voce/afiliacao`), com duas chaves independentes de exibição (Força e OM), desligadas por padrão. A Força vem da lista fechada e a OM tem até 80 caracteres, sem CPF nem CEP; escolher “Nenhuma” e deixar a OM vazia apaga as linhas. O PUT aceita a visibilidade de cada campo; omitir a visibilidade nunca liga nada (linha nova fica oculta; ocultar preserva o valor). Ligada, a chave aparece só no perfil do dono (`GET /api/app/membros/[id]`) para leitor autenticado de nível 2, da mesma cidade, sem bloqueio nos dois sentidos, suspensão nem exclusão de conta pedida — e só o campo ligado, nunca o outro; em lista, pergunta, resposta ou anúncio nunca aparece. As chaves são gravadas junto com os campos no botão Salvar; campo vazio desliga e trava a própria chave, então preencher de novo não volta a exibir. A tela diz, em duas frases, que só aparece se a pessoa quiser e que quem vê são membros da cidade dela com a conta confirmada. Na tela, o nome é "Força e unidade" e o campo é "Unidade (OM)". No app, essa leitura acontece só na tela de perfil de outra pessoa (R15). Quando o cliente não traz a afiliação (404), a tela não mostra valores nem formulário; erro 5xx mostra falha com “Tentar de novo”. A gravação que termina depois de sair da tela ainda atualiza o cache da conta que gravou, se o escopo for o mesmo.
- **R11.** Conta e privacidade reúne os três documentos legais (Política de Privacidade, Termo de Uso e Código de Conduta; outra aba na web e navegador do sistema no nativo), sair e excluir a conta. No celular, “Sair da conta” na lista do Você sai com um toque, sem confirmação, e “Documentos” abre esta tela; se o servidor falhar, um aviso diz e nada muda. Sair usa `src/sessao/sair.ts`: no sucesso encerra a sessão no servidor, limpa o cache, rascunhos e recentes, avisa as outras partes do app e volta ao Início; em falha do servidor o erro aparece com a tela ainda montada e a sessão lida é apenas invalidada para reler, sem presumir visitante. No aparelho, sair usa `sairNativo` sob demanda: engole falha de rede, limpa tudo e avisa as outras partes. Excluir conta vive em `/apagar-conta`, fora da guarda das abas para o pedido continuar na tela depois que o servidor encerra a sessão.
- **R12.** Excluir conta (`/apagar-conta`) mostra o aviso inteiro (o que acontece agora, o que sai no prazo de até 15 dias e o que permanece: moderação anonimizada e registros de acesso por 6 meses, Marco Civil art. 15). O pedido só é enviado depois de digitar APAGAR; palavra diferente ou incompleta cancela sem chamar o servidor. Voltar fica desabilitado enquanto envia e desmontar a tela não aborta o POST; o pedido mantém um sinal próprio de recibo para não redirecionar à entrada. Falha de rede, 5xx ou 401 depois de envio incerto diz que não foi possível confirmar se o pedido foi registrado e orienta procurar o canal de ajuda; recusa clara (400, 403, 409, 429) continua dizendo que não foi registrado. O sucesso mostra o prazo que o servidor devolveu (`prazoEm`), tira a ação de oferta, limpa do aparelho rascunhos, recentes e o cache da conta (e o cofre no aparelho) sem perder o comprovante na tela; toque duplo envia uma vez. A palavra, o erro e o resultado não passam para outra conta, mas o comprovante da própria conta continua visível depois que o servidor encerra a sessão.
- **R13.** A partir de 62,5 rem (com a fonte raiz em conta), as telas do Você e de suas opções (inclusive Salvos e Pessoas bloqueadas) mostram as seções à esquerda e a opção aberta ao lado pelo `?opcao=`, inclusive Ajuda, cada coluna com a própria rolagem; sem opção, a área ao lado mostra o resumo. A opção aberta fica marcada com `aria-current`. Setas trocam de opção com o foco no body ou na coluna das seções; Esc fecha e nenhum dos dois descarta rascunho de formulário aberto no detalhe; cruzar a medida de coluna preserva o rascunho. No celular, a raiz mostra o resumo e a lista de opções e cada opção aberta por `?opcao=` é tela própria com Voltar. O atalho de Conversas não mostra contagem: a casca não recebe número de não lidas. Carregando, vazio com próximo passo, erro com tentar de novo, sem conexão e sem permissão têm estado próprio; no 401 a saída é Entrar e no 403 é Ir para o Início, nunca a mesma tela.
- **R14.** A raiz do Você, as opções abertas por `?opcao=`, Salvos, Pessoas bloqueadas, Excluir conta e Minha Mudança (`/mudanca`, F12) entram sob demanda, fora do JS inicial; o JS inicial fica dentro do teto de 120 kB gzip (`apps/app/scripts/orcamento.mjs`).
- **R15.** O perfil de outra pessoa (`/perfil/$id`) abre só pelo nome de quem perguntou ou respondeu (F04) e é só leitura: nome, apresentação, cidade, conta confirmada (só quem também tem a conta confirmada a vê), encontros que ela organiza e publicações que o servidor deixa este leitor ver (`GET /api/app/membros/[id]`). Perguntas e respostas não entram no perfil; sem encontro nem publicação, a tela diz que elas estão na Comunidade e nunca que a pessoa não publicou nada. Força e OM de outra pessoa aparecem apenas nesta tela, cada uma somente quando o servidor a devolve; quando não vem, a tela não mostra o campo nem diz o motivo. A cidade é a que os dois têm em comum, nunca outra cidade da pessoa (quem está de mudança tem duas). "Conta confirmada" vem do servidor como sim ou não (nível 2; o familiar herda do titular) e só quando o perfil abre; quando é não, a tela não diz nada. Nível, método de confirmação, CPF e posto nunca são devolvidos. Força e OM não vão para lista, resposta, URL, histórico nem armazenamento, e saem da memória ao fechar a tela: abrir de novo sempre relê. Perfil inexistente, de outra cidade, com bloqueio entre os dois (em qualquer sentido), de conta suspensa enquanto durar a suspensão ou com exclusão pedida é 404 igual ("Perfil indisponível"), sem dizer o motivo; o próprio dono suspenso ou com bloqueios continua vendo o seu e, numa releitura, tira da tela o que já tinha vindo. A tela entra sob demanda.
- **R16.** Sua cidade (`/voce?opcao=cidade`; `/voce?mudar=<id>` abre com o destino escolhido) mostra a cidade da conta e registra a mudança (`POST /api/app/voce/cidade`). A cidade nova vale na hora em todas as abas; a antiga fica com prazo, de hoje a 180 dias (30 por padrão), conferido na rota e no banco. O pedido passa por confirmação, porque não se desfaz pelo app.
- **R17.** Uma mudança por vez: com saída registrada, a tela não oferece outra troca nem o caminho de volta, e indica a Ajuda. O registro são os dois vínculos da conta: para onde foi e desde quando, de onde saiu e até quando.
- **R18.** Até o prazo a pessoa ainda responde na cidade antiga; publicar pelo app já é na nova. Depois do prazo a rotina diária `bivaque-locality-origins-degrade` deixa a antiga só para leitura: pergunta, resposta, desapego e grupo novos são recusados pelo banco. O que ela já publicou continua lá e ainda pode ser editado ou encerrado. Grupos e vila da cidade antiga não acompanham a pessoa, e nenhuma vila da nova é concedida. A página do negócio do membro vai junto (F07).
- **R19.** A mudança apaga o bairro do perfil e desliga a exibição dele, porque ele é da cidade antiga. Nível, bloqueios, suspensão e pedido de exclusão não mudam: conta suspensa ou com exclusão pedida não muda de cidade.

## Telas e estados

### Você (`/voce`)

- **Mostra (computador):** foto ou iniciais, nome, cidade e bairro, saída em transferência quando houver, bloco de verificação com título, texto e próximo passo, o que você publicou, os salvos, as perguntas que você segue, atalhos (Minhas contribuições e Salvos), o botão Editar perfil e a lista de opções na barra lateral — os três atalhos não se repetem na lista —, com o atalho para Conversas, a opção "Guia da cidade" (`/guia`, F08), a opção "Meu negócio" (`/meu-negocio`, F07) e a opção "Minha mudança" (F12, `/mudanca`).
- **Mostra (celular):** capa da rua, foto ou iniciais com o selo da conta confirmada, nome, bairro e cidade com a situação da conta em uma linha, e o próximo passo real ("Confirmar que sou militar", "Ver como está" ou "Enviar outro documento", com o motivo). Depois: "O que você publicou" (ou "Quem você indicaria?"); "Salvos", com "Ver salvos" quando há algo guardado; "Perguntas que você segue", quando há; "Sua família e seu trabalho" (Chave Familiar, Meu negócio e Minha mudança); "Conta e privacidade" (Editar perfil, O que as outras famílias veem, Preferências de aviso, Conversas, Pessoas bloqueadas, Força e unidade, Ajuda, Documentos, Sair da conta e Excluir conta); e "Ajustes" (Cidade). Minhas contribuições abre por "Ver tudo", e o Guia, pelo Explorar. Ao rolar, o nome sobe para a barra do topo.
- **Opções no celular:** cada `?opcao=` abre numa folha por cima do resumo, que fica parado atrás; a folha tem a altura do conteúdo, e só Minhas contribuições abre em altura cheia; fechar volta para quem abriu, e no link direto cai no Você. No computador a opção continua ao lado da lista. Sem conta, a Ajuda abre como página. Pessoas bloqueadas, Salvos e Excluir conta têm endereço próprio e continuam páginas.
- **Ações:** abrir cada opção, editar perfil, enviar documento ou confirmar vínculo, abrir Minhas contribuições e Salvos.
- **Estados:** carregando com esqueleto, erro com tentar de novo, sem conexão, sem permissão com saída real (Entrar no 401; Início no 403); falha no bloco de verificação não derruba o perfil.

### Verificação (`/voce?opcao=verificacao`)

- **Mostra:** estado atual e próximo passo; formulário de CPF no nível 0; formulário de e-mail funcional em todo nível 1; formulário de documento nos níveis 0 e 1 (escondido enquanto o documento está em análise; título “Enviar outro documento” quando recusado). Com o código do e-mail enviado, o formulário de documento recolhe para o link "Prefiro enviar um documento", que o reabre; trocar o e-mail traz o formulário de volta.
- **Ações:** confirmar CPF, pedir, reenviar e conferir o código do e-mail funcional, trocar o e-mail, enviar documento.
- **Estados:** carregando, erro de leitura, sem conexão, envio em curso, falha com mensagem e campo/arquivo preservados, sucesso com aviso, 404 do nível indisponível; no e-mail funcional, contagem até poder pedir outro código.

### Editar perfil (`/voce?opcao=editar`)

- **Mostra:** nome de exibição, apresentação com contador, vila ou bairro com "Só você vê", prévia da foto e o campo de foto.
- **Ações:** alterar campos, escolher/trocar/remover foto, salvar.
- **Estados:** carregando, erro de leitura, rascunho restaurado por conta, validação no campo, envio em curso, falha com texto preservado, sucesso.

### Minhas contribuições (`/voce?opcao=contribuicoes`)

- **Mostra:** as abas Indicações, Perguntas e Desapegos, cada uma com seus itens e a situação.
- **Ações:** abrir o item; editar, marcar como resolvida, reabrir ou excluir a pergunta; pausar, reativar ou excluir o desapego; ver mais; criar no vazio.
- **Estados:** carregando, erro, sem conexão, sem permissão, vazio com próximo passo por aba, erro de próxima página com tentativa, aviso de releitura.

### Salvos (`/salvos`)

- **Mostra:** seções de Perguntas que você segue, Desapegos, Negócios salvos e referências do Guia salvas. A aba Você fica acesa.
- **Ações:** abrir pergunta, anúncio ou negócio; tirar dos salvos; ver mais; caminhar para a Comunidade, Desapegos ou Negócios no vazio.
- **Estados:** os mesmos de Minhas contribuições por seção; negócios salvos procuram nas próximas páginas enquanto o cursor continua; falha sem itens na página seguinte mostra erro com “Tentar de novo”, e o vazio só aparece depois de ler todas as páginas.

### Preferências de aviso (`/voce?opcao=avisos`)

- **Mostra:** os quatro tipos de aviso visíveis (Encontros oculto enquanto não há tela de eventos), "O que você procura", "Lembretes", "Chave Familiar", "Avisar no celular", "Avisar por e-mail", "Horário de silêncio", "O que tem hoje" e, recolhida, a matriz de canais por aviso.
- **Ações:** ligar/desligar tipo ou canal, escolher frequência do resumo, concluir (volta à tela de origem ou ao Você).
- **Estados:** carregando, erro, sem conexão, sem permissão, gravando, falha que reverte e avisa, sucesso.

### O que as outras famílias veem (`/voce?opcao=privacidade`)

- **Mostra:** nome, cidade e apresentação como saem para os outros; que perguntas, respostas e desapegos levam o nome e indicações não; "Conta confirmada" quando for o caso; Força e unidade conforme as chaves da R10; e o que fica fora (bairro, foto, salvos, rascunhos, Chave Familiar, forma de entrada e CPF). A tela só descreve o que o servidor devolve a terceiros (R15).
- **Ações:** editar perfil, ir a Força e unidade.
- **Estados:** carregando, erro, sem conexão, sem permissão; falha ao ler Força e unidade avisa só naquela linha, sem dizer que estão ocultas.

### Família (`/voce?opcao=familia`)

- **Mostra:** vínculo aceito real, se a conta pode convidar, formulário de convite quando pode, convites pendentes com e-mail mascarado e validade.
- **Ações:** convidar por e-mail, cancelar convite com confirmação.
- **Estados:** carregando, erro, sem conexão, sem permissão, validação do e-mail, envio em curso, falha com e-mail preservado, sucesso, confirmação aberta/fechada.

### Sua cidade (`/voce?opcao=cidade`)

- **Mostra:** a cidade da conta; sem mudança registrada, a escolha da cidade nova, o prazo na antiga e o que muda; com mudança registrada, de onde saiu, até quando responde lá ou que já é só leitura.
- **Ações:** buscar a cidade por nome ou estado, trocar a escolha, mudar com confirmação; depois, falar com a gente e ver a cidade antiga.
- **Estados:** carregando, erro, sem conexão, sem permissão, prazo fora da janela, mudando, falha que mantém a escolha, sucesso que abre o Explorar da cidade nova.

### Pessoas bloqueadas (`/bloqueados`)

- **Mostra:** nome ou “Pessoa bloqueada”, data do bloqueio quando há e o botão desbloquear; vazio com volta ao Você.
- **Ações:** desbloquear.
- **Estados:** carregando, erro, sem conexão, sem permissão, desbloqueando, falha que mantém a pessoa na lista, sucesso.

### Força e unidade (`/voce?opcao=forca-om`)

- **Mostra:** quem pode ver, seleção da Força e campo da OM com contador, e as duas chaves independentes de exibição (Força, OM), desligadas por padrão.
- **Ações:** salvar, ligar/desligar a exibição de cada campo.
- **Estados:** carregando, erro 5xx com “Tentar de novo”, sem conexão, sem permissão, validação da OM, salvando, falha mantendo os campos, sucesso; fora do contrato (404), não mostra valores nem formulário nem “indisponível” para outro erro.

### Perfil de outra pessoa (`/perfil/$id`)

- **Mostra:** o mesmo topo da aba Você no celular (capa da rua, iniciais com o selo da conta confirmada, nome, cidade e "Conta confirmada" em uma linha), com "Alguém da cidade" se o servidor não der o nome; apresentação, "Força" e "Unidade (OM)" liberadas, "Encontros que organiza" e "Publicações", sem link. Sem foto nem contagem: o servidor não as devolve.
- **Ações:** voltar à pergunta ou à lista de onde o nome foi tocado, pelo histórico; aberta direto pela URL, vai à Comunidade.
- **Estados:** carregando, sem publicação nem encontro, indisponível (404), erro com "Tentar de novo", sem conexão, sessão vencida com "Entrar" e recusa (403) com "Voltar". Falha comum numa releitura mantém os dados e avisa.
- O protótipo V6.18 não tem esta tela; ela segue o Design System, o cabeçalho das telas de detalhe e o topo da aba Você.

### Conta e privacidade (`/voce?opcao=conta`)

- **Mostra:** os três documentos legais, a seção de sair e a de excluir a conta.
- **Ações:** abrir documento legal, sair, ir para excluir a conta.
- **Estados:** saindo, falha ao sair com mensagem e a tela ainda montada (sessão invalidada para reler, nunca presumida visitante), saída nativa limpando tudo no aparelho.

### Ajuda (`/voce?opcao=ajuda`)

- **Mostra:** o descrito em F11 (perguntas prontas, "Falar com a gente" e "Suas mensagens").
- **Ações:** abrir as perguntas, pedir ajuda, paginar as mensagens e, para visitante, entrar.
- **Estados:** os de F11; visitante vê a Ajuda sem conta e quem está com a entrada incompleta também
  abre a Ajuda em `/voce?opcao=ajuda`, sem laço pela barra de abas nem pelo voltar.

### Excluir conta (`/apagar-conta`)

- **Mostra:** aviso completo em três blocos, campo de confirmação e botão desabilitado até a palavra APAGAR.
- **Ações:** digitar a confirmação, pedir a exclusão, ir ao Início depois do pedido.
- **Estados:** carregando sessão, erro de leitura, sessão ausente ou entrada com convite para entrar, enviando com Voltar desabilitado, falha clara mantendo o texto dizendo que não foi registrado, falha incerta orientando o canal de ajuda sem redirecionar no 401, pedido registrado com o prazo do servidor, ação fora de oferta e aparelho limpo sem perder o comprovante; cancelada pela palavra não chama o servidor. Trocar de conta limpa palavra, erro e resultado; encerrar a própria sessão após o pedido mantém o comprovante.

## Critérios de aceite

- O resumo mostra nome, foto, cidade e bairro do próprio membro e o estado real de verificação 0/1/2 sem selo, contagem ou porcentagem inventada; falha da verificação mantém perfil e atalhos.
- A verificação parte do CPF e do documento já existentes: CPF inválido nunca vai à rede, CPF não aparece em URL, log ou armazenamento, campo limpo depois da consulta, documento recusado explica o formato, toque duplo manda um envio só.
- O e-mail funcional aparece só no nível 1: domínio recusado, conta familiar, já confirmada, não elegível, limite, indisponível, sem rede e código inválido têm frase própria, e só a resposta de confirmação do servidor confirma; endereço e código vão só no corpo do POST.
- Editar perfil falha mantendo o texto; nome e apresentação respeitam os limites e a varredura de CPF/CEP; rascunho aparece só na conta que o escreveu; foto torta não chama rede; falha na foto depois do perfil mantém o perfil gravado; toque duplo grava uma vez.
- Bairro do perfil: a própria pessoa lê, muda e apaga; sem sessão é 401, sem Origin permitido é 403, texto com CEP é 400, e a exibição fica desligada depois de gravar.
- Minhas contribuições lista pergunta resolvida com contagem, desapego ativo, pausado, vendido e doado (e omite imóvel) e sugestão, e as próprias indicações, com os destinos certos; a lista de indicações nunca traz as de outra pessoa; vazio oferece o próximo passo; 403 numa aba não impede as outras.
- Salvos lista pergunta, desapego, negócio e referência do Guia do usuário; negócio não salvo não aparece; vazio só depois de ler todas as páginas e oferece o destino de cada seção; falha sem itens na página seguinte mostra erro com tentativa.
- Preferências gravam tipos, resumo e canais pelo PATCH e mostram o estado gravado; 503 devolve falha e reverte; canais e tipos sem linha gravada saem como padrões.
- Família mostra vínculo real, permite convite por e-mail e cancelamento com confirmação; 409 e 403 trazem a frase certa; 503 mantém o e-mail; quem não pode convidar não vê o formulário.
- Mudar de cidade: destino igual à atual, prazo no passado ou acima de 180 dias, conta suspensa e segunda mudança são recusados; quem não mudou não lê nem publica na outra cidade; depois do prazo a cidade antiga abre para leitura e recusa publicação; nada lido na antiga fica no cache.
- Bloqueados mostram o nome ou “Pessoa bloqueada” e desbloqueiam; 403 e sem conexão têm estado próprio.
- Força e OM só leem a própria afiliação e dizem quem pode ver o que for ligado; OM com CPF/CEP é recusada; vazio apaga; 404 não mostra valores nem formulário; as duas chaves de exibição nascem desligadas e omitir a visibilidade no PUT nunca liga nada.
- Força e OM aparecem somente no perfil de outra pessoa, e só o campo que o dono ligou: leitor nível 2 da mesma cidade lê; nível 1, outra cidade, bloqueio nos dois sentidos, leitor ou alvo suspenso e exclusão de conta pedida não leem; a tabela continua sem leitura de terceiros e a RPC não executa para anon.
- Perfil de outra pessoa não abre com bloqueio em qualquer sentido nem com o alvo suspenso; volta a abrir quando o bloqueio é desfeito ou a suspensão vence.
- Perfil de outra pessoa: mostra só a Força, só a OM, as duas ou nenhuma, conforme o servidor; 404 na releitura apaga o que estava na tela; carregando, vazio, erro, sem conexão, 401, 403 e 404 têm estado próprio; Voltar retorna à pergunta.
- Conta reúne os três documentos legais, sair e excluir a conta; Sair limpa tudo no sucesso, e falha do servidor mostra a mensagem com a tela montada, invalida a sessão lida para reler e não presume visitante; no aparelho sai pelo `sairNativo` avisando as outras partes.
- Excluir conta: palavra incompleta cancela sem chamar o servidor, toque duplo manda um pedido, rede/5xx/401 após envio incerto orientam o canal de ajuda sem redirecionar, recusa clara diz que não foi registrado, sucesso mostra o prazo devolvido pelo servidor, limpa rascunhos/recentes/cache (e cofre no aparelho) sem perder o comprovante; troca de conta não herda estado.
- Força e OM: erro 5xx mostra falha com “Tentar de novo”; só 404 mostra indisponível para a conta; gravação concluída após fechar a tela atualiza o cache da conta que enviou se o escopo for o mesmo.
- Em 375, 768, 1366 e 1920 px, normal e texto a 200%: alvos de ao menos 44 px, sem corte nem sobreposição nem rolagem lateral, e as seções ao lado do detalhe a partir de 62,5 rem, com o item aberto marcado e o rascunho preservado ao cruzar a medida.
- O JS inicial do build fica dentro de 122.880 bytes gzip com todas as telas do Você sob demanda.

## Fora do escopo

- CEP guardado no perfil (o de "Preencher pelo CEP" só acha o bairro). Desfazer a mudança de cidade ou mudar de novo pelo app: hoje é pela Ajuda (ADR-20261116).
- Minha Mudança tem tela própria em `/mudanca` (F12) e abre pela opção "Minha mudança". Meu negócio também tem tela própria em `/meu-negocio` (F07).
- Itens ocultados: há leitura e remoção no servidor, mas a tela própria não entrou nesta entrega.
- Troca de e-mail, senha e recuperação de conta: fora do lançamento pelo ADR-20261117.
- Perfil de outra pessoa aberto por desapegos, conversas, busca ou outras listas; bloquear, denunciar ou conversar a partir do perfil.
- Denunciar anúncio e editar publicação: pertencem às jornadas de origem.
