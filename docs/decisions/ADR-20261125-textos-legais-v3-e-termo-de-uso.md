# ADR-20261125-textos-legais-v3-e-termo-de-uso

Status: Aceito por delegação — aguarda ratificação

Situação hoje: Vigente; o dono ratificou especificamente a decisão 7A sobre CPF, e a ratificação integral segue pendente.

Data: 25/11/2026

## Contexto

Os textos e o aceite precisavam refletir as finalidades, o tratamento de dados e os três documentos legais. O dono decidiu os itens 1C, 2A, 3A, 4A, 5A, 6 e 7B em 25/11; depois ratificou 7A para CPF. O aceite da entrada é o consentimento para a consulta de elegibilidade (3A).

## Decisão

1. `docs/legal/PRIVACIDADE.md` sobe para a **Versão 3 · 25 de novembro de 2026**: bases legais por
   finalidade (LGPD, art. 7º), papel de operador dos provedores (art. 5º, VIII), transferência
   internacional pelas cláusulas-padrão ou termos equivalentes de cada provedor (art. 33;
   Resolução CD/ANPD nº 19/2024), CPF declarado como não retido em nenhuma forma, prazo de 3 dias
   úteis para comunicação de incidente enquadrado (Resolução CD/ANPD nº 15/2024), direitos do
   titular completos (arts. 18 e 19), seção de crianças e adolescentes (maiores de 18) e canal
   bivaque.suporte@gmail.com.
2. `docs/legal/TERMOS_DE_USO.md` é criado (**Versão 1 · 25 de novembro de 2026**): serviço em alpha,
   conta e elegibilidade, conduta com remissão ao Código, licença de conteúdo limitada ao
   funcionamento do serviço, anúncios e prestadores sem garantia do Bivaque sobre negócios entre
   membros, pagamentos só com nova versão, responsabilidade na extensão da lei (inclusive Marco
   Civil), relação de consumo com foro do domicílio do usuário (CDC).
3. `docs/legal/CODIGO_DE_CONDUTA.md` sobe para a **Versão 3**: mesma data, citação do Estatuto dos
   Militares (Lei nº 6.880/1980) na regra de política partidária e canal
   bivaque.suporte@gmail.com para revisão de decisão.
4. `CONSENT_VERSION` e `CODE_OF_CONDUCT_VERSION` sobem de 2 para 3
   (`packages/domain/src/consent.ts`, fonte única): as mudanças são materiais e todo membro aceita
   de novo na entrada. A linha de aceite continua gravando política e conduta; o Termo de Uso viaja
   no mesmo evento de aceite (v3), porque os três documentos versionam juntos. Coluna própria de
   versão do Termo foi considerada e rejeitada: exigiria migration e mudança nas RPCs sem ganho
   operacional enquanto os documentos sobem juntos.
5. A frase de aceite passa a citar os três documentos, com o link "Termo de Uso" apontando para a
   nova página `/termos-de-uso` (web) em vez de `/ajuda`, e a data unificada 25/11/2026. As frases
   da tela "Antes de começar" passam a dizer a verdade da política: o CPF é usado só na consulta ao
   Portal e não fica guardado; apagar a conta remove os dados conforme a política.
6. O canal do controlador muda para bivaque.suporte@gmail.com nos textos legais. O endereço real em
   código segue vindo de `NEXT_PUBLIC_SUPPORT_EMAIL` (o guarda de `tests/scope/support-channel.test.mjs`
   proíbe endereço real no bundle); definir a variável em produção é ato do dono.

## Desvios das decisões do dono, registrados

- **7B→7A:** o CPF não é retido em forma alguma (o código não guarda o número nem digest dele).
  Implementar o 7B (digest para evitar re-consulta) exigiria migration, nova finalidade e mudança no
  texto prometido ao usuário, sem necessidade conhecida — quem está verificado não re-consulta
  (SEC-007). Recomendação: manter o 7A. **Ratificado pelo dono em 25/11: 7A confirmado, sem
  implementação do digest.**
- **6 (parcial):** o canal novo foi adotado; a constituição de pessoa jurídica do controlador fica
  para antes da ativação de cobranças (BLOCK-ASAAS), como decidido.

## Consequências

- Todo membro existente aceita os três documentos na próxima entrada (CONSENT_VERSION=3).
- O app (SPA) ganhou a rota `termos-de-uso` com um resumo da tela, rotulado como
  resumo: o documento integral é o markdown servido pela web (`/privacidade`,
  `/termos-de-uso`, `/codigo-de-conduta`), que é o texto que o aceite grava. As telas
  de Política e Conduta do app seguem resumos, agora rotulados com a versão que
  cobrem; unificar resumo e integral é pauta da troca das telas antigas, não deste lote.
- E2E que escreve o cookie do aceite à mão usa `CURRENT_CONSENT` do helper (guarda em
  `tests/scope/consent-version.test.mjs`), atualizado junto.
- Resíduos: conferir, provedor por provedor, que o DPA/termos em vigor (Supabase, Vercel, Sentry,
  Google) cobrem os dados do Bivaque; revisão final por advogado habilitado (OAB) é ato do dono e
  pré-requisito da abertura pública; auditoria do `security-auditor` deste lote fica pendente no
  card BLOCK-LEGAL-ENTRY.
