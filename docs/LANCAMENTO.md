# Lançamento do Bivaque — o que é "pronto"

Escrito em 02/11/2026, a pedido do dono: "Não aceitarei trabalho pela metade." Este arquivo é a
única definição de pronto do lançamento. O [backlog](BACKLOG.md) acompanha as pendências; os ADRs dizem como cada
coisa funciona; nada fora daqui entra no lançamento sem uma linha nova aqui, com data e motivo.

## Mudanças de escopo

- 04/11/2026, decisão do dono: a notificação push no celular entra no lançamento (F09 e app de
  loja). Motivo: sem push a pessoa não volta ao app. O token do aparelho é dado pessoal; o desenho
  passa por ADR por delegação antes do código (card LAN-PUSH).
- 14/11/2026, decisão do dono: o lançamento sai **apenas com o tema claro**. O tema escuro fica
  fora do escopo do lançamento (o código pode permanecer dormente, gated por `data-tema="escuro"`).
  Motivo: foco do dono; reduz a superfície de prova visual. Os critérios que citavam "dois temas"
  passam a valer só para o claro.

- 23/12/2026, decisão do dono: o lançamento sai **sem eventos (F05) e sem grupos (parte do F04)**;
  os dois ficam para depois. As perguntas da cidade continuam no F04. Motivo: não há tela deles no
  protótipo aprovado. Onde os critérios abaixo citam grupos ou eventos (F01, F02, F03 e
  desempenho), eles não valem para este lançamento.

## O que é "lançado"

Uma pessoa de qualquer cidade do Brasil instala ou abre o Bivaque, entra, tem o vínculo militar
verificado, escolhe a cidade e usa as dez jornadas abaixo com dados reais, no celular e no
computador, no tema claro, sem erro e sem tela de mentira. O app de loja (Android e iOS) está
pronto para envio. Publicar e enviar às lojas são atos do dono.

## Quando uma jornada está pronta

Todos os itens, sem exceção:

1. **Inteira.** Entrada, ação, gravação, retorno visível, acompanhamento e o caminho de falha
   principal funcionam no app integrado, com dados reais do banco local.
2. **Interface clara e consistente.** A tela segue o Design System Bivaque (fonte única da aparência), com
   hierarquia, legibilidade e comportamento adequados à jornada.
3. **Provada.** E2E em 375, 768 e 1440 px, no tema claro (o escuro saiu do escopo em 14/11); teste de banco com caso positivo e
   negativo em toda permissão; gate completo verde na revisão integrada.
4. **Segura e privada.** Rotas no contrato do ADR do app (§5), RLS forçada, nada de CPF cru, payload
   do Portal ou dado proibido gravado; `security-auditor` sem CRITICAL/HIGH nos lotes R3.
5. **Acessível.** Teclado, leitor de tela, contraste AA, alvos de 44 px, movimento reduzido.

## As jornadas

| # | Jornada | Entra no lançamento | Fica fora |
|---|---|---|---|
| F01 | Entrada e onboarding | Google, Apple e código por e-mail sem senha (ADR de 01/11); aceite; CPF e verificação pelo Portal com caminho de revisão; cidade e momento; sugestão de grupos; boas-vindas; convite familiar; recuperação e retomada | Pergunta de relação antes do CPF |
| F02 | Início e busca | Início da cidade, busca em perguntas, grupos, anúncios, negócios e guia, com resultados que levam ao conteúdo | Ranking por IA |
| F03 | Criar | Pergunta, publicação em grupo com foto, evento e anúncio, com rascunho, revisão e erro | Tipos novos de conteúdo |
| F04 | Comunidade e grupos | Perguntas da cidade e "Também perguntar à cidade"; grupos com entrada, pedido e motivo; publicação, comentário e resposta encadeada; "Útil", salvar, seguir, fixar, ocultar; resposta que resolveu; denúncia e conduta | Enquete, "Útil" que ordena |
| F05 | Eventos | Agenda da cidade, detalhe, presença e cancelamento, pedido de informação, criar e editar | Ingresso pago |
| F06 | Mercado e moradia | Desapegos e imóveis com filtros, detalhe, interesse que abre conversa; criar, revisar e gerenciar anúncio; endereço exato ou aproximado por escolha | Checkout e pagamento (BLOCK-ASAAS) |
| F07 | Negócios e serviços | Categorias, ficha do negócio, pedido e acompanhamento, ficha própria e convite de prestador | Alcance pago, Bivaque Mais |
| F08 | Guia | Busca e categorias, leitura, salvar, sugerir atualização | Curadoria por IA |
| F09 | Conversas e avisos | Caixa, conversa contextual, resposta; avisos no app, por e-mail e por push no celular, com destino certo; preferências por canal | Presença e confirmação de leitura |
| F10 | Você, família e conta | Perfil e edição (com Força e OM exibidas só no perfil se o dono ligar), família (convite e saída), privacidade, bloqueados, ocultados, salvos, apagar conta | — |

## O que vale para o app inteiro

- **Operação (OP).** O painel do operador continua no `apps/web` (ferramenta interna, fora do
  app do membro) e fecha pelos mesmos critérios 1 a 5, nestes ciclos: fila de verificação manual
  (documento → decisão → aviso ao membro → descarte); denúncia (conteúdo → decisão → efeito →
  aviso a quem denunciou, sem revelar a ação); suspensão (aplicar → efeito no app → encerrar). Fecha
  na fase 4, depois do F04 (fase 3), que gera as denúncias. E-mail transacional pelo domínio do Bivaque;
  registro de erros sem dado pessoal.
- **Desempenho.** Lighthouse em modo celular, com a emulação e a rede padrão dele (Slow 4G, CPU
  4x), cache vazio, contra o build de produção e a stack local com seed: LCP ≤ 2,5 s e TBT ≤ 200 ms
  na mediana de três execuções em Início, grupo, Mercado e conversa. Nenhuma lista sem paginação.
- **Legal.** Termos, Política de Privacidade e Código de Conduta no app, na versão revisada pelo
  advogado (pacote em `docs/legal/`).
- **App de loja.** Capacitor sobre o mesmo build: login Google pelo navegador do sistema, Apple
  nativo, sessão ao reabrir, foto pela câmera, links profundos, notificação push que abre o destino
  certo. "Pronto para envio" é: projeto
  Android e iOS no repositório; build de release do Android (AAB) e do iOS (arquivo do Xcode, num
  executor macOS do CI) gerados pelo CI sem a assinatura de produção; os seis itens provados no
  emulador Android e no simulador iOS. Com isso o pacote está pronto para envio. Assinar com as
  chaves das lojas, preencher as fichas e enviar vêm depois, como atos do dono; se algum dos seis
  itens só puder ser provado com uma conta ou chave do dono (por exemplo, o Apple Sign In real),
  ele fica "bloqueado pelo dono" e o pacote não está pronto até essa prova.

## Ordem

| Fase | O quê | Fecha com |
|---|---|---|
| 0 | Instruções sem ruído; deploy separado do merge; linha do `apps/app` integrada na main | main com o app, CI verde, nada publicado |
| 1 | Aparência pelo Design System Bivaque | telas-modelo alinhadas ao Design System no tema claro |
| 2 | F01 ligado ao banco (ADR de entrada aceito por delegação) | F01 pronto pelos cinco critérios |
| 3 | F04 ligado, com o redesenho da Comunidade (RED-003) provado | F04 pronto |
| 4 | F02, F03, F09 e F10; operação (OP) | cada uma pronta |
| 5 | F06, F07, F05 e F08 | cada uma pronta |
| 6 | Varredura: rotas sem dono | nenhuma rota de membro no `apps/web` servindo tela; só a página inicial pública, servidor e painel do operador |
| 7 | App de loja e prova final: e2e completo, segurança, desempenho, acessibilidade, ensaio de deploy | relatório final e lista de ratificação |

## Marcos com o dono

O dono é chamado só nestes pontos, com tudo pronto para olhar no celular:

1. Fim da fase 1 — o app com a aparência do Design System.
2. Fim da fase 3 — entrada e comunidade de verdade, num ensaio publicado se o dono quiser.
3. Fim da fase 7 — o lançamento inteiro e a [lista de ratificação](decisions/RATIFICACAO.md).

## Atos que só o dono pode fazer

- [ ] Autorizar a publicação somente com as telas novas prontas. Não criar `producao` a partir da `main` atual: `/app` está em reconstrução e substituiria o site atual.
- [ ] Na Vercel, conferir se a Production Branch é `producao`.
- [ ] Publicar o commit aprovado: push em `producao` dispara `.github/workflows/deploy-migrations.yml` (também há disparo manual). A branch foi apagada em 01/12/2026; o site atual é o commit `e0c9a06fd` de 30/11, no histórico da `main`. O `vercel.json` desliga o deploy automático da `main`.
- [ ] Contas e chaves de produção: Google OAuth, Apple Sign In, serviço de push do Google (FCM) e chave de
      push da Apple (APNs), domínio de e-mail (Resend), chave do
      Portal da Transparência no ambiente de produção, Apple Developer e Google Play.
- [ ] Revisão do advogado nos textos legais.
- [ ] Teste no celular nos marcos.
- [ ] Ratificar as decisões R3 tomadas por delegação.
- [ ] Enviar às lojas.
