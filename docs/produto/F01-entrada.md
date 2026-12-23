---
jornada: F01
titulo: Entrada e cidade
status: rascunho
conferido_em: 2026-12-23
---

# F01 — Entrada e cidade

## Objetivo

Famílias militares criam uma conta, confirmam o vínculo e chegam ao Bivaque da sua cidade. Sem conta, a pessoa pode consultar negócios sem ver telefone ou iniciar contato.

## Regras

- **R1.** A conta nasce por código no e-mail ou pelo Google. O CPF só confirma o vínculo depois da autenticação e do aceite dos documentos.
- **R2.** O CPF é conferido no servidor. O formulário limpa o campo após a consulta. O número não entra no endereço, cache, rascunho, armazenamento ou log.
- **R3.** A unidade militar, a Força, o posto e a vila militar de outra pessoa não aparecem na entrada.
- **R4.** O fluxo militar segue abertura, conta, aceite, CPF ou documento, cidade, nome, momento e pronto. O fluxo familiar segue conta, aceite, Chave Familiar e nome, com a cidade herdada de quem convidou.
- **R5.** O servidor decide a retomada da entrada autenticada (ADR-20261102-progresso-da-entrada). Rascunhos em grupos seguem para a conclusão pelo servidor.
- **R6.** Cidade e destino vêm do catálogo nacional por UF e nome. Chegando exige data de chegada. Saindo exige data e outra cidade de destino. Morando dispensa data e destino.
- **R7.** O retorno aceito pelo app acompanha a entrada, incluindo autenticação por provedor. Destinos externos são recusados. No aparelho, um retorno do provedor sem código ou com erro preserva a tentativa de entrada em curso até ela vencer.
- **R8.** A análise do documento continua mesmo se a consulta do CPF se encerrar. Um documento pendente segue na fila do operador. Se a situação do documento estiver indisponível, a entrada oferece “Tentar de novo” e a consulta de negócios continua disponível.
- **R9.** Ao trocar de conta, os formulários da entrada recomeçam com os dados da conta atual.

## Telas e estados

### Abertura e conta

- **Mostra:** cena da vila, acesso por e-mail ou Google e consulta pública de negócios.
- **Ações:** enviar, colar ou reenviar o código e trocar o e-mail.
- **Estados:** envio em andamento, e-mail vazio ou inválido, código inválido ou vencido, limite de tentativas, provedor indisponível e sem conexão.

### Aceite e vínculo

- **Mostra:** Política de Privacidade, Termo de Uso, Código de Conduta e a opção de vínculo militar ou familiar.
- **Ações:** aceitar os documentos, confirmar o CPF, enviar documento, digitar uma chave ou pedir pelo WhatsApp.
- **Estados:** consulta em andamento, CPF inválido, vínculo não encontrado, Portal indisponível, documento em análise, falha ao consultar a situação do vínculo com nova tentativa, convite inválido ou vencido, sem sessão e sem conexão.

### Cidade, nome e momento

- **Mostra:** UF, busca no catálogo, nome ou apelido e o momento da mudança com os campos aplicáveis.
- **Ações:** buscar, escolher, voltar e finalizar.
- **Estados:** catálogo carregando, busca vazia, falha com nova tentativa, recusa do servidor e confirmação da entrada.

## Critérios de aceite

- Retomar os dois caminhos após recarregar e concluir rascunhos na etapa antiga de grupos.
- Confirmar que CPF inválido nunca vai à rede e que o válido só vai no corpo da requisição.
- Verificar as mensagens de código, vínculo, chave e conclusão. Recusas do servidor deixam a entrada recuperável.
- Preservar a volta ao destino da entrada no e-mail e no Google. Focar o título a cada etapa e associar o erro ao campo.

## Fora do escopo

- Bairro no rascunho, Apple, e-mail institucional, grupos durante a entrada e personalização após a entrada.
