---
jornada: F11
titulo: Ajuda
status: rascunho
conferido_em: 2026-12-23
---

# F11 — Ajuda

## Objetivo

Quem precisa de ajuda pede pelo app, com ou sem conta, e recebe a resposta no mesmo lugar: quem
tem conta é avisado nos avisos do app e também por e-mail quando a conta tem endereço; quem não
tem conta deixa um contato (e-mail ou telefone com DDD), usado só para responder. A operação lê e
responde os pedidos pelo painel. O e-mail de suporte deixa de ser o único caminho de quem está
fora.

## Regras

- **R1.** O pedido tem assunto da lista fechada (`entrar`, `defeito`, `seguranca`, `conta`,
  `outro`, nesta ordem do protótipo) e texto de 10 a 1000 caracteres depois de aparado. CPF
  digitado no texto é recusado com 400 e frase própria; nesse caso nada
  é guardado. O texto do pedido nunca entra em log nem em URL. Os assuntos antigos (`comunidade`, `anuncios`) seguem no enum do banco
  para as linhas existentes e não são oferecidos no pedido novo.
- **R2.** Com conta, a abertura usa a sessão da pessoa (`open_support_ticket` sob RLS) e o e-mail
  é o da conta no momento da abertura, podendo ser nulo (conta sem e-mail continua pedindo
  ajuda). Contato enviado junto de uma sessão é recusado com 400. As duas aberturas devolvem só
  o uuid do chamado (`returns uuid`), nunca a linha inteira; repetir a chave depois da resposta
  devolve apenas o mesmo id, sem `answered_by`. A resposta mínima é `{ id }`.
  A pessoa lê os próprios chamados em `GET /api/app/ajuda`, paginados por `depois`, sem
  `answered_by`; o cursor é `created_at|id` (as duas colunas da ordem, para não pular linhas
  empatadas) e outra pessoa não lê a linha alheia pela RLS.
- **R3.** Sem conta, a única credencial é a ausência total de sessão: token ou cookie inválido
  responde 401 e nunca vira visitante. O contato é obrigatório, de 3 a 90 caracteres, e precisa
  ser e-mail que o adaptador do outbox consegue enviar (mesma regra no contrato, no SQL e no
  adaptador: parte local 64, domínio com rótulos de até 63 sem hífen nas pontas, ASCII) ou
  telefone com DDD (10 ou 11 dígitos, aceitando o 55 do país na frente); a validação roda no
  servidor e no banco. CPF reconhecido por `detectCpf` é recusado no contato (inclusive dentro do
  e-mail) com "Escreva o telefone com o DDD entre parênteses."; `(52) 99822-4725` segue aceito.
  O app antecipa no campo a mesma frase quando o contato só com números parece CPF, sem esperar o
  servidor.
  A abertura passa por um limitador por IP, global e por contato (HMAC-SHA256 dos três, nunca o
  valor em claro) que falha fechado: sem segredo configurado ou sem resposta do banco, a rota
  responde 503. O IP é contado primeiro; o teto global da hora (200) e o contato (5 por 10
  minutos) só contam se o IP passou, e o contato só conta se o global também passou, sempre na
  mesma ordem de trava. O escopo global usa chave fixa em hash. A tabela do limitador tem RLS
  habilitada e forçada. A resposta mínima é `{ ok: true }`; o chamado nasce com `user_id` e
  `email` nulos e não é lido por nenhum `authenticated`.
- **R4.** O teto do chamado sem conta é por contato normalizado (e-mail em minúsculas; telefone
  só dígitos, sem o 55): 3 abertos e 5 em 24 horas; o teto global é de 200 aberturas por hora.
  A abertura com conta mantém 5 abertos e 10 em 24 horas. As duas aberturas aceitam chave de
  envio (uuid) opcional; com a mesma chave, a mesma pessoa ou o mesmo contato recebem o mesmo
  id, e chave igual de outro dono nunca devolve a linha alheia (nasce uma linha nova para ele).
- **R5.** A tabela `public.support_tickets` tem RLS habilitada e forçada. `authenticated` só lê
  as colunas do titular já abertas no grant; `contact` e `request_key` ficam fora. A abertura
  sem conta é função separada, executável só por `service_role`, com `search_path = ''`, trava
  por contato normalizado e revokes explícitos.
- **R6.** Responder é só da operação: o gate de operador (aal2 no caminho da sessão; no painel,
  operador ativo conferido no servidor e reconferido no banco pelo id) vem antes de qualquer
  leitura de chamado, cada chamado é respondido uma vez e a resposta é registrada em
  `operator_actions`. Com conta, a resposta cria aviso `support_answered` no app e só gera
  e-mail na fila quando a conta tem endereço. Sem conta e com contato de e-mail, a resposta vai
  para a fila nesse endereço; com telefone, só a resposta fica gravada (a operação envia por
  fora) e o e-mail não é enfileirado. O payload da fila carrega `has_account`: com conta, o
  e-mail aponta para Meus chamados; sem conta, traz só a resposta e como pedir ajuda de novo pelo
  app. O aviso `support_answered` aponta para `/voce?opcao=ajuda` no app.
- **R7.** O painel (`/support-tickets`, "Pedidos de ajuda") lista os chamados com assunto,
  começo do texto, situação e data, e mostra abertos primeiro e mais antigos antes, paginando
  por cursor. O detalhe mostra o texto puro, o contato apenas de quem não tem conta, o campo de
  resposta com confirmação e, depois de responder, o estado respondido. Contato de telefone
  avisa que a resposta não sai sozinha. O painel não expõe CPF, Força nem OM.
- **R8.** Retenção: 90 dias depois de respondido, o chamado sem conta perde contato e texto, a
  resposta vira "Resposta apagada pelo prazo de guarda." e a linha de `public.outbox` daquela
  resposta sai junto; 180 dias sem resposta, o chamado sem conta aberto também perde contato e
  texto, sem virar respondido. A constraint de identidade e a de situação continuam coerentes. O
  painel mostra "Dados apagados pelo prazo de guarda" e não oferece responder o que foi limpo; o
  banco também recusa responder (`P0005`). O job diário do pg_cron executa a limpeza. Chamados
  de conta, e a exclusão de conta (que apaga os chamados da pessoa em cascata e na purga),
  continuam como antes.
- **R9.** A página pública `/ajuda` continua abrindo sem sessão: lista o conteúdo de ajuda e,
  com conta, os próprios chamados (texto e resposta, email nulo tratado). Os rótulos de assunto
  incluem os dois assuntos novos e os antigos. Ela não cria chamado.
- **R10.** No app, a Ajuda vive em `/voce?opcao=ajuda` e abre pelo endereço, pelo item do menu e
  pelo aviso `support_answered` (destino `/app/voce?opcao=ajuda`; o leitor de `?opcao=` aceita só
  valores conhecidos). Voltar e Esc fecham e limpam `opcao`. Visitante abre a Ajuda sem conta; as
  demais opções do Você continuam pedindo entrada. A folha "Falar com a gente" usa os cinco assuntos
  na ordem do protótipo, não pede contato com conta e pede sem conta, valida pelo contrato, foca o
  primeiro erro, bloqueia toque duplo e reaproveita a `chave` do mesmo conteúdo (muda quando o
  conteúdo muda). O rascunho segue o R11; o contato nunca é guardado. Sem internet a mensagem fica
  na tela e não promete fila automática.
  "Suas mensagens" lê `GET /api/app/ajuda` paginado por `depois`, com situação, data, texto e a
  resposta inteira, recarrega depois de enviar e só aparece com conta. As telas de login, CPF e erro
  da entrada oferecem "Preciso de ajuda" sob demanda, com o assunto "Não consigo entrar" marcado.
- **R11.** A folha lê a sessão que já está no cache, sem disparar busca nenhuma, e não é desmontada
  quando a tela de trás muda de estado. Ela trata três estados: com conta (inclusive entrada
  incompleta), visitante e desconhecida. Na desconhecida o contato é opcional e explicado como
  opcional; `contato-nao-permitido` reenvia uma única vez sem contato e com chave nova;
  `contato-obrigatorio` mostra o campo e leva o foco para ele (também para quem achava ter conta);
  um 401 continua não virando envio de visitante. O envio vive acima da folha: fechar durante o
  envio não cancela, sucesso com a folha fechada apaga o rascunho enviado e recarrega "Suas
  mensagens", e reabrir em curso mostra o botão ocupado até terminar. Na entrada incompleta, só
  `/voce?opcao=ajuda` abre no Você, para ler a resposta em "Suas mensagens", sem laço pela barra de
  abas nem pelo voltar; a descrição da folha nesse caso diz que a resposta aparece em "Suas
  mensagens". O rascunho de assunto e texto fica no aparelho só com conta, por conta, e é apagado ao
  sair; sem conta fica em memória enquanto o app está aberto, apagado ao entrar numa conta ou sair; as
  chaves `bivaque:ajuda:*` que não sejam da conta atual são removidas; o contato nunca é guardado.
  A resposta pronta sobre corrigir informação inclui "Se o botão não aparecer, use Falar com a
  gente", e as respostas sobre rascunho e o texto de sem internet valem também sem conta.
- **R12.** Na folha "Falar com a gente", o erro do assunto liga o grupo de rádios ao aviso por
  `aria-describedby` e `aria-invalid`; "Mensagem enviada" é anunciada em região `role="status"` e o
  foco vai para o botão Fechar; os títulos do acordeão de perguntas ficam em `h2`, sem pular do `h1`
  para o `h3`.

## Telas e estados

### Ajuda pública (`/ajuda`)

- **Mostra:** tópicos de ajuda, "Meus chamados" quando há sessão (assunto, estado, data, texto e
  resposta) e os atalhos de conta, uso e documentos legais.
- **Ações:** abrir atalhos e documentos legais; escrever para o e-mail de suporte.
- **Estados:** sem sessão só os tópicos e regras; com sessão, carregando, erro ao carregar
  chamados, lista vazia e lista com chamados.

### API do app (`POST/GET /api/app/ajuda`)

- **POST:** corpo JSON estrito `{ assunto, texto, contato?, chave }`, tamanho máximo de 16 kB e
  `content-type: application/json`. Com conta devolve 201 `{ id }`; sem conta devolve 202
  `{ ok: true }`. Recusas: 400 para corpo/contato inválido, contato com sessão, contato ausente
  sem sessão e CPF no texto; 401 para sessão inválida ou conflito de credencial; 403 para a
  porta do app (origem/cabeçalho); 429 para limite; 503 para limitador ou banco indisponível.
- **GET:** exige sessão e devolve `{ chamados, proximo }`; cada chamado traz `id`, `assunto`,
  `texto`, `situacao` (`aberto` ou `respondido`), `criadoEm`, `respondidoEm` e `resposta`. O
  cursor `depois` é `criadoEm|id` do último chamado da página (as duas colunas da ordenação);
  valor inválido é 400.

### Ajuda dentro do app (`/voce?opcao=ajuda`)

- **Mostra:** perguntas prontas com respostas conferidas no app de hoje, o bloco "Não achou sua
  resposta?" com "Falar com a gente" (ou "Continuar a mensagem" quando há rascunho) e, com conta,
  "Suas mensagens" com assunto, situação, data, texto e resposta inteira.
- **Ações:** abrir cada pergunta, abrir a folha de pedido, enviar, ver mais mensagens e, para
  visitante, entrar. Voltar e Esc fecham a Ajuda e limpam `opcao`. Com a entrada incompleta, a Ajuda
  abre por `/voce?opcao=ajuda` e o voltar/Esc leva ao passo da entrada, sem laço.
- **Estados:** carregando com esqueleto, vazio com próximo passo, erro com tentar de novo, sem
  conexão e sem permissão em Suas mensagens; envio em curso com toque duplo bloqueado.
- **Folha "Falar com a gente":** folha no celular e diálogo no computador; assuntos na ordem do
  protótipo, campo de texto com contador e o contato escondido com conta, obrigatório para visitante
  e opcional (marcado e explicado) na sessão desconhecida; erro por campo com foco no primeiro,
  frase própria para CPF no texto, telefone que parece CPF, contato inválido ou obrigatório, limite,
  sem sessão e indisponível; a folha não dispara leitura de sessão; `contato-obrigatorio` revela o
  campo e foca nele; `contato-nao-permitido` reenvia uma vez sem contato; sucesso anuncia "Mensagem
  enviada" e foca o Fechar; sem internet o texto fica na tela; fechar não cancela o envio e reabrir
  em curso mostra o botão ocupado.
- **Entrada:** login, CPF e as telas de erro da entrada têm "Preciso de ajuda" discreto, que abre a
  mesma folha com o assunto "Não consigo entrar" marcado sem perder o que já foi digitado; o código
  da Ajuda carrega sob demanda.

### Painel do operador (`/support-tickets`)

- **Mostra:** fila com assunto, começo do texto, situação, data e indicativo de conta; detalhe
  com pedido, contato (só sem conta), aviso de telefone, resposta registrada ou formulário de
  resposta com confirmação.
- **Ações:** abrir um chamado, voltar à fila, responder, avançar para a próxima página, voltar
  à primeira página.
- **Estados:** carregando, erro ao carregar fatal com tentar de novo, fila vazia, chamado não
  encontrado, respondendo, resposta registrada, chamado já respondido e erro de permissão.

## Critérios de aceite

- Com conta, o pedido grava com o e-mail da conta (ou nulo), devolve só o id (uuid) e aparece em
  Meus chamados; sem conta, exige contato válido, devolve só `ok`, grava sem `user_id` e não é
  lido por membro nenhum. Repetir a chave depois da resposta devolve só o mesmo id.
- Token ou cookie inválido no POST responde 401; visitante sem contato responde 400; contato
  com sessão responde 400; CPF no texto responde 400 com mensagem clara; CPF no contato (inclusive
  dentro do e-mail) responde 400 com "Escreva o telefone com o DDD entre parênteses."; e-mail com
  parte local acentuada responde 400; texto curto ou longo responde 400.
- Contato normalizado respeita 3 abertos e 5 por 24 h; a conta respeita 5 abertos e 10 por 24 h;
  o teto global respeita 200 por hora; o IP é contado antes do global e do contato; a mesma chave
  devolve o mesmo id para o mesmo dono e nunca revela linha de outro.
- A abertura sem conta só executa por `service_role`; `authenticated` não lê `contact` nem
  `request_key` e não vê linha sem conta. A tabela do limitador tem RLS forçada.
- Responder sem operador ou com operador aal1 é recusado antes de qualquer leitura; responder
  duas vezes é recusado; conta com e-mail recebe aviso no app e e-mail na fila com
  `has_account`; conta sem e-mail recebe só o aviso; contato de e-mail recebe e-mail na fila
  com `has_account` falso; contato de telefone não gera e-mail; a ação fica no registro da
  operação.
- A fila do painel mostra abertos primeiro e mais antigos antes, com cursor coerente, e o
  detalhe só mostra contato de quem não tem conta; CPF, Força e OM nunca aparecem.
- Noventa dias depois de respondido, o chamado sem conta perde contato, texto e teor da resposta
  (vira "Resposta apagada pelo prazo de guarda.") e a resposta não fica na fila; aberto há 180
  dias perde contato e texto sem virar respondido; chamado recente e chamado de conta ficam
  intactos. O painel mostra "Dados apagados pelo prazo de guarda", não oferece responder o que
  foi limpo e o banco recusa responder o limpo.
- O cursor de `GET /api/app/ajuda` usa `created_at` e `id` (linhas empatadas não se perdem).
- A página pública `/ajuda` continua abrindo sem sessão e mostra os rótulos novos.
- A Ajuda do app abre em `/voce?opcao=ajuda` pelo endereço, pelo item do menu e pelo aviso
  `support_answered`, inclusive para visitante; opção desconhecida não abre Ajuda; Voltar e Esc
  fecham e limpam `opcao`.
- Com conta o pedido não pede contato; sem conta pede; na sessão desconhecida o contato é opcional
  e explicado. A validação usa o contrato, foca o primeiro erro e o toque duplo manda um pedido só; a
  chave é reutilizada no mesmo conteúdo e trocada quando o conteúdo muda; 401 não vira envio de
  visitante; `contato-nao-permitido` reenvia uma vez sem contato com chave nova; `contato-obrigatorio`
  mostra o campo e o foco, inclusive para quem achava ter conta; telefone que parece CPF recebe
  "Escreva o telefone com o DDD entre parênteses." antes de chamar o servidor.
- O rascunho de assunto e texto sobrevive a fechar e abrir por conta, some ao sair e o contato nunca
  é persistido; sem conta fica só em memória, não grava no aparelho, some ao entrar numa conta ou
  sair, e as chaves `bivaque:ajuda:*` que não sejam da conta atual são removidas; sem internet a
  mensagem fica na tela sem fila e a resposta pronta e o texto offline valem também sem conta.
- Suas mensagens só aparece com conta, pagina por `depois`, mostra situação, data e resposta
  inteira, e recarrega depois de enviar, inclusive quando o envio termina com a folha fechada;
  reabrir com envio em curso mostra o botão ocupado até terminar.
- Login, CPF e telas de erro da entrada abrem a mesma folha com o assunto "Não consigo entrar"
  marcado e sem perder o formulário; a folha lê a sessão sem disparar busca e não é desmontada
  quando a tela de trás muda de estado. Com a entrada incompleta, `/voce?opcao=ajuda` é a única
  opção aberta no Você, mostra "Suas mensagens" e a descrição da folha diz que a resposta aparece
  ali; a barra de abas e o voltar/Esc não criam laço.
- Acessibilidade: o erro do assunto liga o grupo de rádios ao aviso (`aria-describedby`,
  `aria-invalid`), "Mensagem enviada" é anunciada e o foco vai para Fechar, e os títulos do acordeão
  ficam em `h2` sem pular nível; a resposta pronta sobre corrigir informação inclui a saída "Se o
  botão não aparecer, use Falar com a gente".

## Fora do escopo

- Anexos, número de protocolo, conversa dentro do chamado e envio automático por WhatsApp ou
  SMS para contato de telefone.
- Resposta automática ao visitante fora do e-mail; telefone é respondido pela operação por
  fora.
- Alterar o e-mail de suporte oficial (`NEXT_PUBLIC_SUPPORT_EMAIL`) ou o canal de e-mail.
