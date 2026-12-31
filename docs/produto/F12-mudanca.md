---
jornada: F12
titulo: Minha Mudança
status: rascunho
conferido_em: 2026-12-23
---

# F12 — Minha Mudança

## Objetivo

Quem está chegando numa cidade do Bivaque vê uma lista nacional única — a
mesma em qualquer cidade, com o nome da cidade da sessão no título — com o mês
previsto da chegada, os passos por fase e o que resolve cada passo na cidade
real. O que foi marcado, dispensado e o mês ficam no servidor e acompanham a
pessoa entre celular e computador.

## Regras

- **R1.** O estado da Minha Mudança é dado pessoal: a tabela `moving_plans`
  tem uma linha por `profile_id` (chave primária com exclusão em cascata), RLS
  habilitada e forçada, e só a própria pessoa lê e grava. Anon não lê nem
  grava; grants são mínimos por coluna; o membro não grava `profile_id` de
  outro. O mês e os passos nunca aparecem a outro membro, nem em rota nem em
  função pública. A purga da conta apaga a linha da pessoa.
- **R2.** O banco valida `month` como `MM/AAAA` (mesmo formato de
  `listings.moving_month`) e as listas `done` e `dismissed` com até 40 itens,
  cada item em `^[a-z0-9-]{1,40}$` e sem repetição.
- **R3.** Marcar, desmarcar, dispensar e restaurar é uma operação atômica por
  passo (`moving_plan_set_step`, idempotente): duas abas ou aparelhos em
  paralelo nunca apagam a marca um do outro. Trocar (ou tirar) o mês é outra
  operação (`moving_plan_set_month`). Conta suspensa ou com exclusão pedida não
  grava.
- **R4.** O mês aceito vai de 1 ano atrás a 2 anos à frente, contado no fuso de
  Brasília. Mês fora do formato ou da janela é recusado com 400. No mês atual a
  tela diz "Você chega este mês" (não "Você já chegou") e os prazos dos passos
  contam a partir de hoje; mês anterior diz "Você já chegou".
- **R5.** `GET /api/app/mudanca` devolve `{ mes, feitos, dispensados }` da
  sessão. Sem plano gravado, `mes` vem da data de chegada declarada na entrada
  (só mês e ano), quando cair na janela aceita de 1 ano atrás a 2 anos à frente;
  fora dela vira `null`. Plano gravado com mês nulo devolve `mes: null`. Ler
  nunca grava.
- **R6.** `PATCH /api/app/mudanca` é estrito: ou `{ mes: "MM/AAAA" | null }`, ou
  `{ passo, estado: "feito" | "a-fazer" | "dispensado" }`, nunca os dois juntos
  nem campo sobrando. Usa o mesmo resolvedor de sessão, Origin e CSRF das rotas
  vizinhas; responde 200 com o estado relido, 400 para corpo/valor inválido, 401
  sem sessão, 403 para origem/cabeçalho/conta vetada, 429 para o limite de 40
  itens e 503 sem eco do banco.
- **R7.** O conteúdo é nacional: a lista é uma só, para qualquer cidade, com o
  nome da cidade da sessão no título ("Mudança para <cidade>"), sem "Manaus"
  fixo e sem conversas de exemplo do protótipo. São os 9 passos de g1, em ordem
  por dias, nas fases do protótipo. Os textos ficam em módulo próprio carregado
  sob demanda, com identificadores estáveis (letras minúsculas, números e
  hífen). "Dá para fazer agora" substitui o antigo "Já devia ter feito",
  inclusive no celular.
- **R8.** `/mudanca` tem a mesma guarda das telas de membro: visitante vê o
  convite para entrar e a entrada incompleta volta ao passo; a exceção
  `?opcao=ajuda` vale só para `/voce`, não para `/mudanca`. Não cria aba nova:
  abre pelo cartão Minha Mudança do Explorar e por uma opção "Minha mudança" no
  Você. O cartão do Explorar não cita data nem contagem: mostra "Minha Mudança"
  e chama para a lista. O JS inicial continua dentro de 122.880 bytes gzip, com
  a tela sob demanda.
- **R9.** Celular: tela com Voltar, título com os dias que faltam, progresso,
  mês, "Pôr na agenda", passos por fase e um passo aberto por vez com o que o
  resolve. Computador: lista ao lado do passo aberto, `?passo=` na URL, setas
  trocam o passo (com o foco na linha da lista), Esc fecha o detalhe, sem
  formulário com mudança sendo descartado, e o item aberto fica marcado com
  `aria-current`. Abrir o primeiro passo empilha; trocar de passo (seta ou
  toque) substitui; fechar, Voltar e Esc usam o histórico quando o passo foi
  aberto de dentro e substituem quando veio por link direto, sem empilhar
  `/mudanca` nem entrar em ciclo. De Você → Mudança → passo → outro passo →
  fechar → Voltar chega em Você. Recarregar funciona.
- **R10.** O que resolve o passo são negócios reais da cidade pela categoria
  que `GET /api/app/negocios` aceita, só quando há resultado: nome, contato que a
  ficha permite (ligar ou WhatsApp como na ficha) e abrir a página. Sem
  resultado, nada é inventado. Para quem mora na vila, o da vila vem primeiro (F07
  R27). "Ver todos" abre a aba Negócios com
  `?categoria=`. "Perguntar às famílias" abre o fluxo de perguntar com o texto
  sugerido (`{lugar}` vira o bairro da própria pessoa ou "casa"), sem apagar um
  rascunho que a pessoa já tenha: só troca o rascunho vazio ou uma sugestão nossa
  ainda não editada (texto vazio e título igual a uma sugestão, com qualquer
  bairro ou "casa"); o que a pessoa escreveu nunca é trocado.
- **R11.** "Não preciso" tira o passo da lista com aviso e Desfazer. Existe um
  caminho para rever os passos dispensados e restaurá-los. Com todos os passos
  dispensados, a tela mostra um estado próprio com o caminho de volta.
- **R12.** Marcar é otimista com volta em caso de falha e mensagem clara; sem
  conexão, diz que não salvou. Toques rápidos em passos diferentes não se
  perdem: as escritas são enfileiradas e cada operação é atômica no banco. Trocar
  o mês também é otimista com volta e aviso. Antes de cada envio e de cada
  gravação no cache a fila confere que a conta ainda é a mesma; nada da conta
  anterior é enviado na sessão seguinte. Na mesma conta, falha que chega depois
  de a pessoa sair da tela ainda avisa.
- **R13.** "Pôr na agenda" oferece o `.ics` RFC 5545 do protótipo (linhas de até
  75 octetos, UID estável sem `.local`) e "Copiar as datas". Sem mês salvo, o
  botão pede o mês antes (abre a folha do mês) em vez de inventar datas. Passos
  com data já passada não entram no `.ics` nem nas datas copiadas. No navegador
  baixa o arquivo; no aparelho nativo, onde o download não funciona, oferece só
  copiar (não há plugin de compartilhar no app). Recusa da área de transferência
  mostra o texto das datas selecionável na própria tela.
- **R14.** Enquanto as telas de evento, grupo e verbete do guia não existirem no
  roteador, Explorar e Busca não mostram esses blocos nem pedem que a pessoa
  toque neles; a remoção fica num ponto só, fácil de religar. Um teste falha se
  um destino interno (`ir`, caminho do catálogo ou `href` literal) não existir
  no roteador, salvo bloco explicitamente escondido naquele ponto.

- **R15.** O passo da semana chega como aviso (F09 R14): vale o passo aberto com data a até 7
  dias de hoje, um por semana, com a preferência "Lembretes" ligada. Sem mês, não há aviso; fazer
  ou dispensar o passo e trocar o mês dão o aviso por lido. Títulos e dias dos passos moram em
  `packages/contracts/src/mudanca.ts`, a fonte da tela e do aviso.

## Telas e estados

### Minha Mudança (`/mudanca`)

- **Mostra:** no celular, Voltar, título com a cidade, os dias que faltam (ou
  "Você chega este mês" / "Você já chegou" / "Quando você chega?"), progresso e
  contagem de feitos,
  botão do mês ("Informar o mês" / "Mudar o mês"), "Pôr na agenda", "Ver passos
  dispensados" quando houver, passos por fase ("Antes de chegar", "Na primeira
  semana", "No primeiro mês") com checkbox e um aberto por vez; o aberto mostra
  descrição, etiqueta de quando, o que resolve e "Não preciso". No computador a
  lista fica à esquerda e o passo aberto à direita (`Painel`/`Lado`), com
  `?passo=` na URL; sem passo aberto, a área ao lado mostra "Escolha um passo".
- **Ações:** voltar; marcar/desmarcar passo; abrir/fechar passo (celular e
  computador); "Não preciso" com Desfazer; rever e restaurar dispensados; abrir
  a folha de mês e salvar ou "Tirar a data"; abrir "Pôr na agenda", baixar o
  `.ics` (navegador), copiar as datas; abrir a página do negócio, ligar/abrir o
  contato que a ficha permite, "Ver todos" em Negócios com a categoria,
  "Perguntar às famílias".
- **Estados:** carregando com esqueleto; erro de leitura com "Tentar de novo";
  sem conexão com aviso próprio da leitura; sem permissão pela guarda (convite
  para visitante, passo da entrada para entrada incompleta); falha ao salvar um
  passo ou o mês reverte e avisa (sem conexão diz que não salvou); cidade sem
  negócio da categoria não mostra negócio; lista sem passos ativos (todos
  dispensados) tem estado próprio com volta aos dispensados.

### Folha do mês

- **Mostra:** título "Quando você chega?", descrição, seletor de ano (setas) e
  grade de meses; meses fora da janela ficam desabilitados; ao trocar o ano, a
  escolha que sai da janela é limpa e salvar não fica disponível para um mês
  fora do intervalo; botão de salvar com o mês escolhido e "Tirar a data" quando
  há mês.
- **Ações:** trocar ano, escolher mês, salvar, tirar a data, fechar.
- **Estados:** sem mês escolhido ou fora da janela o salvar fica desabilitado;
  salvar fecha a folha e avisa; falha reverte e avisa.

### Passos dispensados

- **Mostra:** folha com os passos que saíram da lista e a ação de restaurar
  cada um; vazia quando todos voltaram.
- **Ações:** restaurar um passo; fechar.
- **Estados:** lista cheia ou vazia com frase própria.

### Pôr na agenda

- **Mostra:** região aberta pelo botão (com mês salvo) com "Baixar para a
  agenda" (só no navegador), "Copiar as datas" e a lista das datas de cada passo
  ativo a partir de hoje, por extenso; sem data futura, mostra o aviso de que não
  há datas. Sem mês salvo, o botão "Pôr na agenda" abre a folha do mês.
- **Ações:** baixar `.ics` (sem mês não gera; sem passos com data passada),
  copiar as datas.
- **Estados:** cópia bem-sucedida avisa; recusa mostra as datas selecionáveis
  na tela; falha ao baixar avisa.

## Critérios de aceite

- Provar no banco, em contêiner local descartável, RLS habilitada e forçada,
  leitura/escrita só do dono, outro membro sem leitura nem escrita (inclusive
  tentar gravar `profile_id` alheio), anon sem acesso, dono marcando, desmarcando,
  dispensando e restaurando com idempotência, troca de mês separada (formato e
  janela de 1 ano atrás a 2 anos à frente), limite de 40 itens, check de padrão
  e repetição, corrida de dois passos em duas conexões sem perder marca, conta
  suspensa vetada e a purga apagando a linha.
- Provar na rota: 401 sem sessão, 403 para Origin fora da lista ou cabeçalho
  ausente, PATCH estrito recusando corpo inválido/misturado/campo sobrando,
  GET sem plano usando a chegada declarada (só mês e ano) e virando `null`
  quando o mês herdado está fora da janela, GET nunca gravando, mês fora da
  janela recusado e erros do banco traduzidos sem eco.
- Provar na guarda que `?opcao=ajuda` abre para visitante/entrada só em
  `/voce`, não em `/mudanca`; e no Explorar que o cartão Minha Mudança não cita
  data nem contagem.
- Provar na lógica pura que são 9 passos em ordem por dias com identificadores
  estáveis, sem "Manaus" nem conversas de exemplo; "Dá para fazer agora" no
  lugar de "Já devia ter feito"; no mês atual "Você chega este mês" e prazos a
  partir de hoje; fases cobrindo todos; dias, mês por extenso, escolha fora da
  janela depois de trocar o ano e janela; estado otimista com volta só do passo
  que falhou; `.ics` com linhas de até 75 octetos e UID sem `.local`; sem mês
  não inventa datas e passo com data passada fica fora; pergunta sugerida com
  bairro ou "casa" trocando só sugestão não editada; navegação que não empilha
  `/mudanca`; envio preso à conta que falha e avisa mesmo fora da tela.
- Provar no roteador que todo destino interno existe; os blocos de evento,
  grupo e guia ficam escondidos no ponto único enquanto a tela não existe.
- Provar em 375, 1024, 1366 e 1920, normal e texto a 200%, com API simulada:
  marcar, desfazer, dispensar, falha do servidor reverte e avisa, trocar mês,
  copiar datas (inclusive recusa com texto visível), voltar, setas e Esc no
  computador; no celular o passo abre um por vez; no computador a lista fica ao
  lado com `?passo=` e `aria-current`.
- O JS inicial do build fica dentro de 122.880 bytes gzip.

## Fora do escopo

- Compartilhar o `.ics` pelo menu nativo do aparelho: não há plugin de
  compartilhar no app; no nativo fica só copiar as datas.
- Alterar o mês previsto pela tela de desapego ou pela web antiga: a Minha
  Mudança tem a própria tabela e as próprias operações.
- Telas de evento, grupo e verbete do guia: pertencem às suas próprias jornadas;
  até existirem, os blocos correspondentes ficam escondidos em Explorar e Busca.
- Lembrete por e-mail e lembrete na agenda do aparelho sem a pessoa pedir.
