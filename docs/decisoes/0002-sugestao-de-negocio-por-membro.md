---
id: 0002
titulo: Sugestão de negócio por membro, com revisão do operador
status: aceita
data: 2026-12-22
aceita_em: 2026-12-23
substituida_por:
---

# 0002 — Sugestão de negócio por membro, com revisão do operador

## Contexto

O protótipo tem "Sugerir novo negócio": nome, categoria, bairro, contato e foto opcional (só no segundo nível de verificação), com "A gente confere e avisa". O BACKLOG registra INDICAR-NEGOCIO (decisão de 21/11: membro indica, operador aprova; depende de LAN-F07). O contato é dado de terceiro. A lista de quem pediu para não aparecer é `private.cold_start_suppressed_phones`: só hashes de telefone (migrations 20261203123000 e 20261204000000, formato E.164 desde 20261204100000). O ADR-20261203-fichas-de-negocio-nao-reivindicadas está substituído; vale a emenda de cold-start do ADR-20261130.

Em 17/12/2026 o dono concordou em afrouxar a regra, pedindo ADR aceito antes do código.

## Decisão

- Membro ativo sugere negócio da própria cidade. A sugestão vai para uma fila separada de `provider_profiles`, com RLS habilitada e forçada, sem leitura por outros membros. O autor acompanha o estado, sem receber o telefone de volta.
- Telefone obrigatório, normalizado por `private.phone_e164`, lido só pelo operador até a publicação.
- Foto opcional: passa por `sanitize-image`, fica em armazenamento privado e o operador a vê por URL assinada curta.
- Só o operador publica, por função auditada. A ficha nasce sem dono, com alcance `free` na cidade, origem nova `member_suggestion`, telefone público e "Assumir ou remover". O autor não aparece.
- **Lista de oposição:** conferida no envio e de novo na publicação, sob a mesma trava da carga e da remoção. Telefone na lista não é publicado.
- **Duplicatas:** telefone igual a ficha ativa ou a sugestão pendente é barrado; nome parecido no mesmo bairro é só alerta ao operador. A resposta ao membro é a mesma para aceito para análise, duplicado ou suprimido.
- Recusada ou publicada, a sugestão perde telefone e foto. Pendente há mais de 90 dias é apagada. Limite de 5 por dia por família.
- A mesma migration inclui `member_suggestion` no CHECK de `listing_source` e nas funções que hoje filtram só `seed_*`. Sem isso, "remover" não apaga a ficha sugerida nem grava a oposição.

## Alternativas

1. **Fila com revisão do operador (recomendada, a decisão acima).** Nada de terceiro fica visível antes de alguém conferir.
2. **Publicar na hora, com "Assumir ou remover"**, como na carga inicial. Menos trabalho para o operador, mas um membro publicaria telefone de qualquer pessoa na cidade.
3. **Gravar em `provider_profiles` como pendente.** Uma tabela só, mas mistura pendente e publicado em policies, busca, índice único de telefone e denúncia; um filtro esquecido vaza o contato.
4. **Só o operador cadastra, a partir de pedido fora do app.** Sem código novo de dados, mas sem a tela do protótipo e sem rastro do andamento.

## Consequências

- Realiza o INDICAR-NEGOCIO, sem mudar a regra "membro indica, operador aprova"; acrescenta telefone, foto, oposição e retenção.
- Não substitui ADR aceito. Acrescenta à emenda de cold-start uma segunda origem de ficha sem dono.
- O operador ganha uma fila e uma tela no painel; a F07 ganha a jornada de sugerir.
- A oposição é só por telefone: quem pediu para sair volta se sugerirem outro número. O operador é a única barreira.
- A base legal para publicar contato de terceiro depende de parecer do dono; este texto não a afirma.
- Ficam fora: "Incluir meu negócio" pelo próprio dono e sugestão para cidade de destino.
