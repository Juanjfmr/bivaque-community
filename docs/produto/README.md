# Produto

Uma especificação por jornada: o que o produto faz, as regras, as telas com seus estados e o
que o teste precisa provar. A interface, os testes e os agentes seguem este texto. Quando o
comportamento muda, a especificação muda no mesmo PR.

## Formato

- Um arquivo por jornada, como `F01-entrada.md`, copiado do [`MODELO.md`](MODELO.md).
- Seções obrigatórias: Objetivo, Regras, Telas e estados, Critérios de aceite e Fora do escopo.
- Cada regra é numerada (R1, R2...) e dá para provar com teste. Privacidade e acesso vêm
  primeiro.
- Tela sem os estados vazio, carregando, erro e sem permissão está incompleta.
- `status: rascunho` até o dono conferir; depois, `vigente`.
- Regra que veio de uma ADR antiga cita o nome dela na própria linha. O texto antigo fica no
  commit `2ccb81e`.

## Jornadas

| Jornada | Especificação | Status |
|---|---|---|
| F01 Entrada e onboarding | [Entrada e cidade](F01-entrada.md) | rascunho |
| F02 Início e busca | [Explorar e busca](F02-explorar.md) | rascunho |
| F03 Criar | — | a escrever |
| F04 Comunidade e grupos | [Comunidade e perguntas](F04-comunidade.md) | rascunho |
| F05 Eventos | — | a escrever |
| F06 Mercado e moradia | [Desapegos](F06-desapegos.md) | rascunho |
| F07 Negócios e serviços | [Diretório](F07-negocios.md) | rascunho |
| F08 Guia | [Guia da cidade](F08-guia.md) | rascunho |
| F09 Conversas e avisos | [Conversas e avisos](F09-conversas-e-avisos.md) | rascunho |
| F10 Você, família e conta | [Você, família e conta](F10-voce.md) | rascunho |
| F11 Ajuda | [Ajuda](F11-ajuda.md) | rascunho |
| F12 Minha Mudança | [Minha Mudança](F12-mudanca.md) | rascunho |
| F13 Clubes militares (fora do lançamento) | [Clubes militares](F13-clubes.md) | rascunho |
| F14 Bivaque Vilas (v3, fora do lançamento) | [Bivaque Vilas](F14-vilas.md) | rascunho |
| F15 Painel do operador | [Painel do operador](F15-painel-do-operador.md) | rascunho |

A confirmação de nível 2 (documento aprovado ou e-mail funcional confirmado por quem já tem CPF verificado) é necessária para anunciar, iniciar conversas, enviar mensagens, fazer pedido a negócio, convidar familiares, criar grupos, editar seus dados e regras, fixar publicação, aprovar pedidos e promover moderadores. Também é necessária para fotos em publicações e anúncios, criar ou editar página de negócio, catálogo e fotos, e assumir uma ficha. Saída, transferência, exclusão, recusa, remoção, rebaixamento e desafixar continuam livres; contas de prestador podem gerenciar seus negócios. Na aprovação do documento, o operador escolhe militar da ativa, veterano ou pensionista militar; civil é recusado e dependente é orientado ao convite da família. O endereço exato de anúncios é acessível ao dono e a pessoas de nível 2 autorizadas a ver o anúncio.

Em eventos, o nível 1 lista e abre encontros e confirma presença; perguntar a quem organiza abre conversa e é do nível 2; o nível 2 cria e edita eventos. Evento de grupo ou comunidade só é criado por quem participa. O local exato (`events.venue`) fica com quem organiza e com o nível 2; cancelar ou concluir o próprio evento é livre. Conta suspensa não convida familiar, não abre conversa nem confirma e-mail funcional.

Familiares com acesso por convite herdam a confirmação de quem convidou e não enviam documento próprio. Se o documento de uma pessoa já verificada for recusado, o acesso atual permanece e ela pode enviar outro documento.

## Estudos para a v2

Não são especificação e não valem para o lançamento.

- [Catálogo de ferramentas para prestadores](v2/catalogo-ferramentas-prestadores.md)
