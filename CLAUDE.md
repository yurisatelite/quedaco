# QUEDAÇO — contexto para Claude Code

Este repositório contém um módulo comunitário de Foundry VTT para Skyfall RPG. Leia `README.md` e `docs/COBERTURA.md` antes de alterar código.

## Ambiente confirmado

- Foundry VTT 13 build 351.
- Sistema `skyfall` 1.0.1.
- Mundo oficial remoto: **Skyfall RPG**.
- O módulo antigo `skyfall-yuri-criador` foi substituído por `quedaco`.
- O código local é a fonte de verdade. Não edite diretamente os arquivos do servidor.

## Onde as coisas moram

Tudo do QUEDAÇO vive dentro de `E:\RPG\QUEDACO` (antes o repositório ficava solto em `E:\CODEX-RPG`):

- `E:\RPG\QUEDACO\modulo` — **este repositório**. Abra esta pasta no Claude Code.
- `E:\RPG\QUEDACO\quedaco` — clone de publicação (o `.git` que vai para o GitHub). Este repositório não tem `remote`.
- `E:\RPG\QUEDACO\Versões do módulo` — pacotes já publicados.
- `E:\RPG\QUEDACO\quedaco-npcs-de-venda` — **módulo independente do vendedor** (repositório próprio). Não edite daqui: o QUEDAÇO só lê a flag dele (`src/vendors.mjs`, `docs/T30-VENDEDORES-RECONHECIDOS.md`). Existem ainda `personagens-skyfall-rpg` (criador) e `jornal-da-queda`, também independentes.
- `E:\RPG\QUEDACO\tokens-*`, `npcs`, `Monstros`, `*.zip` — assets da mesa, fora do git.
- `modulo\.local` — trabalho local fora do git: macros da mesa, texto extraído do livro, índices de token, `fichas-para-casar.json`.

Os utilitários de `tools/` acham a raiz sozinhos (`tools/raiz.mjs`); não volte a chumbar caminho absoluto neles.

## Regras de trabalho

1. Não invente regras, campos ou opções. Confira `E:/RPG/Skyfall RPG - Livro Básico DIGITAL 1.25.pdf` e o esquema local em `C:/Users/YURI/AppData/Local/FoundryVTT/Data/systems/skyfall`.
2. Não copie textos extensos nem imagens do livro para o repositório. O módulo lê conteúdo dos compêndios autorizados da mesa.
3. Não crie, edite ou exclua Atores do mundo oficial durante desenvolvimento. Testes integrados devem parar antes da criação da ficha, salvo instrução expressa do Yuri.
4. Preserve compatibilidade com Foundry 13 e Skyfall 1.0.1 até uma migração deliberada.
5. Use `rg` para buscas. Faça mudanças pequenas e verificáveis.
6. Rode `npm test` e `npm run package` antes de considerar a alteração pronta. Mexeu em `styles/*.css`, rode também `npm run lint:css`.
7. Aumente `module.json.version` e `package.json.version` somente ao preparar uma versão instalável.
8. Não publique a fonte Noka em repositório público sem confirmar sua licença de redistribuição.
9. **Pesquisa funda vira documento antes de fechar a tarefa.** Sempre que reabrir o
   sistema Skyfall, um compêndio, ou explorar uma área do módulo a fundo pra entender
   "como isso funciona por dentro", registre o que descobriu em
   `docs/REFERENCIA-SKYFALL.md` (fato do sistema, quase nunca muda) ou
   `docs/MAPA-DO-MODULO.md` (fato do módulo, arquivo/função por área) antes de considerar
   a tarefa pronta — não só no código e na mensagem de commit. O objetivo é que a próxima
   vez que alguém mexer naquela área — humano ou modelo — não precise repetir a mesma
   investigação. Pedido do Yuri em 17/09/2026: "a gente vai criar uma estrutura para que
   cada vez mais a gente faça menos esforço".

10. **CSS novo do painel da Mestra segue [docs/DESIGN-SISTEMA-VISUAL.md](docs/DESIGN-SISTEMA-VISUAL.md).** Espaçamento em escala de 4/8px, rótulo+campo sempre com gap explícito, chip neutro por padrão e cor plena só quando ativo, card de lista com altura de faixa de selos limitada. Pedido do Yuri em 23/09/2026, depois de ver a tela cheia de inconsistência que ele não sabia como nomear nem corrigir sozinho.

## Antes de explorar código pra uma feature nova

Confira **[docs/MAPA-DO-MODULO.md](docs/MAPA-DO-MODULO.md)** — provavelmente já tem uma
linha dizendo qual arquivo/função cuida daquela área, os testes e o que falta. Pra campo
do sistema Skyfall (perícia, idioma, tamanho, tipo de Item...), **[docs/REFERENCIA-SKYFALL.md](docs/REFERENCIA-SKYFALL.md)**.
Pra saber o que existe *no mundo agora* (NPCs, guildas, região), não dá pra ler código —
ver **[docs/COMO-CONSULTAR-O-MUNDO.md](docs/COMO-CONSULTAR-O-MUNDO.md)**. Pra regra de organização visual (espaçamento, chip, card), **[docs/DESIGN-SISTEMA-VISUAL.md](docs/DESIGN-SISTEMA-VISUAL.md)**.

## Arquitetura

- `src/app.mjs`: `CampaignApp`, a janela ApplicationV2 do painel da Mestra (abas, mapa, cliques). **A criação de personagens não fica aqui**: ela mora só no módulo `quedaco-personagens-skyfall-rpg` (removida do principal em 0.18.2).
- `src/catalog.mjs`: catálogo canônico dos compêndios; itens soltos de Mundo ficam fora.
- `src/rules.mjs`: regras puras que o painel usa (modificador, moedas, preço, antecedentes).
- `src/adapter.mjs`: único ponto que cria ou atualiza documentos do Foundry.
- `src/library.mjs`: painel da Mestra (NPCs, Guildas, Mapa, Monstros, Itens, Imbuir, Quests). Arquivo grande; toda ação da interface passa por `CampaignLibrary.action(op,id,data)`, e `openOps` lista o que o jogador pode disparar.
- `src/npcs.mjs`: flag `flags.quedaco.npc`, papéis, visibilidade e vínculos entre NPCs.
- `src/negotiation.mjs`: atitude, condições de desconto do livro, pechincha e revenda.
- `src/book-*.mjs`: índices de consulta transcritos do livro (mundo, itens, monstros, sigilos, heranças). Dado de referência, nunca regra nova.
- `src/battle-*.mjs` + `src/panels/battle.mjs`: calculadora de batalha da Mestra (regras do livro, estimativa, simulação, sugestões). Mapa em `docs/MAPA-DO-MODULO.md`, uso em `docs/BATALHA-CALCULADORA.md`, precisão em `docs/BATALHA-VALIDACAO.md`. Se `quedaco-batalha` (antigo) estiver ativo, ela não se registra.
- `src/images.mjs`: resolve imagem por convenção de pasta + nome, com JSON de exceções.
- `styles/creator.css`: identidade visual Noka e azul-ciano.
- `styles/library.css`: estilos do painel da Mestra.
- `tests/`: testes Node sem dependência do Foundry em execução.

## Comandos

```powershell
npm test
npm run package
npm run release
npm run lint:css
```

O pacote resultante fica em `dist/quedaco-<versão>/quedaco`. `npm run release` também cria o ZIP com `module.json` na raiz, pronto para uma release. Para instalação manual, envie somente a pasta `quedaco` para `Data/modules`.

## Estado funcional

- Versão do repositório: **0.10.0** (`module.json` e `package.json`), fechada em 22/09/2026. As macros de `.local/` importam do módulo **instalado** no Foundry, que pode estar atrás do repositório — confira o que está publicado antes de uma macro depender de código novo.
- O módulo antigo está desativado no mundo oficial.
- **O painel é só da Mestra** (T29, 13/10/2026): jogadores não abrem o painel nem veem abas "liberadas" — só chegam ao vendedor pelo token no mapa (T28, `docs/T29-PAINEL-SO-DA-MESTRA.md`). A criação de personagens mora no módulo separado. Abas da Mestra: NPCs, Guildas, Mapa, Monstros, Itens, Quests; o Imbuir fica guardado atrás do ⋯.
- A progressão 1–12 usa os benefícios registrados nos documentos do sistema. Escolhas descritas apenas em prosa ainda exigem implementação e conferência individual.
- Canal de atualização publicado em `https://github.com/yurisatelite/quedaco`. Siga `docs/ATUALIZACOES.md`: pacote público inclui Outfit/OFL e exclui Noka. Não substitua arquivos de versões publicadas; aumente a versão e publique nova release.

## Quem está executando

Desde 15/09/2026 a fila é executada pelo **Codex**: o Claude estrutura, o Codex executa,
o Yuri confirma. A rodada atual é **`docs/COMANDO-CODEX-12.md`** (Conversa: diálogo do vendedor e conversa de cena — especificação em `docs/T28-DIALOGO-DE-VENDA.md`). A 11 (`COMANDO-CODEX-11.md`, montar os mapas — `docs/T26-MONTAR-MAPAS.md`) segue aberta, em pausa na Tarefa 3: regras, tarefas em ordem, o que fica com o Yuri e o diário do que foi executado (seção 4) — **leia-o antes de retomar qualquer coisa**. As rodadas 8, 9 e 10 (`COMANDO-CODEX-8.md` a `COMANDO-CODEX-10.md`) estão encerradas e ficam como histórico.

## Entrega de uma mudança

Informe ao Yuri: comportamento alterado, arquivos principais, testes executados e qualquer parte ainda não confirmada dentro do Foundry. Não envie arquivos ao servidor nem publique releases sem autorização explícita para aquela versão.
