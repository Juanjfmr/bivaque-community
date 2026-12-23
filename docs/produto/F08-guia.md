---
jornada: F08
titulo: Guia da cidade
status: rascunho
conferido_em: 2026-12-23
---

# F08 — Guia da cidade

## Objetivo

Quem tem conta numa cidade consulta o Guia: busca referências úteis (escolas,
hospitais, transportadoras e despachantes), filtra por categoria, lê o verbete
com contato que funciona, salva o que quer guardar e sugere um lugar novo ou uma
atualização quando algo está errado. Sugerir não publica: a curadoria do Bivaque
analisa antes.

## Regras

- **R1.** O Guia é de membro: a guarda da tela usa a mesma porta de Negócios. O
  visitante sem conta não vê o Guia (aparece o convite para entrar) e a API
  recusa sem sessão; a cidade vem da sessão no servidor, nunca do pedido.
- **R2.** O dado do Guia (lista, verbete, sugestões e salvos) é cacheado por
  conta (`escopoDaConta`). Trocar de conta limpa o cache; resposta de uma conta
  não é lida pela outra.
- **R3.** Cada tela tem estado próprio para carregando (esqueleto), vazio com
  próximo passo, erro com tentar de novo, sem conexão e sem permissão. Falha de
  leitura nunca aparece como lista vazia; 503 aparece como serviço indisponível.
- **R4.** A lista pede ao servidor com `q` (até 80 caracteres) e `categoria`
  (só as quatro conhecidas), pelo cursor (`depois`). Página seguinte que falha
  mantém os itens e oferece tentar de novo; lista vazia com filtro oferece
  limpar o filtro e perguntar às famílias pelo fluxo de pergunta existente;
  lista vazia sem filtro oferece sugerir um lugar. Nenhuma contagem de total é
  inventada.
- **R5.** Busca e categoria moram no endereço (`?q=` e `?categoria=`). Abrir um
  link com `q` ou `categoria` válidos abre a mesma consulta; valor acima do
  limite ou categoria desconhecida abre sem aquele filtro. Digitar demais não
  gera pedido inválido; resposta antiga não age na tela atual; toque duplo não
  duplica envio nem gravação.
- **R6.** No computador (62,5 rem ou mais) a lista fica numa coluna e o verbete
  abre ao lado, com a mesma `useDisposicao` e os mesmos nomes do celular. O item
  aberto fica marcado com `aria-current`; as setas trocam de referência com o
  foco na linha; Esc fecha o verbete; os filtros valem nas duas colunas.
- **R7.** O verbete mostra nome, categoria em português (os rótulos da busca e
  da curadoria: Colégio, Hospital, Transportadora, Despachante), descrição,
  telefone que liga e site que só abre em http/https, em outra aba com
  `noopener noreferrer`. Nada de contato quebrado vira botão.
- **R8.** Referência de outra cidade ou inexistente tem estado próprio com volta
  ao Guia; quando a referência de outra cidade está salva, o estado oferece
  "Remover dos salvos". Salvar só aparece quando a referência é da cidade da
  sessão (`podeSalvar`); sugerir atualização só quando há artigo publicado
  (`podeSugerir`).
- **R9.** Salvar é otimista: muda na hora em lista, verbete e Salvos, grava uma
  vez por conta e referência, reverte em recusa com aviso e oferece Desfazer;
  gravação de resposta antiga não altera o cache de outra conta.
- **R10.** "Minhas sugestões" só aparece quando a pessoa já sugeriu algo para
  aquela referência e mostra o estado e a decisão que o servidor devolve, sem
  redigitar o vocabulário do banco.
- **R11.** Sugerir um lugar e sugerir atualização validam no cliente as mesmas
  réguas do servidor, mostram o erro ao lado do campo, preservam o texto em
  falha de rede, bloqueiam os campos enquanto enviam, ignoram toque duplo e só
  limpam depois da confirmação; em todo sucesso a confirmação limpa o rascunho e
  "Minhas sugestões" é relida. A confirmação diz que o Bivaque vai analisar, sem
  prometer prazo, e é anunciada a leitor de tela.
- **R12.** Os formulários moram no endereço (`?sugerir=1` e `?sugestao=1`, este
  só abre com `podeSugerir`): o Voltar do sistema fecha o formulário antes de
  sair da tela, e o rascunho em memória por conta e referência não é apagado ao
  fechar; fechar durante o envio não perde a confirmação; sucesso limpa.
- **R13.** Referências do Guia salvas entram na tela Salvos existente, com os
  mesmos estados da seção; vazio oferece "Ver o Guia".
- **R14.** Entrar no Guia: entrada discreta "Guia da cidade" no Explorar, depois
  dos negócios, no celular e na coluna direita do computador, com a descrição
  "Colégios, hospitais, transportadoras e despachantes", sem contagem nem
  leitura nova de API; opção "Guia da cidade" em Você, bloco do Guia na Busca
  (com o mesmo resultado que abre o verbete) e aviso que traz `/app/guia/<id>`
  vira link para o verbete; aviso sem id segue sem link. O Criar do computador
  não muda.
- **R15.** Voltar: o verbete aberto da lista volta pelo histórico quando o filtro
  não mudou e direto para a lista com os filtros atuais quando mudou ou no link
  direto; a linha de origem recebe o foco ao fechar. A pergunta feita pelo Guia
  volta ao Guia. `/guide` e `/app/guia` continuam encaminhando para as telas novas.

## Telas e estados

### Guia da cidade (`/guia`)

- **Mostra:** título, cidade quando a resposta traz, busca, chips "Todas" e as
  quatro categorias com rótulo em português, lista de referências e "Sugerir um
  lugar"; no computador o painel ao lado pede para escolher uma referência.
- **Ações:** buscar, ligar/desligar categoria, limpar filtros, abrir referência,
  ver mais (próxima página do cursor), sugerir um lugar.
- **Estados:** carregando com esqueleto; vazio com filtro (limpar filtro e
  perguntar aos vizinhos); vazio sem filtro (sugerir um lugar); erro com tentar
  de novo; sem conexão com aviso próprio; sem permissão pela guarda da aba;
  erro na página seguinte mantém os itens.

### Referência (`/guia/$id`)

- **Mostra:** voltar, nome, categoria, descrição, contato (telefone e site),
  salvar quando pode, sugerir atualização quando pode, "Minhas sugestões" quando
  existem.
- **Ações:** voltar ao Guia, salvar/remover dos salvos, ligar, abrir site em
  outra aba, sugerir atualização, tentar de novo ao reler.
- **Estados:** carregando; referência inexistente (com voltar ao Guia);
  referência de outra cidade (estado próprio com voltar ao Guia e, quando está
  salva, remover dos salvos); erro de leitura; sem conexão; aviso ao reler
  mantendo a referência na tela.

### Sugerir um lugar e Sugerir atualização

- **Mostra:** folha com campos do lugar (nome, categoria, o que é útil saber,
  site, telefone) ou da atualização (o que precisa mudar, onde está a
  informação), confirmação que diz que o Bivaque vai analisar.
- **Ações:** enviar sugestão, sugerir outro lugar/outra sugestão, fechar.
- **Estados:** erro ao lado do campo, envio em curso sem duplicar, erro de
  rede/limite/servidor preservando o texto, confirmação sem prazo.

### Salvos

- **Mostra:** seção "Guia" com as referências salvas.
- **Estados:** carregando, vazio com "Ver o Guia", erro e sem conexão como as
  demais seções.

## Critérios de aceite

- Provar que visitante não vê o Guia (guarda) e que conta abre lista e verbete.
- Provar que os chips e os rótulos das quatro categorias aparecem em português e
  que o filtro entra no endereço (`q` e `categoria`), com link inválido abrindo
  sem aquele filtro.
- Provar vazio com filtro (limpar filtro e perguntar às famílias) e vazio sem
  filtro (sugerir um lugar), bem como falha de leitura e sem conexão distintos do
  vazio.
- Provar verbete inexistente e de outra cidade com estado próprio e volta ao
  Guia; site fora de http/https não vira link; telefone vira ligação.
- Provar salvar otimista com reversão e aviso, cache por conta e gravação só
  para a mesma conta; Salvos mostra a seção do Guia e o vazio com saída.
- Provar formulários: erro por campo, texto mantido em falha de rede, sem envio
  duplo, confirmação "o Bivaque vai analisar" sem prazo, rascunho preservado ao
  fechar pelo Voltar do sistema.
- Provar destino do aviso do Guia com id (vira link do verbete) e sem id (sem
  link), e a opção "Guia da cidade" em Você; o Criar do computador não muda.
- Provar em 375, 768, 1366 e 1920, e a 200% em 375, sem corte de texto: lista,
  filtros, verbete, folhas e Salvos.

## Fora do escopo

- Editar ou publicar referências no app: a curadoria do Bivaque decide.
- Blocos de evento e grupo no Explorar e na Busca continuam desligados até suas
  telas existirem.
- O `?locality=` do guia antigo não é lido: o app lista a cidade da sessão.
