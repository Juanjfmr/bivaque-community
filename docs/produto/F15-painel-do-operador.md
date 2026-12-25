---
jornada: F15
titulo: Painel do operador
status: rascunho
conferido_em: 2026-12-25
---

# F15 — Painel do operador

## Objetivo

Quem opera o Bivaque vê, no celular, o que está esperando, decide cada caso na mesma tela e
consulta, suspende ou reativa uma conta sem digitar identificador.

## Regras

- **R1.** Só abre para operador ativo com segundo fator (aal2). Sem isso, nenhuma tela lê dado;
  quem não é operador vai para o app. Cada ação reconfere no servidor e no banco.
- **R2.** A fila é única (`operator_queue`): documento, verificação com falha, pedido de ajuda,
  denúncia, sugestão de negócio, pedido sobre negócio, sugestão e correção do Guia. Relato de
  segurança vem primeiro; depois o que tem prazo (denúncia 24 h, ajuda 48 h, documento até o
  arquivo vencer), do mais curto; depois o resto, do mais antigo. Falhas temporárias de verificação
  ficam numa faixa própria, por último e recolhida. A fila tem páginas de 100: nada fica de fora.
- O painel não refaz a verificação: a ação antiga não consultava o Portal e podia recusar a pessoa.
- **R3.** O caso decidido continua abrindo: mostra o aviso do que foi gravado, o que ainda existe e
  o registro das ações. "Não encontrei" só quando não há dado nem registro.
- **R4.** O documento enviado abre por endereço assinado de 60 segundos, e a abertura fica no
  registro. A foto de sugestão de negócio segue a mesma validade.
- **R5.** A ficha de membro tem lista fechada: sem CPF, documento, Força, OM, posto, CEP,
  coordenadas ou conversa. Cada busca e cada abertura de ficha são registradas.
- **R6.** Suspender e reativar partem da ficha ou do caso de denúncia, com motivo; o prazo da
  suspensão é de 1 a 365 dias.
- **R7.** Item novo na fila enfileira um aviso por e-mail sem dado pessoal para
  `OPERATOR_NOTICE_EMAIL`. Falha temporária de verificação **não** gera aviso: só aparece na fila.

## Telas e estados

### Fila (`/painel`)

- **Mostra:** tipo, título, começo do texto, prazo ou tempo de espera, marca de relato de
  segurança e, recolhidos, as falhas temporárias, os cadastros em análise (sem documento) e os
  resolvidos, com quem decidiu. Cartão sem nome mostra a data do cadastro.
- **Ações:** abrir um caso, atualizar, ver mais, rever um caso decidido.
- **Estados:** vazio, carregando, erro com tentar de novo (nunca fila vazia) e sem permissão.

### Caso (`/painel/<tipo>/<id>`)

- **Mostra:** dados do caso, documento ou foto, avisos, ligação para a ficha e registro das ações.
- **Ações:** documento (aprovar com categoria, recusar, recusar o cadastro, descartar arquivo
  pendente); verificação (recusar o cadastro; com documento pendente, o endereço leva ao documento); ajuda (responder); denúncia
  (manter, ocultar ou remover, suspender o autor); sugestão de negócio (corrigir e publicar,
  recusar); pedido sobre negócio (remover ficha, verificar, encerrar); Guia (publicar, recusar).
- **Estados:** aberto, registrando, gravado, resolvido, erro ao gravar, erro ao carregar, caso
  inexistente.

### Membros (`/painel/membros`)

- **Mostra:** busca por nome (3 letras ou mais) ou e-mail exato e, sem busca, a lista das contas
  suspensas. Até 20 resultados, quem começa pelo termo primeiro, com aviso quando há mais.
- **Estados:** vazio, carregando, erro e sem permissão.

### Ficha (`/painel/membros/<id>`)

- **Mostra:** entrada, cidade, verificação, passo do cadastro, denúncias, conteúdo publicado,
  família, suspensão, pedido de exclusão, chamados e denúncias ligados à conta (tipo, situação e
  data, sem texto) e histórico.
- **Ações:** abrir a verificação, suspender, reativar.
- **Estados:** carregando, conta não encontrada, erro e sem permissão.

### Endereços antigos

`/admissions`, `/reports`, `/support-tickets`, `/business-suggestions`, `/business-requests`,
`/guide-queue`, `/suspensions`, `/operator-actions` e `/arrivals` redirecionam para o painel; os
com identificador levam ao caso correspondente.

## Critérios de aceite

- Sem operador ou com aal1, nenhuma tela do painel lê dado.
- A fila vazia e a falha de leitura são telas diferentes.
- Depois de decidir, a tela mostra o aviso e o registro, sem "não encontrado".
- Quando a gravação falha, o texto digitado continua no campo.
- Com mais de 100 falhas temporárias, um documento pendente continua na primeira página.
- A ficha suspende e reativa sem campo de identificador e não mostra CPF, Força nem OM.

## Fora do escopo

- Volume de chegadas por cidade e transformar resposta em item do Guia: saíram por falta de uso.
  As funções continuam no banco.
