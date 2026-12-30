---
jornada: F02
titulo: Explorar e busca
status: rascunho
conferido_em: 2026-12-30
---

# F02 — Explorar e busca

## Objetivo

Quem tem conta vê o começo da cidade na aba Explorar e busca conteúdo em perguntas, grupos, desapegos, negócios, guia e lugares de saúde e escola. A busca guarda os termos usados só no aparelho e só para a conta atual.

## Regras

- **R1.** Explorar e Busca exigem sessão: a entrada manda ao passo da entrada, o visitante vê o convite para entrar e a API recusa sem sessão.
- **R2.** O escopo da conta vem da chave opaca devolvida pelo servidor na sessão (32 caracteres hexadecimais; campo ausente ou torto vira escopo aleatório só em memória, nunca o anterior). Ele entra na chave de cache do Início e da Busca e na chave dos recentes no aparelho: uma conta nunca lê dado ou busca recente de outra. Trocar a conta limpa o cache antes de desenhar a tela protegida, e entrar ou sair avisa as outras abas (BroadcastChannel, com storage de reserva), que suspendem o conteúdo, limpam e relêem a sessão; voltar o foco à aba também relê a sessão. Sair apaga os recentes daquela conta no aparelho.
- **R3.** A cidade e o bairro vêm da sessão no servidor; a tela não envia cidade.
- **R4.** A lente Bairro só aparece quando o perfil tem bairro e só filtra os desapegos (anúncios). Perguntas, eventos e grupos continuam da cidade. “Negócios da cidade” tem o próprio recorte (R30).
- **R5.** Trocar de lente mantém os dados anteriores da mesma conta na tela enquanto a lente nova carrega.
- **R6.** A luz da cena sai da hora local do aparelho e é reconferida a cada minuto: noite antes das 5h e a partir das 18h30, cedo das 5h às 7h e das 17h às 18h30, dia das 7h às 17h.
- **R7.** A cena carrega só a foto da luz atual; com movimento reduzido as pétalas ficam paradas.
- **R8.** Os recentes aceitam até 5 termos, sem repetir ignorando caixa e acento, e são gravados só no Enter, no toque de um recente ou ao abrir um resultado. "Limpar" apaga todos e devolve o foco ao campo; não há como apagar um só.
- **R9.** Termo de busca precisa ter de 2 a 100 caracteres, ao menos uma letra ou número e nenhum caractere de controle; fora disso a tela não consulta e mostra o pedido de ao menos duas letras.
- **R10.** A URL da Busca guarda o termo em `q` (lê também `search`), sempre como texto bruto do endereço (`URLSearchParams`): "42", "true" e "null" são termos válidos. O mesmo vale para `grupo` na aba Negócios. Termo inválido abre a busca vazia.
- **R11.** Digitar espera 300 ms antes de trocar o termo e o endereço; o Enter busca na hora e cancela o temporizador; limpar o campo limpa termo, resultados e endereço na hora. Resultado só aparece quando corresponde ao texto atual do campo; a consulta cancela o termo anterior e resultado antigo não cobre o termo novo.
- **R12.** A primeira página falha e troca a tela por erro com tentar de novo; falha ao carregar a página seguinte mantém os itens e mostra o aviso junto de "Ver mais", tentando só a página seguinte. Se a página seguinte vier com lente, bairro ou cidade diferente da primeira, ela não é juntada e a paginação recomeça da página 1.
- **R13.** Páginas do Início do mesmo recorte são juntadas sem repetir item; negócios, grupos, chegada, lente e bairro vêm só da primeira página.
- **R14.** Toda contagem exibida vem do servidor; sem dado não há número inventado.
- **R15.** As pílulas Cidade/Bairro continuam visíveis no vazio geral e quando a troca de lente falha, usando o último bairro confirmado da conta, com o caminho de volta à Cidade.
- **R16.** Voltar da Busca volta à origem com a posição de rolagem guardada; aberta direto pela URL, vai ao Explorar. `/app/` e `/app/inicio` usam a mesma chave de rolagem. A restauração de rolagem termina quando o conteúdo sai do carregamento, mesmo mais curto, e arrastar a barra de rolagem (pointerdown) a interrompe.
- **R17.** Os blocos de evento, grupo e verbete do guia só aparecem quando o roteador tem a tela correspondente: enquanto ela não existe, Explorar e Busca não mostram esses blocos nem pedem que a pessoa toque neles. O modelo continua o da busca (negócios, perguntas, desapegos, grupos e guia); as seções visíveis são as que têm tela. O cartão Minha Mudança do Explorar abre `/mudanca` (F12), sem citar data nem contagem: mostra "Minha Mudança" com chamada para a lista. Os limites de tela em `rem`, o menu lateral e os atalhos valem como no texto abaixo.
- **R18.** No computador (a partir de 62,5 rem, com a fonte raiz em conta) o casco usa menu lateral de 6 rem com ícone e nome embaixo, e de 100 rem em diante 15 rem com o nome ao lado; o botão Criar abre só as ações que já têm tela no app. A tela usa a largura toda e o texto corrido mantém a medida de leitura. Folhas curtas abrem no centro e longas ao lado, com movimento reduzido respeitado. A tecla `/` foca o campo de busca da tela sem roubar a tecla de campo de texto; sem campo de busca, vai direto à Busca com o cursor no campo, sem temporizador. Nenhum atalho (`/`, setas, Esc) age com folha, menu, diálogo ou alerta aberto. Tocar a aba atual em colunas volta a lista ao topo; cruzar o corte (girar o tablet, redimensionar) mantém a rolagem da lista e do detalhe nos dois sentidos, sem a main em colunas gravar zero por cima, e a folha de filtros aberta não perde o rascunho. Falha ao baixar o MenuCriar mostra aviso com nova tentativa sem derrubar a tela, e o carregamento, o erro e o convite da guarda rolam em janela baixa. Abaixo de 62,5 rem o celular continua igual.
- **R19.** O cartão de desapego do Explorar mostra a foto de capa que o servidor manda (a primeira por posição, com a mesma URL assinada do Mercado); sem foto ou com falha nela, fica a ilustração de reserva, e a falha nunca derruba o Início.
- **R20.** A busca da API devolve também `locais`: saúde e escolas da cidade, de bases públicas (CNES e Catálogo de Escolas do INEP), sob a sessão de quem pede. Toda palavra precisa aparecer, sem exigir acento; quem faz o que foi pedido vem antes de quem só tem a palavra no nome, e o bairro do perfil vem primeiro. Palavra que só bate com o bairro não traz lugar. A resposta traz até 20 e o total (`locais_total`). O bloco "Saúde e escolas" mostra três (oito com o filtro do tipo), "Ver os N lugares" abre a lista, e tocar abre a página do lugar. O bloco vem antes de Negócios quando o termo é creche, ou quando algum lugar faz o que foi pedido e há menos de quatro negócios. Servidor sem o campo `locais`, ou falha só nele, não quebra a busca.
- **R21.** Saúde e escolas aparecem só para quem tem conta: visitante vê o convite, a API responde 401 e a RLS limita à cidade do membro; lugar de outra cidade responde como inexistente. Entram pela busca e pelo filtro de categoria de Negócios (Saúde e bem-estar, Educação e aulas), nunca misturados às fichas de Negócios nem ao Guia. Guarda-se o bairro, nunca rua e número. Lugar em nome de pessoa física entra sem telefone. A lista não traz telefone; a página traz, sempre com "Número da lista oficial, não verificado". Lista e página dizem a fonte que veio em cada lugar e que ele não confirmou os dados.
- **R22.** A pílula da cidade abre a folha "Cidade", para olhar outra cidade sem sair da sua ("Isso preserva sua cidade de cadastro"). Ela mostra a cidade da conta marcada, a cidade de antes quando há mudança registrada, a busca por nome ou estado em todo o catálogo e "Mudei de cidade", que abre `/voce?opcao=cidade` (F10). Escolher outra cidade abre `/cidade/$id`; nenhuma aba muda de cidade por causa da consulta. A folha entra sob demanda.
- **R23.** `/cidade/$id` é só leitura e mostra o que `GET /api/app/cidade/[id]` libera pela RLS a quem tem cidade: referências aprovadas do Guia e desapegos ativos de alcance cidade. Perguntas, negócios, perfis e grupos de outra cidade não aparecem, e falar com quem anuncia é recusado com frase própria. Encontros e imóveis vêm da API, mas não têm tela no lançamento.
- **R24.** "Desde a sua última visita" mostra até duas linhas: a resposta nova mais importante (na pergunta da pessoa, depois na que ela segue, depois na cidade) e um desapego novo, do bairro dela quando houver. O horário da visita fica só no aparelho, por conta, e sai com ela: vai em `GET /api/app/inicio/novidades?desde=` só para filtrar, com teto de 60 dias, e o servidor não o grava nem registra. Visita nova começa depois de 30 minutos fora. Linha aberta sai; "Já vi as novidades" fecha a seção. Primeira visita, nada novo, cidade vazia ou falha de leitura: a seção não aparece. Pergunta ocultada, conteúdo removido e pessoa bloqueada ficam de fora. Negócio novo não entra: a ficha não tem data de entrada confiável.
- **R25.** "O que tem hoje" lista os avisos do dia dos negócios da cidade (F07 R21): os do bairro da pessoa primeiro, depois os mais novos; nunca por dinheiro ou alcance pago. Mostra dois e "Ver tudo de hoje" (até 20). A linha abre a página do negócio. "Pedir" abre o WhatsApp do negócio com a mensagem pronta e só aparece quando a página libera o telefone para quem lê; "Mandar no WhatsApp" leva o aviso e o link, sem telefone; "Denunciar" manda o aviso para a moderação. Sem aviso, "Ninguém avisou nada para hoje ainda."; "Avisar o que eu tenho" abre Meu negócio. Falha de leitura: a seção não aparece. Negócio de quem a pessoa bloqueou fica de fora.
- **R26.** Sem internet, o app não guarda envio para depois e nenhum texto promete isso: a tela "Sem conexão" diz que o app não envia nada sozinho e pede para tentar de novo quando a internet voltar.
- **R27.** Os arquivos do build do app (`/app/assets`) têm o hash no nome e ficam guardados no navegador: ícone que aparece depois de a internet cair é desenhado do mesmo jeito. Arquivo de build que não existe responde 404, nunca o `index.html`.
- **R28.** A faixa da época aparece pela data do aparelho: Natal (1 a 24/12), "Época de mudança" (25/12 a 14/1 e 20/6 a 14/7) e "Volta às aulas" (15/1 a 20/2 e 15/7 a 5/8). Traz três caminhos que abrem Negócios já filtrado, "Perguntar às famílias" com a pergunta escrita (sem apagar um rascunho) e, fora do Natal, "Anunciar um desapego". O X tira a faixa naquela época, só neste aparelho e nesta conta. Quem tem o cartão Minha Mudança não vê a "Época de mudança"; a cidade vazia não mostra faixa.
- **R29.** O mural de perguntas passa por até seis que esperam resposta, com "1 de N" e os pontos, e diz há quanto tempo a pergunta espera ("há 3 h"). "Já têm resposta" diz quantas respostas e quando a pergunta foi feita. No Explorar não aparece o nome de quem perguntou.
- **R30.** “Negócios da cidade” diz quantos negócios a cidade tem e, para quem tem bairro no perfil, oferece “Toda <cidade>” e o nome do bairro. O bairro mostra quem disse que atende lá, com a contagem, e “Ver todos” abre Negócios com esse filtro. O total e o recorte vêm do servidor, com o mesmo critério da aba Negócios; se a leitura falhar, a seção fica sem eles e o Explorar segue. A vila não é recorte.

## Telas e estados

### Explorar (`/app/`)

- **Mostra:** cena da rua sob a luz da hora, o símbolo do Bivaque (no celular, quando a coluna tem 17,5 rem ou mais), a cidade numa pílula (h1) que abre a folha Cidade, Notificações e o avatar que abre Você; ao passar da cena entra o topo compacto fixo com o campo de busca (na cidade vazia, "Escreva sua pergunta"), Notificações e o avatar. Abaixo: saudação pela hora com o primeiro nome e o bairro, "Do que você precisa hoje?", campo de busca, oito atalhos com o objeto em miniatura (Aparelhos e ar, Conserto em casa, Faxina e limpeza, Bolo, lanche e marmita, Comprar usado, Frete e mudança, Festa, Cabelo e unhas), cartão Minha Mudança quando há chegada recente (abre `/mudanca`, sem data ou contagem), "Desde a sua última visita" (R24), "O que tem hoje" (R25), a faixa da época (R28), perguntas, "Negócios da cidade" (com o total e os botões cidade e bairro, R30) e desapegos em trilho (cada um com "Ver todos") e a entrada "Guia da cidade"; negócio sem foto mostra as iniciais sobre a cor e a forma da categoria. No celular com conteúdo há o botão "+" flutuante, que abre as ações do Criar; eventos e grupos só aparecem quando a tela deles existir no roteador. Saúde, educação, automotivo, imóveis, documentação e pets não têm atalho: ficam na aba Negócios e na busca. No computador as seções se dividem em duas colunas.
- **Ações:** cada atalho abre Negócios na categoria (Faxina leva também o termo), e "Comprar usado" abre os Desapegos; cartão Minha Mudança abre `/mudanca` (F12); pergunta, negócio e desapego abrem sua rota; pílulas Cidade/Bairro trocam a lente; "Ver todas" abre a Comunidade; "Ver mais" carrega a página seguinte.
- **Estados:** carregando com esqueleto; vazio geral na lente Cidade quando as cinco seções vêm vazias: a cidade em destaque sobre a cena, atalhos e campo começam uma pergunta (sem apagar um rascunho), e o bloco "<cidade> está começando" oferece a primeira pergunta, indicar um negócio e convidar famílias (texto de convite com o endereço do site, pelo compartilhar do aparelho ou copiado); vazio curto dos desapegos por lente; erro com tentar de novo e as pílulas de lente; sem conexão com aviso próprio; sem permissão pela guarda da aba.
- **Perguntas:** as que não têm resposta passam uma a uma no mural "Ninguém respondeu ainda", com "1 de N" sobre as já carregadas; "Não conheço" vai à próxima só neste aparelho e "Eu conheço alguém" abre a pergunta. Se todas têm resposta, o mural mostra a primeira. As respondidas aparecem até 3 em "Já têm resposta", com a contagem de respostas.

### Cidade (`/cidade/$id`)

- **Mostra:** nome e estado, o cartão "Só leitura" com a cidade da conta, o Guia e os desapegos de lá; na própria cidade, "Esta é a sua cidade".
- **Ações:** voltar para a própria cidade, "Vou me mudar para cá" (só quem ainda não tem mudança registrada), abrir referência ou desapego.
- **Estados:** carregando, cidade começando (sem nada para ler), cidade não encontrada (404), erro com tentar de novo, sem conexão; visitante vê o convite.

### Busca (`/app/busca`)

- **Mostra:** topo fixo com Voltar e campo "Buscar em tudo"; sem texto, os recentes em pílulas e "Comece por aqui", com oito buscas prontas; com termo, a contagem do que aparece, um filtro por tipo e os blocos Saúde e escolas, Negócios, Perguntas e Desapegos (e Grupos e Guia, quando a tela deles existir), só com os que têm item, o termo marcado no título e, no fim, "Não era isso?" com o convite para perguntar. Negócio mostra a categoria e a cidade; a API da busca não manda bairro, foto nem indicações. Sem resultado, "Nada sobre “termo” ainda", com "Perguntar à cidade" e "Sugerir um negócio novo".
- **Ações:** digitar atualiza o endereço após a espera e limpar o campo limpa tudo na hora; Enter cancela o temporizador, busca na hora e grava o recente; tocar num recente busca e grava; "Perguntar" leva o termo como título da pergunta, sem cobrir rascunho que já exista; "Limpar" apaga todos e devolve o foco ao campo; abrir resultado grava o termo atual e leva à rota do item; "Ver mais negócios" leva aos negócios da cidade; Voltar retorna à origem com a rolagem guardada ou ao Explorar quando aberta direto pela URL.
- **Estados:** sem texto mostra recentes ou próximo passo; termo curto pede ao menos duas letras; carregando com esqueletos de linha; resultado antigo não aparece enquanto não corresponde ao texto atual; sem resultado diz o termo e oferece "Ver negócios"; erro com tentar de novo; sem conexão com aviso próprio; sem permissão pela guarda da aba.

### Saúde e escolas (`/app/lugares`)

- **Mostra:** título pela área ("Médicos, hospitais e postos", "Escolas e creches" ou "Saúde e escolas"), campo de busca, Especialidade (ou Etapa) e Bairro com a contagem de cada opção, a chave "Só SUS e rede pública" (ou "Só escola pública"), o total e os lugares de 30 em 30, com "Mostrar mais". No fim, a fonte. Só bairro reconhecido no catálogo da cidade vira opção.
- **Ações:** os filtros e o termo ficam no endereço (`area`, `q`, `faz`, `bairro`, `publica`), então Voltar da página do lugar devolve a mesma lista; termo novo tira especialidade e bairro.
- **Estados:** sem termo e sem área, pede que a pessoa escreva; carregando com esqueletos; sem resultado, "Tirar filtros" ou "Perguntar às famílias"; erro com tentar de novo; falha ao carregar mais mantém o que já veio.

### Página do lugar (`/app/lugar/$id`)

- **Mostra:** nome, tipo e rede, o aviso de que o lugar não confirmou os dados com a fonte e a data dela, especialidades ou etapas de ensino, bairro e cidade, e o telefone não verificado (ou "Telefone não informado").
- **Ações:** "Perguntar às famílias" leva "Alguém conhece <nome>?" como título, sem cobrir rascunho; "Ligar" só quando há telefone. Sem mapa: o banco não guarda rua nem número.
- **Estados:** carregando; "Lugar não encontrado" com caminho para a lista; erro com tentar de novo.

## Critérios de aceite

- Provar que conta diferente não lê Início nem recentes da conta anterior (caso positivo e negativo), inclusive com troca de cookie entre abas, campo de conta ausente ou torto e foco que relê a sessão.
- Provar que a lente Bairro some sem bairro, filtra só desapegos e mantém a seção com pílulas e vazio curto quando não há anúncio; pílulas ficam também no vazio geral e na falha da troca de lente.
- Provar que a falha da página seguinte mantém os itens e que o erro da primeira troca a tela; página de outro recorte não é juntada e recomeça da página 1.
- Provar que termo inválido não consulta e que o recente só é gravado no Enter, no toque ou ao abrir resultado; texto bruto 42/true/null vale na URL.
- Provar com relógio controlado que a Busca espera a pausa, Enter cancela o temporizador, limpar tudo é imediato e resultado antigo não corresponde ao texto novo.
- Provar que a cena escolhe a luz pela hora e que o ícone desenha com `viewBox` 0 0 960 960.
- Provar em 375, 768, 1024, 1366 (768 e 600 de altura) e 1920, normal e com texto a 200%, que a coluna e o menu lateral respeitam as medidas em rem, a tecla `/` não rouba campo de texto e leva à Busca com cursor no campo quando não há campo, a folha curta abre no centro e a longa ao lado, a guarda rola em janela baixa, o MenuCriar falho avisa com nova tentativa, e que o celular (375) não muda.
- Provar que visitante e membro de outra cidade não leem lista, contagens dos filtros nem página de lugar, e que membro da cidade filtra por especialidade, bairro e rede pública e volta à mesma lista.

## Fora do escopo

- Voz na busca e ranking por IA não existem nesta entrega.
- A tela Negócios que lê `?grupo=` e as telas de destino (pergunta, negócio, anúncio, evento, grupo, avisos, guia, Comunidade) pertencem às suas próprias jornadas.
