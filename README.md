# Sistema de apresentações

Site para **ler, apresentar e editar** apresentações em HTML — textos, tamanho das figuras e notas do apresentador.

A apresentação **Nova Palestra Master** (25 slides) já vem incluída.

## O que dá para fazer

| Tela | Endereço | Para quê |
| --- | --- | --- |
| Biblioteca | `#/` | Lista as apresentações, importa arquivos (.html ou .json), cria, duplica, exclui e baixa. |
| Editor | `#/editar/<id>/<slide>` | Clique num texto para editar; tamanho, negrito e cor da letra. Clique numa figura para redimensionar (cantos ou controle deslizante) e arrastar. Adiciona caixas de texto e imagens, cria/duplica/move/exclui slides e escreve as **notas do apresentador**. |
| Apresentação | `#/apresentar/<id>/<slide>` | Tela cheia para a plateia: setas/clique avançam, `F` tela cheia, `B` tela preta, `P` abre o modo apresentador, `Esc` volta ao editor. |
| Modo apresentador | `#/apresentador/<id>/<slide>` | Slide atual, próximo slide, cronômetro, relógio e notas — que também podem ser **adicionadas, editadas e salvas** aqui. Fica sincronizado com a tela da plateia. |

Tudo é salvo automaticamente no navegador (IndexedDB). Para levar a outro computador:

- **Projeto (.json)**: abre de novo no sistema, com notas e versão original de cada slide.
- **HTML**: uma página única, pronta para apresentar em qualquer navegador (setas, `F` tela cheia, `N` mostra as notas, imprime um slide por página).

## Como a apresentação incluída foi preparada

O arquivo original era um app React compilado (um slide por vez, com animações). Cada slide foi
renderizado e copiado como HTML estático: `client/public/palestras/nova-palestra-master/deck.json`
(CSS + slides) e as figuras em `img/`. A importação de arquivos `.html` no próprio site faz o mesmo
processo no navegador: abre o arquivo, avança slide por slide e copia cada um.

## Desenvolvimento

```bash
pnpm install
pnpm dev      # servidor local
pnpm build    # gera dist/public (publicado no GitHub Pages)
```

Código do sistema: `client/src/palestra/`. O conteúdo anterior do site (áreas de estudo) continua em `estudos/`, `5ano/`, `agua/` e `geo2/`.
