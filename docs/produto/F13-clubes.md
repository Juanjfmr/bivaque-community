---
jornada: F13
titulo: Clubes militares
status: rascunho
conferido_em: 2026-12-23
---

# F13 — Clubes militares

> **Fora do lançamento.** O dono aprovou o design da área do sócio em 23/12/2026 e pediu para
> guardá-lo para implementação futura. Nada daqui entra no app antes de uma linha nova em
> [LANCAMENTO](../LANCAMENTO.md). As telas aprovadas e o código do protótipo estão em
> [clubes](clubes/README.md).

## Objetivo

Quem é sócio de um clube militar reserva espaços, convida pessoas, vê a agenda e mostra a
carteirinha pelo Bivaque, sem ligar para a secretaria. Quem ainda não é sócio pede a entrada.

Os números de R6 a R9 e R15 são os do protótipo. Falta conferi-los com um clube de verdade; na
implementação, cada clube deve poder ter os seus.

## Regras

- **R1.** Ser sócio de um clube, a categoria e o número são dados privados: só a própria pessoa e a
  secretaria daquele clube leem. Outro membro nunca vê esses dados, nem Força ou OM deduzida do
  clube (BLOCK-AFFILIATION).
- **R2.** Horário ocupado aparece só como ocupado, sem dizer de quem é.
- **R3.** Jogo aberto mostra quantas pessoas faltam, nunca nomes, nem o de quem abriu.
- **R4.** A área do clube é do nível 2. Quem está no nível 1 vê o convite para confirmar.
- **R5.** Com a associação vencida, a pessoa vê tudo, mas não reserva, não convida, não entra em
  jogo, evento ou aula e não pede na cantina. A tela oferece a renovação.
- **R6.** Reserva: até 30 dias antes, 2 por semana e 4 futuras, dentro da lotação do espaço. Quadras
  aceitam horas seguidas; churrasqueira, quiosque e salão têm faixas fixas e esperam a confirmação
  do clube.
- **R7.** O servidor confere horário, vaga e limite no momento de gravar. Duas pessoas no mesmo
  horário: só uma consegue, e a outra recebe o motivo.
- **R8.** A pessoa cancela a reserva até 12 horas antes; depois, fala com o clube. Os convites da
  reserva caem junto. Desfazer confere as regras de novo.
- **R9.** Convites por mês: militar da ativa e veterano 10, pensionista 6, associado civil 4,
  temporário 2. Conta o mês da visita, até 6 por reserva. Cancelar devolve o convite.
- **R10.** O código do convite e o da carteirinha são sorteados e não dizem nada sobre a pessoa.
  Código de carteirinha vencida não abre a entrada, e gerar outro invalida o anterior.
- **R11.** Evento e aula respeitam as vagas. Aula confere a idade; turma cheia leva à lista de espera.
- **R12.** Menor de idade não tem conta: entra com o titular. Só o clube inclui ou tira alguém da
  família.
- **R13.** Quem aprova a entrada, a renovação e a categoria é o clube. Ele recebe o nome e a
  categoria, nada mais do perfil.
- **R14.** Sem internet, ação que disputa vaga é recusada com aviso. Só a mensagem ao clube espera
  na fila.
- **R15.** O pedido da cantina é pago no balcão. A mensalidade só aparece como paga depois de o clube
  confirmar; copiar o código Pix não a quita.
- **R16.** Reserva e reformado aparecem como "Veterano". Na tela, a relação com o clube se chama
  "associação".

## Telas e estados

O clube tem menu próprio: Início, Reservar, Agenda, Carteirinha e Mais. Voltar de qualquer aba cai
no Início do clube; voltar do Início sai dele.

Valem para todas as telas:

- **Carregando:** esqueleto no formato da tela. O protótipo não o desenhou.
- **Erro:** "Não carregou", com Tentar de novo.
- **Sem permissão:** R4 para o nível 1 e R5 para a associação vencida.

### Entrada pelo Bivaque

- **Mostra:** cartão "Meu clube" no Explorar, para sócio ativo, e uma linha em Você.
- **Ações:** abrir o clube; com mais de um, escolher qual.
- **Estados:** sem clube, não há cartão e Você mostra "Entrar em um clube"; pedido em análise.

### Início

- **Mostra:** cena do clube com o próximo horário livre de cada lugar, próximo compromisso, atalhos,
  espaços, jogos com vaga, próximo evento e avisos novos.
- **Ações:** abrir um lugar, convidar, ver detalhes, trocar de clube.
- **Estados:** vazio sugere o horário livre mais próximo; associação vencida; renovação em análise;
  pedido da cantina pronto.

### Reservar

- **Mostra:** espaços com foto e próximo horário; em cada um, dias, horários e número de pessoas;
  revisão e confirmação; Minhas reservas.
- **Ações:** reservar, repetir, cancelar com Desfazer, convidar, abrir o jogo a outros sócios.
- **Estados:** vazio em Minhas reservas; dia cheio riscado; horário ocupado; confirmada, esperando o
  clube e cancelada; limite atingido com o motivo.

### Convidar

- **Mostra:** convites que restam no mês, novo convite para uma ou várias pessoas, código QR.
- **Ações:** criar, enviar, cancelar com Desfazer.
- **Estados:** vazio; cota do mês esgotada; nome em branco.

### Agenda

- **Mostra:** eventos, jogos e aulas.
- **Ações:** dizer quem da família vai, entrar no jogo ou sair, inscrever e cancelar.
- **Estados:** vazio; lotado; lista de espera; idade fora da turma.

### Carteirinha

- **Mostra:** clube, nome, categoria, número, validade e código QR.
- **Ações:** gerar outro código, renovar.
- **Estados:** ativa e vencida, com o código apagado.

### Mais

- **Mostra:** convites, cardápio, reservas, mensalidade, avisos, família e associação, falar com o
  clube.
- **Ações:** pedir na cantina, copiar o código da mensalidade, pedir renovação, mandar mensagem com
  foto e acompanhar pelo protocolo.
- **Estados:** vazio em mensagens; pedido em preparo e pronto; mensalidade aberta, esperando e paga;
  mensagem na fila, esperando e respondida.

### Entrar em um clube

- **Mostra:** busca por nome ou cidade e a escolha da categoria.
- **Ações:** enviar e retirar o pedido.
- **Estados:** nada encontrado; em análise; aprovado.

## Critérios de aceite

- Provar no banco que outro membro, visitante e a secretaria de outro clube não leem associação,
  categoria, convites, reservas nem mensagens de ninguém, e que a própria pessoa lê os seus.
- Provar que duas reservas simultâneas do mesmo horário gravam uma só, e o mesmo na última vaga de
  jogo, evento e aula.
- Provar cada limite de R6, R8 e R9 com o caso aceito e o recusado, também ao desfazer.
- Provar que nenhuma resposta da API de horários e jogos traz nome, foto ou identificador de outro
  sócio.
- Provar que associação vencida e nível 1 são recusados pelo servidor, não só pela tela.
- Provar que código vencido, cancelado ou trocado é recusado.
- Provar as telas em 375, 768 e 1440 px e com texto a 200%.

## Fora do escopo

- Gestão do clube, portaria e painel do Bivaque para clubes: o dono escolheu começar pelo sócio. Sem
  a gestão ninguém aprova pedidos, então ela vem antes de abrir a clubes reais.
- Hospedagem e fila de espera por horário ocupado: não foram desenhadas.
- Aviso do clube no sino do Bivaque: não foi desenhado.
- Pagamento dentro do app: depende da decisão sobre cobrança.
- Telas de computador: o protótipo só cobre o celular.
