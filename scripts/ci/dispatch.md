## Antes de um dispatch manual

Aguarde a criação dos checks automáticos do push ou PR. Confira o SHA completo da branch que pretende executar e consulte cada workflow separadamente, imediatamente antes de um dispatch manual.

    node scripts/ci/conferir-dispatch.mjs pull-request-ci.yml <sha>
    node scripts/ci/conferir-dispatch.mjs bivaque-app-visual-smoke.yml <sha>

O comando consulta o GitHub em modo de leitura. Código zero significa que a consulta paginada terminou sem execução correspondente. Qualquer outro resultado interrompe o dispatch. Acompanhe a execução existente pelo link. Para recuperar uma falha, use “Re-run failed jobs” ou o comando com --failed indicado para aquela execução. Em caso de cancelamento, confira os jobs antes de decidir se há jobs falhos para recuperar.

Para ampliar a cobertura de um PR que executou o lote enxuto, aplique a label ci:full. Esse evento solicita os sete shards completos. Confira a matriz efetivamente executada no GitHub. A consulta e o dispatch manual são operações separadas. Uma branch pode avançar ou um evento automático surgir nesse intervalo. Confira de novo o SHA da branch e os checks se houver atividade concorrente.

## Tempos do visual enxuto

visual-tempos.json contém segundos por arquivo somados nos dois projetos da execução 46989996795, jobs 143854066027 e 143854066072. Arquivos novos entram pela descoberta do Playwright com peso inicial de 20 segundos. Para atualizar os pesos, some as durações do reporter dos dois projetos por arquivo. Para verificar a seleção local, execute node scripts/ci/visual-enxuto.mjs N --list para N de 1 a 3.
