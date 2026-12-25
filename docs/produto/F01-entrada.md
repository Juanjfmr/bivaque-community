---
jornada: F01
titulo: Entrada e cidade
status: rascunho
conferido_em: 2026-12-25
---

# F01 — Entrada e cidade

## Objetivo

Famílias militares criam uma conta, confirmam o vínculo e chegam ao Bivaque da sua cidade. Antes da conta, a pessoa diz a cidade e o que precisa; o que ela pediu aparece depois de entrar.

## Regras

- **R1.** A conta nasce por código no e-mail ou pelo Google. O CPF só confirma o vínculo depois da autenticação e do aceite dos documentos.
- **R2.** O CPF é conferido no servidor. O formulário limpa o campo após a consulta. O número não entra no endereço, cache, rascunho, armazenamento ou log. O vínculo aceito pelo CPF é militar federal da ativa, veterano (reserva ou reformado) ou pensionista militar.
- **R3.** A unidade militar, a Força, o posto e a vila militar de outra pessoa não aparecem na entrada.
- **R4.** Quem começa responde cidade, o que precisa e se já mora lá, vê o que a conta mostra e escolhe como participar; depois vêm conta, aceite, CPF ou documento e nome. O que já foi respondido não é perguntado de novo. O fluxo familiar segue conta, aceite, Chave Familiar e nome, com a cidade herdada de quem convidou. “Já tenho conta” vai direto ao e-mail ou Google. O nome é a última tela e conclui a entrada.
- **R5.** O servidor decide a retomada da entrada autenticada (ADR-20261102-progresso-da-entrada). Rascunhos em grupos seguem para a conclusão pelo servidor.
- **R6.** Cidade e destino vêm do catálogo nacional por UF e nome. O campo de texto completa capitais e cidades com guarnição; as outras se escolhem pelo estado. Chegando exige data de chegada. Saindo exige data e outra cidade de destino. Morando dispensa data e destino.
- **R7.** O retorno aceito pelo app acompanha a entrada, incluindo autenticação por provedor, e o servidor filtra com a mesma lista. Aceita só endereço interno da lista fechada: telas do app, caminhos e subrotas reais do painel do operador e grupo, comparados segmento a segmento (sem prefixo solto). Host, `//`, barra invertida, controle, credencial e caminho codificado são recusados. Destino fora do app é do Next: no navegador troca a página inteira com `replace`; no aparelho o painel não abre e cai no início do app. O retorno não dá acesso ao painel (o painel continua decidindo quem é operador) e não devolve quem já tem sessão à entrada em ciclo. No aparelho, um retorno do provedor sem código ou com erro preserva a tentativa de entrada em curso até ela vencer.
- **R8.** A análise do documento continua mesmo se a consulta do CPF se encerrar. Um documento pendente segue na fila do operador. Se a situação do documento estiver indisponível, a entrada oferece “Tentar de novo” e a consulta de negócios continua disponível.
- **R9.** Ao trocar de conta, os formulários da entrada recomeçam com os dados da conta atual.
- **R10.** As respostas de antes da conta (cidade, pedido, momento, datas, destino e forma de participar) ficam só na aba, em forma fechada: CPF, e-mail, código e chave nunca entram. Depois do aceite elas vão uma vez para o rascunho do servidor, que continua decidindo o passo. Ao terminar, o app abre no que a pessoa pediu, salvo se houver retorno pedido na URL, e as respostas são apagadas; sair ou entrar com outra conta também apaga. Sem conta, o servidor não lê negócio nenhum: a tela da resposta não mostra número, nome nem exemplo.
- **R11.** O e-mail institucional só recebe o código da conta. Ele não substitui o CPF nem muda o nível de acesso na entrada.

## Telas e estados

### Abertura e conta

- **Mostra:** cena da vila que clareia a cada passo, as perguntas com barra de quatro passos, o que a conta mostra, as formas de participar e o acesso por e-mail ou Google.
- **Ações:** começar, dizer que já tem conta, escolher a cidade, escolher ou escrever o pedido, seguir com “Só quero olhar”, voltar, enviar, colar ou reenviar o código e trocar o e-mail. O sexto número confere o código sem botão.
- **Estados:** catálogo indisponível, envio em andamento, e-mail vazio ou inválido, e-mail institucional que não termina em .mil.br, código inválido ou vencido, limite de tentativas, provedor indisponível e sem conexão.

### Aceite e vínculo

- **Mostra:** Política de Privacidade, Termo de Uso, Código de Conduta e a opção de vínculo militar ou familiar.
- **Ações:** aceitar os documentos, confirmar o CPF, enviar documento, digitar uma chave ou pedir pelo WhatsApp.
- **Estados:** consulta em andamento, CPF inválido, vínculo não encontrado, Portal indisponível, documento em análise, falha ao consultar a situação do vínculo com nova tentativa, convite inválido ou vencido, sem sessão e sem conexão.

### Cidade, momento e nome

- **Mostra:** só o que falta entre cidade, momento da mudança com os campos aplicáveis e nome ou apelido, com o cartão de como a pessoa aparece.
- **Ações:** buscar, escolher, voltar e finalizar.
- **Estados:** catálogo carregando, busca vazia, falha com nova tentativa, recusa do servidor e confirmação da entrada.

## Critérios de aceite

- Retomar os dois caminhos após recarregar e concluir rascunhos na etapa antiga de grupos.
- Confirmar que CPF inválido nunca vai à rede e que o válido só vai no corpo da requisição.
- Verificar as mensagens de código, vínculo, chave e conclusão. Recusas do servidor deixam a entrada recuperável.
- Preservar a volta ao destino da entrada no e-mail e no Google. Focar o título a cada etapa e associar o erro ao campo.
- Voltar ao painel depois de entrar, cada caminho e subrota com query: positivo para a lista aceita, negativo para externo, `//`, barra invertida, prefixo parecido, codificado e no aparelho nativo (cai no início do app). Quem já tem sessão não operador sai do painel para o app, sem ciclo.

- Responder antes da conta e não ver as mesmas perguntas depois; terminar abrindo no pedido. Conferir que o armazenamento da aba não tem CPF, e-mail, código ou chave, e que as respostas de uma conta não servem a outra.

## Fora do escopo

- Negócios para quem não tem conta (espera o parecer legal), bairro ou CEP na entrada, aviso de cidade ainda não aberta, Apple, e-mail institucional no lugar do CPF, grupos durante a entrada e personalização após a entrada.
