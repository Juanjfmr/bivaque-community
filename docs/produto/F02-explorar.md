---
jornada: F02
titulo: Explorar e busca
status: rascunho
conferido_em: 2026-12-23
---

# F02 — Explorar e busca

## Objetivo

Quem tem conta vê o começo da cidade na aba Explorar e busca conteúdo em perguntas, grupos, desapegos, negócios e guia. A busca guarda os termos usados só no aparelho e só para a conta atual.

## Regras

- **R1.** Explorar e Busca exigem sessão: a entrada manda ao passo da entrada, o visitante vê o convite para entrar e a API recusa sem sessão.
- **R2.** O escopo da conta entra na chave de cache do Início e da Busca e na chave dos recentes no aparelho: uma conta nunca lê dado ou busca recente de outra.
- **R3.** A cidade e o bairro vêm da sessão no servidor; a tela não envia cidade.
- **R4.** A lente Bairro só aparece quando o perfil tem bairro e só filtra os desapegos (anúncios). Perguntas, eventos, negócios e grupos continuam da cidade.
- **R5.** Trocar de lente mantém os dados anteriores da mesma conta na tela enquanto a lente nova carrega.
- **R6.** A luz da cena sai da hora local do aparelho e é reconferida a cada minuto: noite antes das 5h e a partir das 18h30, cedo das 5h às 7h e das 17h às 18h30, dia das 7h às 17h.
- **R7.** A cena carrega só a foto da luz atual; com movimento reduzido as pétalas ficam paradas.
- **R8.** Os recentes aceitam até 5 termos, sem repetir ignorando caixa e acento, e são gravados só no Enter, no toque de um recente ou ao abrir um resultado.
- **R9.** Termo de busca precisa ter de 2 a 100 caracteres, ao menos uma letra ou número e nenhum caractere de controle; fora disso a tela não consulta e mostra o pedido de ao menos duas letras.
- **R10.** A URL da Busca guarda o termo em `q` (lê também `search`); termo inválido abre a busca vazia.
- **R11.** Digitar espera 300 ms antes de trocar o termo e o endereço; o Enter busca na hora. A consulta cancela o termo anterior e resultado antigo não cobre o termo novo.
- **R12.** A primeira página falha e troca a tela por erro com tentar de novo; falha ao carregar a página seguinte mantém os itens e mostra o aviso junto de "Ver mais", tentando só a página seguinte.
- **R13.** Páginas do Início são juntadas sem repetir item; negócios, grupos e chegada vêm só da primeira página.
- **R14.** Toda contagem exibida vem do servidor; sem dado não há número inventado.

## Telas e estados

### Explorar (`/app/`)

- **Mostra:** cena da rua sob a luz da hora, nome da cidade como h1 e botão de avisos; ao rolar mais de 24 px, topo compacto fixo com cidade, busca e avisos. Abaixo: "Do que você precisa hoje?", campo de busca, dez atalhos de grupo, cartão Minha Mudança quando há chegada recente, perguntas, negócios, desapegos, eventos e seus grupos. No computador as seções se dividem em duas colunas.
- **Ações:** abrir a Busca pelo campo ou pela lupa do topo; atalho de grupo abre a aba Negócios com `?grupo=<id>`; cartão de chegada abre o guia; pergunta, negócio, desapego, evento e grupo abrem sua rota; pílulas Cidade/Bairro trocam a lente; "Ver na cidade" volta à lente Cidade; "Ver todas" abre a Comunidade; "Ver mais" carrega a página seguinte.
- **Estados:** carregando com esqueleto; vazio geral na lente Cidade quando as cinco seções vêm vazias, com "Buscar na cidade"; vazio curto dos desapegos por lente; erro com tentar de novo; sem conexão com aviso próprio; sem permissão pela guarda da aba.
- **Perguntas:** a primeira sem resposta fica em destaque; as outras sem resposta aparecem até 3 em "Esperando resposta", só com o título; as respondidas aparecem até 3 em "Já têm resposta", com a contagem de respostas.

### Busca (`/app/busca`)

- **Mostra:** topo fixo com Voltar e campo "Buscar em tudo"; sem texto, os recentes (ou a frase do que dá para buscar); com termo, blocos Negócios, Perguntas, Desapegos, Grupos e Guia, só com os que têm item.
- **Ações:** digitar atualiza o endereço após a espera; Enter busca na hora e grava o recente; tocar num recente busca e grava; apagar um recente; "Limpar" apaga todos; abrir resultado grava o termo e leva à rota do item; "Ver negócios" leva aos negócios da cidade.
- **Estados:** sem texto mostra recentes ou próximo passo; termo curto pede ao menos duas letras; carregando com esqueletos de linha; sem resultado diz o termo e oferece "Ver negócios"; erro com tentar de novo; sem conexão com aviso próprio; sem permissão pela guarda da aba.

## Critérios de aceite

- Provar que conta diferente não lê Início nem recentes da conta anterior (caso positivo e negativo).
- Provar que a lente Bairro some sem bairro, filtra só desapegos e mantém a seção com pílulas e vazio curto quando não há anúncio.
- Provar que a falha da página seguinte mantém os itens e que o erro da primeira troca a tela.
- Provar que termo inválido não consulta e que o recente só é gravado no Enter, no toque ou ao abrir resultado.
- Provar que a cena escolhe a luz pela hora e que o ícone desenha com `viewBox` 0 0 960 960.

## Fora do escopo

- Voz na busca, saudação com nome e ranking por IA não existem nesta entrega.
- A tela Negócios que lê `?grupo=` e as telas de destino (pergunta, negócio, anúncio, evento, grupo, avisos, guia, Comunidade) pertencem às suas próprias jornadas.
