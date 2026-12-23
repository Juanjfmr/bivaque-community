# Auditoria estática da V2

> Retrato de 12/2026. O importador envia contagem zero, a projeção devolve zero e a lista ordena por ID. Confira `scripts/seed-negocios-manaus.mjs`, `apps/web/lib/providers/app-negocios.ts` e `apps/web/app/api/app/negocios/route.ts`. A situação no banco ainda precisa ser comprovada.

Base `04b0d7d4d66360dcf3c0a13135d0a97399a5f0d8`. As linhas citadas descrevem o código da revisão. Não houve consulta a produção. Os números da base privada pertencem ao comparativo da rodada.

## Reputação e ordenação

- `scripts/seed-negocios-manaus.mjs:147–148,261` valida e envia a contagem histórica de indicadores únicos como `p_seed_referrals_count`. A origem “ambos” entra como divulgação direta na estatística (101–104). Isso não demonstra contratação ou recomendação.
- Em `supabase/migrations/20261203123000_cold_start_fichas.sql:7,11,163,194–195`, a coluna tem padrão zero e leitura concedida a usuários autenticados nas linhas visíveis. A RPC recebe e persiste o valor informado. A redefinição em `20261204100000_telefone_e164.sql:120–122,170–171` mantém essa escrita.
- `apps/web/lib/providers/app-negocios.ts:8,36,51` seleciona o contador e o devolve como `indicacoes`. O resumo alimenta a lista em `apps/web/app/api/app/negocios/route.ts:85` e o detalhe em `apps/web/app/api/app/negocios/[id]/route.ts:63`.
- A lista decodifica a contagem do cursor (24–32), filtra a próxima página (76), ordena por contagem decrescente e ID crescente (80–81) e inclui o valor no cursor seguinte (95). Ocultar o campo no resumo ainda deixaria vazar a contagem pela ordem e pelo cursor.
- `supabase/database.generated.ts:2404,2424,2444,3430` declara tipos. As expectativas antigas estão em `tests/scope/seed-negocios-manaus.test.mjs:45` e `tests/unit/app-api/negocios/rotas.test.ts:43,301,419,800`. Não encontrei outro consumidor direto no código da revisão. A SPA em `apps/app/src/roteador.tsx:4` mostra a tela de reconstrução. Esta análise identifica a exposição pela API, sem afirmar que uma interface publicada exibe os números.

**Correção futura conjunta.** Fixar zero no importador e no servidor, excluir a leitura autenticada da coluna histórica, remover sua seleção, devolver zero até existir reputação nativa e versionar o cursor com ordenação neutra por ID. Tratar linhas antigas por migração nova e testes de acesso direto, lista, detalhe, paginação e transição de cursor. Nunca usar a contagem para selos ou classificação.

## Categorias e perdas

O domínio define 12 chaves em `packages/domain/src/index.ts:36–66`. A lista usa esse domínio e valida a categoria em `apps/web/app/api/app/negocios/route.ts:42–49,90`. Não identifiquei contrato compartilhado de ficha V3 em `packages/contracts/src`. Mapa efetivo de `scripts/seed-negocios-manaus.mjs:9–54`:

| Origem V2 | Contrato vigente | Tratamento na próxima integração |
|---|---|---|
| alimentacao_delivery | alimentacao | separar entrega do produto |
| artigos_militares_costura | casa_e_reformas | distinguir costura e comércio |
| assistencia_tecnica_ti | assistencia_tecnica | exigir equipamento comprovado |
| auto_mecanica_transporte | automotivo para mecânica e estética, mudanca_e_transporte para fretes, mudanças, transporte e locação | exigir subcategoria |
| climatizacao_refrigeracao | assistencia_tecnica | manter especialidade comprovada |
| diaristas_faxina, lavanderia | casa_e_reformas | distinguir limpeza de lavanderia |
| educacao_esporte | educacao_e_aulas | preservar modalidade |
| farmacias | saude_e_bem_estar | distinguir comércio de consulta |
| gas_e_agua | alimentacao | tratar em família própria |
| grafica_papelaria_festas | eventos_e_festas | separar comércio e eventos |
| imobiliarias_corretores | imoveis | guardar atividade |
| manutencao_reformas | casa_e_reformas | guardar especialidades |
| outros_revisar | duas exceções por nome para assistencia_tecnica ou casa_e_reformas | retirar exceções e revisar |
| pet_veterinaria | pets | distinguir produto e serviço |
| saude_beleza | saude_e_bem_estar ou beleza, conforme subcategoria | exigir subcategoria |
| utilidade_publica_vila | documentacao_e_financas | fila institucional separada |

O importador exige lista, origem conhecida, nome de 2 a 80 caracteres e descrição textual até 800. Recusa categoria desconhecida e bloqueia carga se houver destino pendente (76–119,146–149,366–369). Há correção por nome, conversão fixa de uma vila em bairro civil e lista de oito bairros (28–37,154–173). Uma referência geográfica não prova sede, atendimento ou entrega.

A RPC recebe principal, primeiro secundário, nome, uma categoria, bio, Instagram, link, contagem, bairros e localidade (150–155,254–263). Perde outros contatos, distinção de WhatsApp, subcategorias, especialidades estruturadas, produtos, condições comerciais, vínculos territoriais, data, evidências e rastreabilidade por campo. A descrição livre pode carregar contatos e endereços mesmo quando a leitura do telefone é restrita. A fila privada precisa separar esses campos antes de formar qualquer projeção pública.

## Identidade e visibilidade

- O normalizador do script (57–66) aceita comprimentos que a função SQL rejeita. Em `supabase/migrations/20261204100000_telefone_e164.sql:7–34,49–59,99–109`, o banco elimina a máscara, retira DDI brasileiro quando já presente e zero de discagem, valida DDD, celular iniciado por 9, fixo iniciado por 2–5 ou 0800 e retorna E.164. A unicidade parcial cobre apenas o principal ativo.
- A RPC (132–179) verifica supressão dos dois números em formatos históricos, depois reutiliza o ID por principal de ficha comunitária ativa sem titular com alcance gratuito na localidade. Esse retorno antecede a verificação cruzada de conflitos e não atualiza a ficha. Pode associar fotos a um homônimo comercial com contato compartilhado. Nos outros casos, colisão entre principais ou secundários ativos impede inclusão. A criação usa contato público e alcance local ativo. Executar a RPC já altera visibilidade.
- Em `20261203123000_cold_start_fichas.sql:19–52,107–116`, a visibilidade considera dono e alcance. Para consultar telefones, a RPC exige autenticação, ficha visível ativa e contato público ou titular. `apps/web/lib/providers/app-negocios.ts:13–40` inclui alcance legado da cidade. A lista filtra até 200 IDs ocultos por segurança (rota de lista, 55–72). O detalhe não repete esse filtro na rota (21–28). Verificar consistência diretamente nas políticas antes de confiar na ocultação.
- O detalhe (30–77) devolve contatos, link, Instagram, serviços, horários e bairros, mas só a primeira foto com URL de 300 segundos. O script (119–141) verifica caminho, arquivo e cabeçalho WebP. Isso não comprova consentimento, conteúdo, ausência de metadados ou associação.
- `apps/web/app/api/app/negocios/[id]/reivindicacao/route.ts:38,62–66` encaminha pedidos. `20261203214231_cold_start_operator_queue.sql:37–81` verifica, encerra ou remove. Encerrar não atribui titular. `20261204000000_cold_start_remocao_notas.sql:6–33` suprime ambos os números, abandona reservas, agenda exclusões, retira notas, limpa dados e resolve pedidos associados. O hash privado de supressão nunca deve aparecer como identificador exportado.
- `apps/web/lib/providers/app-negocio.ts:46–51` usa uma ficha por titular e `apps/web/lib/providers/ficha-do-prestador.ts:100–125` busca por dono e pode inserir outra ficha. Planejar associação explícita ao mesmo ID antes de habilitar reivindicação e vitrine. Validar separadamente responsáveis com múltiplos negócios.
