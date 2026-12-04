# Guia visual do Bivaque

Guia único para o app logado em `apps/app`.
Aplica-se às telas web e ao mesmo build no Capacitor.
As jornadas e a definição de pronto estão em [LANCAMENTO.md](LANCAMENTO.md).
As pendências estão em [BACKLOG.md](BACKLOG.md).
Este guia substitui as regras visuais dos ADRs arquivados em `decisions/superseded/`.

## Biblioteca de peças

`src/pecas/` é a biblioteca ativa de peças do app.
A quarentena terminou: novas peças e melhorias podem ser feitas nessa biblioteca.
A migração gradual de `components/bivaque/` para `src/pecas/` está autorizada.
Migre uma peça quando isso facilitar a jornada trabalhada.
Durante a transição, preserve comportamento e acessibilidade das duas origens.
Evite criar cópias divergentes de um mesmo componente.
Uma peça compartilhada concentra aparência, estados e interação reutilizáveis.
A tela decide conteúdo, composição e disposição das peças.
Adicione estados e variantes à biblioteca quando servirem a mais de uma jornada.
Documente exemplos úteis na galeria de peças existente.
Não é necessário migrar tudo de uma vez.

## Tema e superfícies

O lançamento usa somente o tema claro, conforme decisão de 14/11/2026.
O tema escuro está fora do escopo de lançamento.
Código existente para o tema escuro pode permanecer dormente.
Não condicione a evolução do tema claro à implementação do escuro.
O fundo e as superfícies devem ter contraste visível entre si.
Use diferenças de tom, borda ou sombra para indicar camadas quando necessário.
Preserve hierarquia mesmo em telas com muitos cartões ou listas.
Não dependa apenas de sombra sutil para distinguir controles e superfícies.
Espaço vazio também organiza o conteúdo; não preencha cada intervalo.

## Cor e estados

A cor pode trazer calor, identidade e significado ao app logado.
A cor semântica de sucesso `--success` verde está liberada.
Use sucesso para confirmação e estados positivos compreensíveis.
Use cores de aviso e erro para comunicar seu significado correspondente.
Não associe o significado exclusivamente à cor: inclua texto ou ícone adequado.
Cores de marca podem aparecer em ações, destaques e elementos editoriais.
Não reduza toda a interface a cinzas monotônicos.
Evite que vários destaques concorram pela atenção da mesma ação.
Mantenha texto e ícones legíveis sobre cada fundo aplicado.
Verifique contraste também nos estados de foco, erro e desabilitado.
Não indique sucesso quando uma operação ainda está pendente ou falhou.

## Ações e hierarquia

Cada tela apresenta no máximo 1 CTA primário visível por vez.
A ação primária representa o próximo passo mais importante daquele contexto.
Ações secundárias continuam disponíveis com menor ênfase visual.
Ações destrutivas precisam de identificação clara e confirmação proporcional.
Uma confirmação em diálogo pode ter uma ação principal própria.
Não duplique ações primárias concorrentes na mesma superfície.
Cor semântica, ilustração ou calor visual não são CTAs por si só.
Botões explicam o resultado da ação com verbos claros.
Não use cor como único identificador de um botão.
Controles desabilitados indicam o motivo quando isso ajuda a pessoa a avançar.

## Tipografia

Noto Sans serve à leitura cotidiana, controles e conteúdo funcional.
Noto Serif está liberada nas telas logadas, além da entrada.
Use Noto Serif em títulos editoriais, cabeçalhos e trechos que ganhem hierarquia.
Início, Comunidade e Guia podem usar essa família.
Não use a fonte editorial como substituta de estrutura ou conteúdo claro.
Texto corrido e rótulos devem permanecer legíveis em tamanhos pequenos.
A hierarquia combina tamanho, peso, espaçamento e contexto.
Evite caixa alta extensa e pesos excessivos em textos longos.
Fontes locais e alternativas de fallback devem permanecer disponíveis.
Verifique que a troca de fonte não corta nem sobrepõe conteúdo.

## Ilustrações e imagens

Os ativos de `public/ilustracoes/` estão liberados no app logado.
Use-os em Início, Comunidade, Guia, estados vazios e cabeçalhos editoriais.
A ilustração deve ajudar a orientar ou acolher sem esconder a ação necessária.
Em estados vazios, explique a situação e ofereça o próximo passo quando existir.
Use dimensões responsivas e preserve proporções dos ativos.
Imagens decorativas não precisam repetir conteúdo para leitores de tela.
Conteúdo informativo em imagem precisa de alternativa textual adequada.
Não use fotos geradas de pessoas como representação de membros reais.
Priorize desempenho e evite imagens grandes sem necessidade.

## Navegação e composição

A navegação V1 é Início · Comunidade · [Criar] · Mercado · Você.
Conversas fica acessível pelo ícone no topo.
A casca deve manter orientação e continuidade entre jornadas.
Respeite áreas seguras e entradas por teclado ou toque.
O conteúdo principal deve ser identificado antes de detalhes acessórios.
Evite rolagem horizontal involuntária em qualquer largura.
Em listas, mantenha título, contexto e ação de cada item compreensíveis.
Em telas largas, aproveite espaço sem alongar demais a linha de leitura.
Em telas estreitas, preserve alvos de toque e não esconda ações essenciais.
Diálogos e folhas mantêm contexto, foco e fechamento previsível.

## Acessibilidade e interação

Busque contraste WCAG AA para texto e componentes relevantes.
Controles interativos têm nome acessível e foco visível.
O teclado deve alcançar e operar as ações disponíveis.
Não comunique foco, seleção, erro ou sucesso somente por cor.
Respeite a preferência por movimento reduzido.
Use animação para explicar mudanças, sem atrasar uma ação necessária.
Alvos de toque devem ser confortáveis, com referência de 44 px.
Mensagens de erro explicam o problema e como tentar novamente.
Estados de carregamento não se confundem com conteúdo vazio.
Uma falha de rede precisa de retorno visível e recuperação possível.

## Prova de mudanças

Confira entrada, ação, persistência, retorno, acompanhamento e falha principal.
Valide as telas alteradas em 375, 768 e 1440 px no tema claro.
Verifique legibilidade, foco, toque e ausência de transbordamento.
Confira o CTA primário em cada estado relevante da tela.
Execute os testes e o gate aplicáveis à mudança.
Registre evidência suficiente para outra pessoa reproduzir a verificação.
