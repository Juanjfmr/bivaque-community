---
jornada: F04
titulo: Comunidade e perguntas
status: rascunho
conferido_em: 2026-12-26
---

# F04 — Comunidade e perguntas

## Objetivo

Quem mora na cidade pergunta, responde e acompanha as perguntas da Comunidade. Ao final, a
pessoa encontra uma dúvida já respondida ou pede ajuda às famílias sem sair do app.

## Regras

- **R1.** Visitante sem conta não lê nem participa: a Comunidade mostra o convite para entrar. Toda leitura e escrita passa pela sessão sob RLS; a cidade é a do vínculo atual.
- **R2.** A lista de perguntas usa os filtros do servidor: `ajuda` (abertas de outras pessoas), `resolvidas` e `minhas`. O filtro e a busca ficam na URL (sempre texto, inclusive `q`) e voltam iguais ao retornar de uma pergunta. A lista lateral da pergunta lê os filtros da origem guardada no histórico e trocá-los não sai da conversa; nela, abrir outra pergunta usa `replace`, e se o filtro mudou dentro da conversa o Voltar vai direto para a origem atualizada. A busca usa a rota real de busca da cidade e não filtra por conta própria. No computador (a partir de 62,5 rem, com a fonte raiz em conta) a lista fica ao lado da conversa (22,5 rem; de 75 rem, 25,75 rem), cada coluna rola sozinha e guarda a própria rolagem; sem pergunta aberta o painel ao lado diz "Escolha uma pergunta". Abaixo de 62,5 rem é uma coluna: a conversa toma o lugar da lista e tem Voltar. Setas trocam a pergunta aberta quando o foco está no body ou na coluna da lista, deixando o foco na linha escolhida; com o foco no detalhe, a seta rola o detalhe, e clicar ou Enter leva ao detalhe. Esc fecha. Esc e setas nunca descartam texto de edição de resposta, resposta em escrita ou outro formulário com mudança no detalhe. Com a lista ao lado, Fechar e Esc voltam à lista da mesma seção mesmo vindo do Explorar ou da Busca e trocando de item na lista; no celular o Voltar não muda. O item aberto fica marcado com `aria-current`.
- **R3.** Pergunta fora da cidade de quem lê, removida ou inexistente responde 404 e a tela diz que ela não está disponível. Ação sem permissão responde 403 e a tela diz isso sem oferecer repetição inútil; o estado sem permissão da lista tem saída real (403 oferece "Ver negócios", nunca "Entrar" de volta à mesma tela). Numa releitura, 401/403 escondem os dados da lista; outra falha mantém os dados e avisa com tentativa.
- **R4.** Só a autoria edita ou exclui a própria pergunta e marca a resposta que resolveu ou reabre. Só a autoria da resposta a edita ou exclui. Logo depois de publicar, o aviso "Pergunta publicada." (ou "Pedido publicado.") traz Desfazer, que exclui o que acabou de sair. Conteúdo próprio não é denunciável (403); a denúncia alheia guarda motivo da lista fechada e explicação opcional.
- **R5.** Limites do servidor: título da pergunta de 8 a 300 caracteres; texto de detalhes (o `assunto` da API) até 60; resposta de 5 a 2000. O app recusa antes de enviar com a frase do campo e o servidor continua sendo quem decide.
- **R6.** O rascunho do perguntar fica neste aparelho, separado pelo escopo da conta: outra conta no mesmo aparelho não lê o rascunho anterior. O rascunho só sai depois de a pergunta ser publicada ou ao sair da conta (neste aparelho e no aviso remoto de saída). Campos vazios removem o rascunho sem avisar a instância montada, então o assunto escolhido não se perde; só o apagamento explícito avisa. Assunto vazio no rascunho quer dizer que a pessoa não escolheu: vale o sugerido pelo texto e, sem sugestão, "outros".
- **R7.** Salvar e seguir são a mesma ação (`recommendation_saves`): a lista e a conversa mostram o estado gravado pelo servidor, com Desfazer quando a pessoa tira dos salvos. Uma trava por conta e pergunta guarda os dois toques; a releitura em voo é cancelada antes da mudança otimista, a lista de salvas não é inventada quando ainda não chegou, o cache é invalidado ao terminar e salvas não carregadas não aparecem como "não salvo".
- **R8.** Envio repetido não duplica: o botão bloqueia e uma segunda chamada em curso é ignorada; a trava de envio fica fora do componente, por conta e pergunta, para sair e voltar não permitir duplicar. Uma resposta de envio que chega depois de sair da tela não navega (publicar e excluir). Falha mantém o texto no campo; só a confirmação do servidor limpa. Sair e reabrir durante um envio mantém a instância ligada ao rascunho e limpa o campo quando a confirmação o apaga, sem apagar texto novo digitado depois. O rascunho da resposta fica em memória por conta e pergunta, não expira pelo `gcTime` padrão de 5 min e some ao sair da conta; ao alternar de pergunta, o texto de uma não vai para outra.
- **R9.** A pergunta de origem em grupo informa o nome do grupo, sem link enquanto a tela de grupo não existir. O verbete gerado por uma resposta não é linkado enquanto a rota do Guia não existir. Sem conexão, a consulta pausada sem dado mostra o estado de sem conexão com "Tentar de novo", inclusive na busca. Em Perguntar, as sugestões são só uma ajuda: sem conexão ou sem resultado o cartão some e a pergunta segue igual.
- **R10.** A Comunidade tem as abas Perguntas e Desapegos, com a aba na URL (`?aba=desapegos`); trocar de aba volta ao recorte inicial. Desapegos segue a especificação própria em [F06 — Desapegos](F06-desapegos.md).
- **R11.** Uma pergunta pode trazer o "Resumo do Bivaque": texto da equipe, marcado como tal, separado das respostas. Não é resposta de membro (não conta, não avisa, não tem pessoa autora), só a carga o escreve e lê quem lê a pergunta. A API o devolve em `resumo` (ou null) e a tela da pergunta o mostra num bloco com esse nome, entre o texto da pergunta e as respostas. Quando há, o bloco traz o link da fonte oficial com o nome do órgão e o botão "Ver os N contatos", que abre Negócios no recorte; N é contado na hora, sobre a mesma lista e o mesmo filtro da tela de destino, nunca escrito no texto.
- **R12.** O nome de quem perguntou e de quem respondeu abre o perfil (`/perfil/$id`, F10 R15), em botão próprio de ao menos 44 px, separado do toque que abre a pergunta. Vale na conversa e no mural da Comunidade, os lugares que mostram o nome. Fica como texto o conteúdo próprio ("Você"), o nome ausente ("Alguém da cidade"), a autoria sem id e a resposta removida. Voltar do perfil retorna à pergunta ou à lista com o mesmo recorte. Força e OM nunca aparecem aqui.

- **R12.** O nome de quem pergunta e de quem responde aparece (decisão do dono). Nenhuma tela promete que o nome não aparece: Perguntar diz "Seu nome aparece com a pergunta" e a caixa de resposta diz "Seu nome aparece na resposta". O texto compartilhado leva só o título e o link, sem o nome.
- **R13.** Uma resposta pode citar um negócio da cidade, escolhido por quem responde e gravado junto com ela; não se troca depois de publicada. Não podem citar: o dono e a família dele, e a família cuja indicação daquele negócio a moderação retirou. Negócio removido, de outra cidade ou com relato de segurança aberto também não pode ser citado, e a recusa (403) pede para tirar o negócio, com o texto mantido. A citação segue a resposta: some com ela, com a remoção pela moderação e com o bloqueio de quem respondeu. Se quem lê bloqueou o dono, ou o negócio saiu do ar, o cartão diz "Este negócio não está mais disponível.", sem nome. O cartão nunca traz telefone: "Mandar no WhatsApp" envia o nome, o tipo e o link do negócio, e o contato continua só na página do negócio, para quem pode vê-lo (F07 R1). Citar conta como indicação na ficha, com a união por família da F07 R2.
- **R14.** O servidor informa quantas famílias seguem a pergunta (R7), só o número: nunca quem, nem para a autoria. A família de quem perguntou e contas em exclusão não contam. Quem não lê a pergunta não recebe a contagem. O número não muda com bloqueios de quem lê, para não revelar que a pessoa bloqueada segue. Se a contagem falhar, a pergunta abre sem ela.
- **R15.** "Perguntas que sempre voltam" mostra até seis perguntas que já existem na cidade; nada é escrito nem agrupado para a seção. Entra a que tem o "Resumo do Bivaque" (R11) ou a que já tem resposta de outra pessoa e é seguida por três famílias (R14) ou respondida por três pessoas. A ordem é a de quanta gente acompanha. Pergunta só de grupo, ocultada por quem lê, removida ou de outra cidade não entra. O cartão diz quantos negócios as respostas citam, ou quantas respostas há, ou "Resumo do Bivaque", com a foto do primeiro negócio citado que ainda está no ar; nunca diz quem segue. Tocar abre a pergunta.

## Telas e estados

### Comunidade — Perguntas

- **Mostra:** título "Comunidade" com o subtítulo "Famílias de <cidade>" quando a cidade da conta já foi lida (senão o texto genérico), abas Perguntas e Desapegos (a aba na URL), assunto ("Todos os assuntos" ou um da lista fechada, em `?topico=` na URL; valor desconhecido é ignorado) e situação (Precisam de ajuda, Resolvidas, Minhas), busca, cidade, perguntas paginadas e o marcador de salvar (o de cada linha diz de qual pergunta é; o carregamento aparece só no botão tocado). A busca avisa quando chega ao limite de 20 perguntas.
- **Ações:** trocar filtro, buscar, limpar busca, salvar ou tirar dos salvos, abrir pergunta, abrir Conversas e fazer uma pergunta.
- **Destaque (celular):** no filtro "Precisam de ajuda", as perguntas sem resposta passam uma a uma no mural "Ninguém respondeu ainda", com "1 de N" sobre as já carregadas. "Eu conheço alguém" abre a pergunta e "Não conheço" vai à próxima, só neste aparelho. "Eu conheço alguém" já abre a pergunta na escolha do negócio. Com mais de uma família seguindo, o cartão diz "N famílias querem saber.". Abaixo vêm "Já têm resposta" e "Também esperam resposta".
- **Perguntas que sempre voltam:** trilho abaixo do destaque (no computador, acima da lista), só no recorte inicial e fora da lista lateral. Sem pergunta que entre, ou com falha de leitura, a seção não aparece (R15).
- **Topo e Criar (celular):** a lupa abre a busca no próprio topo; perguntar fica no botão flutuante "Criar", com as mesmas ações do computador.
- **Nenhuma pergunta na cidade:** sem abertas, sem resolvidas e sem perguntas da própria pessoa, a busca, os filtros e o Criar somem e ficam "Nenhuma pergunta ainda" e "Fazer a primeira pergunta". As abas continuam, pois são o caminho até os Desapegos. A tela não promete anonimato: o app mostra quem perguntou.
- **Estados:** carregando com esqueleto, vazio com próximo passo por filtro, erro recuperável, sem conexão, sem permissão com saída pela entrada e erro de releitura avisando sem apagar a lista.

### Pergunta

- **Mostra:** barra com Voltar que ganha o título quando ele sai da tela ao rolar, "assunto · Resolvida", grupo de origem (quando houver), título, detalhes, autoria e hora, respostas com marca de editada e de resolução (a própria com fundo de destaque) e a caixa de resposta presa embaixo.
- **Seguir:** o sino na barra é o mesmo registro de salvar (R7) e quem segue recebe aviso de resposta. Não aparece na própria pergunta, a não ser que ela já esteja salva.
- **Quem segue:** ao lado da hora, "N segue" ou "N seguem" quando há alguém (R14).
- **Indicar um negócio:** acima do campo de resposta. Abre "Quem você indica?", com os do assunto, os que a pessoa salvou e os outros, e a busca; se não houver, leva a sugerir um negócio. O escolhido aparece acima do campo e dá para tirar. Só com o negócio, a resposta sai como "Indico este negócio.". Na resposta, o cartão abre a página do negócio e tem "Mandar no WhatsApp" (R13).
- **Responder:** a caixa começa com uma linha e cresce com o texto; Enter envia e Shift+Enter quebra a linha. A linha de apoio diz que o nome aparece, pede mais texto abaixo de 5 caracteres e conta perto de 2000. Depois de enviar, a tela desce até a resposta nova.
- **Sem resposta:** quem perguntou vê "As famílias de <cidade> já podem responder", "Enviar para alguém" e até três negócios que falam do serviço pedido, que abrem a página do negócio e, quando ele tem celular visível para a pessoa, "Chamar" no WhatsApp. Os outros veem "Ninguém respondeu ainda", "Enviar para quem sabe" e "Já usou algum destes?", que põe o negócio na resposta. A tela não promete que a equipe procura um nome nem que alguém foi avisado.
- **Resolver:** com resposta de outra pessoa, quem perguntou vê "Alguma resposta resolveu?" ("Ainda não" fica guardado neste aparelho e sai com a conta). Marcar como resolvida e reabrir também ficam no menu, e o aviso tem Desfazer.
- **Ações:** seguir, compartilhar, responder, editar e excluir o que é próprio, gerenciar em Você, marcar a resposta que resolveu, resolver sem resposta, reabrir e denunciar o que é de outra pessoa. No computador a lista fica ao lado a partir de 62,5 rem (a medida em rem faz a letra maior voltar a uma coluna); no celular é tela cheia com Voltar que preserva a lista, os filtros e a rolagem. A lista lateral troca a pergunta aberta com as setas (usando `replace`), Esc fecha, o item aberto fica com `aria-current` e cada coluna guarda a própria rolagem; cruzar o corte preserva a rolagem nos dois sentidos. Setas e Esc não descartam texto em edição de resposta, resposta em escrita ou formulário alterado no detalhe; trocar pela seta mantém o foco na linha da lista e clicar ou Enter leva ao título. Com a lista ao lado, Fechar e Esc voltam à lista da mesma seção; no celular o Voltar não muda. Voltar usa o histórico quando a origem é interna e vai direto à lista quando não é, ou à origem atualizada quando o filtro mudou na lateral; excluir usa `replace` e limpa o cache; o foco vai à linha de origem ao voltar (inclusive quando a pergunta foi aberta por um resultado da busca) e ao título ao abrir a pergunta.
- **Estados:** carregando, não encontrada (404), sem permissão (403), erro com tentar de novo, sem conexão, pergunta sem resposta e resposta removida pela moderação. Com dado em cache, só 401/403/404 trocam a tela; outra falha mantém a conversa e avisa com tentativa.

### Perguntar

- **Mostra:** no celular, uma folha por cima da Comunidade; no computador, uma página. Campo da pergunta com começos prontos ("Alguém indica…", "Procuro…"), detalhes atrás de "Adicionar detalhes" e, depois de escrever, o assunto da lista fechada já sugerido pelo texto.
- **Talvez já tenha resposta:** um cartão com uma pergunta parecida que já tem resposta e até dois negócios que falam do serviço, com "Chamar" no WhatsApp quando o celular é visível para a pessoa. Texto que começa com "Procuro" vira pedido ("Publicar pedido") e mostra até dois desapegos parecidos. Serviço não reconhecido não traz negócio.
- **Ações:** publicar, abrir uma sugestão e fechar; o rascunho continua ao voltar.
- **Estados:** rascunho restaurado por conta, envio em curso, falha com texto preservado e publicação levando à pergunta nova.

## Critérios de aceite

- Filtro e busca sobrevivem à recarga e ao Voltar de uma pergunta; filtro inválido na URL cai no padrão; `?q=1e2` volta como o texto digitado, não como número. Voltar devolve o foco à linha de origem, com ou sem busca, e a rolagem da lista é restaurada na volta.
- Na lista lateral, trocar busca ou filtro não sai da pergunta nem perde o campo; abrir outra pergunta repassa a mesma origem atualizada.
- Ver mais pagina até o cursor terminar e não repete pergunta entre páginas. A busca avisa ao chegar ao limite de 20.
- Envio que falha mantém o texto; toque duplo gera uma única chamada, e a trava compartilhada por conta e pergunta sobrevive a sair e voltar da tela. Resposta que chega depois de sair não navega (publicar e excluir). O rascunho de resposta separa conta e pergunta, não expira em 5 min e some ao sair da conta; o de perguntar não passa para outra conta e some ao sair.
- 403 mostra sem permissão com saída, 404 mostra pergunta não encontrada e falta de conexão (inclusive consulta pausada sem dado) mostra o estado próprio com "Tentar de novo".
- A autoria vê editar e excluir na pergunta e na resposta; outra conta vê só denunciar. O caso negativo prova que a outra conta não recebe editar nem excluir.
- Tocar no nome de outra pessoa abre o perfil dela e Voltar retorna à mesma pergunta; tocar no título continua abrindo a pergunta; o próprio nome e autoria sem id não são botões.
- Citar um negócio na resposta mostra o cartão à outra conta, sem telefone na resposta da API nem no link do WhatsApp; dono, família com indicação retirada, negócio de outra cidade ou removido são recusados.
- Seguir por outra família aumenta o número; seguir na família de quem perguntou não muda; quem não lê a pergunta não recebe número.
- Negócio sem celular visível para a pessoa não mostra "Chamar".
- Rascunho salvo na conta A não aparece na conta B do mesmo aparelho.
- Salvar mantém uma trava por conta e pergunta, cancela leituras em voo antes da alteração otimista, não inventa salvas não carregadas e invalida ao terminar; o botão de cada linha identifica a pergunta e só o botão tocado mostra carregamento.
- A cadeia lista filtrada, Perguntar, pergunta parecida, Voltar, Voltar preserva os filtros; excluir sai com `replace` e remove o cache.
- Publicar uma pergunta acima ou abaixo dos limites é recusado no campo antes do envio.
- Abrir a Comunidade em `?aba=desapegos` mostra a aba Desapegos com os filtros na URL; a aba Perguntas volta a `/comunidade`.
- Provar em 1024, 1366 (768 e 600 de altura) e 1920, e com texto a 200%, que a lista fica ao lado da conversa (22,5 rem; 25,75 rem a partir de 75 rem), que setas e Esc trocam e fecham, que o item aberto tem `aria-current`, que a URL manda (link direto e recarregar abrem com a lista ao lado) e que a rolagem de cada coluna é restaurada; em 375 e 768 é uma coluna com Voltar, sem mudança visual.

## Fora do escopo

- Voto "Útil" na resposta: vedado pela D4 do ADR-20260909 (sem reação em resposta de recomendação). Só entra com nova decisão do dono.
- Fila sem conexão: o servidor não oferece essa capacidade para perguntas.
- Desapegos: especificação própria em [F06 — Desapegos](F06-desapegos.md).
- Link do verbete no Guia: rota de outro lote; fica como texto até existir.
- Perguntas fixas que juntam mais de uma pergunta numa página própria e "Apareceu para você": sem leitura no servidor de perguntas.
