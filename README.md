<p align="center">
  <img src="public/assets/logo.png" width="140" alt="Logo do Pato Debugger">
</p>

# Pato Debugger

Um jogo gratuito de física em visão isométrica de ângulo único, em português do Brasil e com suporte offline, feito para quem trabalha ou estuda tecnologia. Lance um pato de borracha a partir da porta USB para eliminar bugs em uma placa-mãe repleta de peças interativas e reações em cadeia, sem propaganda e sem cara de aula disfarçada.

## Para quem é

- **Pessoa de tecnologia numa pausa:** quer rir e relaxar por alguns minutos entre tarefas, sem anúncios.
- **Caçador de recordes:** quer encontrar o lançamento perfeito, provocar a maior reação em cadeia e superar a própria marca.
- **Autor de fases novas:** quer criar novas fases e confirmar que todas têm solução válida antes de publicar.

## O que já dá para fazer

- **Placa isométrica responsiva:** jogar em placas `10×10` e `14×14` em visão isométrica de ângulo único, com ordenação correta de profundidade e adaptação automática para celular e computador, nos temas claro e escuro.
- **Mira por toque/mouse e teclado:** puxar o pato a partir da porta USB (ou ajustar direção e força em 20 níveis pelo teclado com `←/→`, `↑/↓`, `Shift`, `Espaço/Enter` e `R`), com linha-guia até a primeira batida e marca da última mira.
- **Peças interativas da placa-mãe:** usar dissipadores para ricochetes, estourar capacitores em cadeia (em batidas fortes), ganhar impulso na tecla mecânica, aproveitar o empurrão da ventoinha e lidar com o freio da pasta térmica.
- **Bugs e Funcionalidade:** eliminar bugs comuns (1 golpe), bugs teimosos (2 golpes com indicação visual de dano) e bugs intermitentes (alternando entre visível e sumido a cada 2 segundos, mas atingíveis por explosão), desviando da Funcionalidade com crachá (que desconta 200 pontos sem precisar ser removida).
- **Pontuação e estrelas:** somar pontos crescentes por lançamento, ganhar bônus por patos economizados e conferir o cartão de resultado com 1 a 3 estrelas.
- **Efeitos visuais e fluidez automática:** faíscas, fumaça, parafusos e penas do pato proporcionais à força da batida, tremor breve e câmera lenta em grandes reações em cadeia (respeitando a preferência de movimento reduzido do aparelho) e redução automática de partículas em caso de engasgo, sem alterar a física.

## Como é feito

Jogo web estático construído em **JavaScript** com **Phaser 4** (física em passo fixo de 60 Hz), empacotado com **Vite**, testado com **Vitest** e preparado para publicação gratuita no **GitHub Pages**.

```text
app/
  index.html
  vite.config.js
  vitest.config.js
  public/assets/        # logo, ícone e fontes locais (woff2)
  src/
    main.js             # inicialização do Phaser e montagem do HUD
    style.css           # tokens visuais claro/escuro e layout do HUD
    data/               # definição das placas demonstrativas
    logic/              # regras puras (projeção isométrica, mira, física e pontuação)
    scenes/             # cena principal da placa isométrica
    ui/                 # controles HTML, placar e cartão de resultado
  tests/                # testes automatizados Vitest
```

## Como rodar localmente

```bash
npm install
npm run dev
```

Outros comandos úteis:

- **Testes:** `npx vitest run`
- **Lint:** `npx eslint .`
- **Build de produção:** `npm run build` (e conferência com `npm run preview`)

## Versão atual

Em construção (`v0.1.0` — acompanhe as novidades em [CHANGELOG.md](CHANGELOG.md)).

## Este projeto foi criado com Urdume

<a href="https://github.com/gustavoguanabara/urdume"><picture><source media="(prefers-color-scheme: dark)" srcset="urdume/imgs/urdume-flat-light.png"><img src="urdume/imgs/urdume-flat-dark.png" width="80" align="left" alt="Símbolo do Urdume"></picture></a>

Este projeto foi especificado e construído com o **Urdume**, uma estrutura para criar software conversando com agentes de IA, com a especificação antes do código. O Urdume foi criado pelo professor Gustavo Guanabara, do Curso em Vídeo. [Conheça o Urdume](https://github.com/gustavoguanabara/urdume).

<br clear="left">
