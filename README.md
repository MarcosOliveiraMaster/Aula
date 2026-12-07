# Sistema de apresentações

Site para **ler, apresentar e editar** apresentações em HTML — textos, tamanho das figuras e notas do apresentador.

A apresentação **Nova Palestra Master** (25 slides) já vem incluída.

## O que dá para fazer

| Tela | Endereço | Para quê |
| --- | --- | --- |
| Biblioteca | `#/` | Lista as apresentações, importa arquivos (.html ou .json), cria, duplica, exclui e baixa. |
| Editor | `#/editar/<id>/<slide>` | Clique num texto para editar; tamanho, negrito e cor da letra. Clique numa figura para redimensionar (cantos ou controle deslizante), arrastar ou trocar a imagem. Clique na tela de um mockup (celular, tela) para colocar imagem, vídeo ou link do YouTube/Vimeo. Adiciona caixas de texto e imagens, cria/duplica/move/exclui slides e escreve as **notas do apresentador**. |
| Apresentação | `#/apresentar/<id>/<slide>` | Tela cheia para a plateia, **com as animações originais**. No topo, uma barra de progresso dividida por slide: cada parte tem um botão numerado e mostra o título ao passar o mouse. Setas/clique avançam, `F` tela cheia, `B` tela preta, `P` abre o modo apresentador, `Esc` volta ao editor. |
| Modo apresentador | `#/apresentador/<id>/<slide>` | Três colunas: slide atual; próximo e o seguinte; notas na lateral (podem ser **adicionadas, editadas e salvas** aqui). Cronômetro e relógio. Fica sincronizado com a tela da plateia. |

Tudo é salvo automaticamente no navegador (IndexedDB). Para levar a outro computador:

- **Projeto (.json)**: abre de novo no sistema, com notas e versão original de cada slide.
- **HTML**: uma página única, pronta para apresentar em qualquer navegador (setas, `F` tela cheia, `N` mostra as notas, imprime um slide por página).

## Animações

As animações ficam guardadas no próprio HTML de cada slide, por isso continuam valendo depois de editar
textos ou figuras (e em slides duplicados):

- `data-motion` — entrada gravada da palestra original (quadro a quadro: surgir, subir, "pop", marca-texto, barras, gráfico de rosca, linhas do mapa…);
- `data-count` — número que conta a partir de zero;
- `data-loop` — movimento contínuo (manchas do fundo, onda no mapa);
- `data-fx="typing"` / `data-fx="rotate"` — texto que se digita (cada frase é um `<span data-phrase>`, editável) e dicas que giram;
- `data-anim="fade-up"` — entrada simples, usada nas caixas de texto e imagens novas.

O motor fica em `client/src/palestra/motion.ts` e também vai junto no HTML exportado.

Ao mudar a apresentação incluída, aumente `version` em `BUNDLED` (`store.ts`) e no `deck.json`: o navegador
troca a cópia salva pela nova e guarda a anterior como "cópia de segurança".

## Galeria de imagens sugeridas

Os botões **Imagem**, **Trocar a imagem** e **Imagem ou vídeo** (tela do mockup) abrem uma galeria com as
imagens de `client/public/palestras/galeria/` (personagens sem fundo), além da opção de escolher do computador.
Para incluir outra sugestão, coloque o arquivo na pasta e acrescente uma linha em `galeria.json`
(`src`, `label`, `w`, `h`). Ao trocar a imagem de uma figura, a altura é mantida e a proporção se ajusta à nova imagem.

As notas do apresentador aceitam formatação (negrito, itálico, lista numerada, tópicos e subtópicos com Tab/Shift+Tab)
e ficam guardadas como HTML simples. As notas da apresentação incluída vêm do roteiro da palestra (fala, sobre e indicadores de cada tópico).
Os slides 24 a 29 trazem o minicurso "IA na prática docente" (landing pages de revisão e atividades mobile)
e os slides 30 a 34, boas práticas com crianças com TDAH e autismo.

## Como a apresentação incluída foi preparada

O arquivo original era um app React compilado (um slide por vez, com animações). Cada slide foi
renderizado e copiado como HTML, com as animações gravadas quadro a quadro: `client/public/palestras/nova-palestra-master/deck.json`
(CSS + slides) e as figuras em `img/`. A importação de arquivos `.html` no próprio site faz o mesmo
processo no navegador: abre o arquivo, avança slide por slide e copia cada um.

## Desenvolvimento

```bash
pnpm install
pnpm dev      # servidor local
pnpm build    # gera dist/public (publicado no GitHub Pages)
```

Código do sistema: `client/src/palestra/`. O conteúdo anterior do site (áreas de estudo) continua em `estudos/`, `5ano/`, `agua/` e `geo2/`.
