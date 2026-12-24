---
jornada: F14
titulo: Bivaque Vilas
status: rascunho
conferido_em: 2026-12-24
---

# F14 — Bivaque Vilas

> **É da v3, fora do lançamento.** O dono definiu isso em 24/12/2026 e pediu para guardar o
> protótipo da área do morador. Nada daqui entra no app antes de uma linha nova em
> [LANCAMENTO](../LANCAMENTO.md). As telas e o código do protótipo estão em
> [vilas](vilas/README.md).

## Objetivo

Quem mora em uma vila militar libera visitas, acompanha encomendas, lê avisos, vota, reserva espaços
e fala com a administração pelo Bivaque, sem outro aplicativo. Quem ainda não entrou pede com o
código da administração.

Os números de R7, R10 e R11 são os do protótipo e foram inventados. Falta conferi-los com uma vila de
verdade; na implementação, cada vila deve poder ter os seus.

## Regras

- **R1.** A vila é um espaço fechado. Quem não mora nela não vê nada da área, nem no perfil, na busca
  ou na Comunidade, e não fica sabendo quem mora ali (BLOCK-AFFILIATION).
- **R2.** O app nunca mostra uma lista de vilas. A pessoa entra com o código que a administração
  entrega e o número da casa. A resposta a um código errado não confirma se a vila existe.
- **R3.** Quem aprova a entrada é a administração da vila. Ela recebe o nome e a casa, nada mais do
  perfil.
- **R4.** A área é do nível 2. Quem está no nível 1 não vê o cartão da vila.
- **R5.** Visitas, encomendas, reservas, pedidos, placas, animais e família são da casa. Leem só quem
  mora nela, a portaria (o que precisa para a entrada e a retirada) e a administração (reservas e
  pedidos). Outra casa nunca lê.
- **R6.** Os códigos de entrada e de retirada são sorteados e não dizem nada sobre a pessoa nem a
  casa. Código cancelado, pausado, usado ou fora do dia é recusado.
- **R7.** A entrada vale para um dia, até 60 dias à frente, com horário opcional. A saída precisa ser
  depois da chegada.
- **R8.** Quem entra sempre tem os dias da semana marcados, pelo menos um. A casa pausa ou tira a
  pessoa quando quiser, e o código para de valer na hora.
- **R9.** Quem está parado na portaria sem código espera a resposta da casa: liberar ou recusar. A
  recusa pede confirmação, e as duas ficam no histórico da casa.
- **R10.** Um voto por casa, que dá para trocar enquanto a votação está aberta. O voto é secreto,
  inclusive para a administração. Durante a votação aparece só quantas casas votaram; o resultado
  aparece quando ela termina.
- **R11.** Reserva: até 21 dias antes e 3 futuras por casa, em faixas fixas de horário. O salão espera
  a administração confirmar; churrasqueira, quiosque e quadra confirmam na hora.
- **R12.** O servidor confere horário e limite no momento de gravar. Duas casas no mesmo horário: só
  uma consegue, e a outra recebe o motivo. Desfazer um cancelamento confere as regras de novo.
- **R13.** Horário ocupado aparece só como ocupado, sem dizer de quem é.
- **R14.** Aviso importante pode pedir confirmação de leitura. A administração vê quais casas
  confirmaram.
- **R15.** Outra pessoa retira a encomenda com o mesmo código, se a casa autorizar. Só entra na
  escolha gente adulta da família ou da lista de quem entra sempre.
- **R16.** Menor de idade não tem conta: aparece na casa de quem responde por ele.
- **R17.** Sem internet, a ação que depende da portaria, da votação ou de vaga é recusada com aviso.
  Só o pedido à administração espera na fila.

## Telas e estados

A vila tem menu próprio: Início, Visitas, Encomendas, Avisos e Mais. Voltar do Início sai dela.

Valem para todas as telas:

- **Carregando:** esqueleto no formato da tela. O protótipo não o desenhou.
- **Erro:** "Não carregou", com Tentar de novo.
- **Sem permissão:** "Só para quem mora na vila", com o caminho para entrar.

### Entrada pelo Bivaque

- **Mostra:** cartão da vila no Explorar, para quem mora nela, e uma linha em Você. Com alguém na
  portaria, o cartão muda e diz quem é.
- **Ações:** abrir a vila; quem não mora em uma abre "Entrar na minha vila".
- **Estados:** sem vila, não há cartão; pedido em análise.

### Início

- **Mostra:** maquete da vila com etiquetas (quadra e salão com o próximo horário livre, portaria e
  sua casa), quem está na portaria ou a próxima visita, atalhos, encomendas, votação aberta, avisos e
  espaços.
- **Ações:** liberar ou recusar quem chegou, liberar entrada, abrir cada lugar.
- **Estados:** vazio convida a liberar uma entrada; alguém na portaria; sua casa já votou.

### Visitas

- **Mostra:** quem vem, quem entra sempre e o histórico; em cada entrada, o código QR.
- **Ações:** liberar para um dia ou toda semana, enviar o código, cancelar com Desfazer, pausar, tirar
  da lista, liberar de novo.
- **Estados:** vazio; nome em branco; nenhum dia marcado; entrou, recusada, cancelada e não veio.

### Encomendas

- **Mostra:** o que espera na portaria, com lugar e código de retirada, e o que já foi retirado.
- **Ações:** autorizar outra pessoa, enviar o código, falar com a administração.
- **Estados:** vazio; esperando; retirada, com quem retirou e quando.

### Avisos e votações

- **Mostra:** avisos com data e destaque; votações abertas e terminadas.
- **Ações:** confirmar leitura, votar e trocar o voto.
- **Estados:** novo; confirme que leu; leitura confirmada; votação aberta, votada e terminada. O
  protótipo não desenhou a lista vazia.

### Reservar

- **Mostra:** espaços com foto e próximo horário; dia, horário, revisão e confirmação; Minhas
  reservas.
- **Ações:** reservar, liberar convidados, cancelar com Desfazer.
- **Estados:** vazio em Minhas reservas; dia cheio riscado; horário ocupado; confirmada, esperando a
  administração e cancelada; limite atingido com o motivo.

### Mais

- **Mostra:** reservar, minha casa (família, carros e animais), pedidos à administração, minhas
  reservas, votações, regras e documentos, telefones de emergência.
- **Ações:** abrir pedido com foto e acompanhar pelo protocolo, incluir e tirar carro ou animal.
- **Estados:** vazio em pedidos; na fila, recebido, em andamento e resolvido.

### Entrar na minha vila

- **Mostra:** código da vila e número da casa.
- **Ações:** enviar e retirar o pedido.
- **Estados:** campo inválido; em análise; aprovado. O protótipo não desenhou o pedido recusado.

## Critérios de aceite

- Provar no banco que visitante, membro de fora, morador de outra vila e morador de outra casa não
  leem visitas, encomendas, reservas, pedidos nem dados da casa, e que a própria casa lê os seus.
- Provar que perfil, busca e Comunidade não revelam que alguém mora em uma vila.
- Provar que código errado e vila inexistente recebem a mesma resposta, com limite de tentativas.
- Provar que duas reservas simultâneas do mesmo horário gravam uma só.
- Provar cada limite de R7 e R11 com o caso aceito e o recusado, também ao desfazer.
- Provar que dois moradores da mesma casa somam um voto, que voto depois do prazo é recusado e que
  nenhuma resposta da API liga a casa à opção escolhida nem antecipa o resultado.
- Provar que código cancelado, pausado, usado ou fora do dia é recusado na portaria.
- Provar que nível 1 é recusado pelo servidor, não só pela tela.
- Provar as telas em 375, 768 e 1440 px e com texto a 200%.

## Fora do escopo

- Portaria e administração: o dono escolheu começar pelo morador. Sem a portaria o código não vale na
  entrada, e sem a administração ninguém aprova moradores. As duas vêm antes de abrir a vilas reais.
- Taxa da vila e cobrança: não foram desenhadas.
- Aviso de chegada no sino e na notificação do celular, e o que acontece se a casa não responder.
- Uso pelos outros adultos da casa, cada um no próprio celular.
- Telas de computador: o protótipo só cobre o celular.
