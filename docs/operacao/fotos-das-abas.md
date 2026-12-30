---
titulo: Fotos das abas do app
dono: Juan
conferido_em: 2026-12-25
---

# Fotos das abas do app

## Quando usar

O passo "Fotos das abas do app" do CI ficou vermelho, ou você mudou de propósito a aparência de
Explorar, Comunidade, Negócios ou Você. O teste (`tests/visual/abas.spec.ts`) compara oito fotos
(cidade vazia e com conteúdo) com `tests/visual/referencias/`.

## Antes de começar

Linux (ou WSL) com Docker e `npx pnpm@11.18.0 install` feito. O teste roda na imagem oficial do
Playwright na versão fixada no `package.json`; foto tirada fora dela não serve de referência.
Não usa Supabase.

## Passos

1. Rode `npx pnpm@11.18.0 test:visual`. A diferença fica em `test-results/visual/`
   (no CI, no artefato `playwright-artifacts`).
2. Se a mudança não era esperada, corrija a tela. Não atualize a referência.
3. Se era esperada, rode `npx pnpm@11.18.0 test:visual --update-snapshots`.
4. Abra cada PNG alterado, compare com o protótipo e faça o commit no mesmo PR.

Ao subir a versão do `@playwright/test`, atualize as referências no mesmo PR.

Sem máquina Linux: baixe o artefato do CI e copie cada `*-actual.png` sobre a referência de mesmo
nome, depois de olhar a imagem.

## Como saber que deu certo

`npx pnpm@11.18.0 test:visual` termina com 12 testes aprovados: as oito fotos e os quatro
de `tests/visual/aviso-e-conexao.spec.ts` (aviso rápido e volta da internet).

## Se der errado

- "chamada de API sem resposta simulada": a tela passou a pedir uma rota nova; acrescente a
  resposta sintética em `respostas()`, no teste.
- Docker indisponível: inicie o serviço do Docker.
