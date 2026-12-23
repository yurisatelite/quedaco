# Mapa do módulo — por funcionalidade

## Filtros (botão único com painel)

Todo conjunto grande de filtros usa este componente; nada de paredão de botões (regra em [DESIGN-SISTEMA-VISUAL.md](DESIGN-SISTEMA-VISUAL.md)).

| Peça | Onde |
|---|---|
| Botão "Filtros" com contador e painel | [filter-popover.mjs](../src/filter-popover.mjs) — `filterPopover, refreshFilterCount, captureFilterFocus, restoreFilterFocus, installFilterPopovers` |
| Visual | [filter-popover.css](../styles/filter-popover.css) |
| Quem usa | calculadora ([panels/battle.mjs](../src/panels/battle.mjs)), Monstros e Guildas ([library.mjs](../src/library.mjs)) |
| Testes | [filter-popover.test.mjs](../tests/filter-popover.test.mjs) |

## Calculadora de batalha (dados em `docs/BATALHA-CALCULADORA.md`)

Só da Mestra, módulo `quedaco` (não é módulo à parte). Entra pelo botão nos controles de token e pelo botão "Montar batalha" da aba Atores. Se o módulo antigo `quedaco-batalha` estiver ativo, a nova não registra nada.

| Peça | Onde |
|---|---|
| Regras de encontro do livro (Tabelas 8-3, 8-4, 8-5, +1 Complexa a cada 3 criaturas) | [battle-rules.mjs](../src/battle-rules.mjs) |
| Modelo de combate: estimativa por médias, simulação com dados, texto de explicação | [battle-model.mjs](../src/battle-model.mjs) — `estimate, simulate, explain` |
| Fichas incompletas (avisar, tapar com mediana do ND ou deixar de fora) | [battle-data.mjs](../src/battle-data.mjs) — `buildStats, buildBaseline, prepareEnemies, assessQuality` |
| Sugestões de combate, filtros, trocar criatura | [battle-generator.mjs](../src/battle-generator.mjs) |
| Ler fichas e criar tokens/combate (só no clique, com confirmação) | [battle-foundry.mjs](../src/battle-foundry.mjs) |
| Tela (ApplicationV2 em HTML puro) | [panels/battle.mjs](../src/panels/battle.mjs); estilo [battle.css](../styles/battle.css) (prefixo `bt-`) |
| Registro (botões, API `openBattle`, guarda contra o módulo antigo) | [battle-bootstrap.mjs](../src/battle-bootstrap.mjs) |
| Testes | `tests/battle-*.test.mjs`; validação contra simulação em `battle-validation.test.mjs` (relatório em [BATALHA-VALIDACAO.md](BATALHA-VALIDACAO.md)) |
| Prévia sem Foundry, com fichas inventadas | `node tools/battle-preview.mjs 4781` ([battle-preview-runtime.mjs](../tools/battle-preview-runtime.mjs)) |

## Grupos por código/texto e população — 0.20.0

- `src/npc-population.mjs`: planNpcPopulation/stageNpcPopulation sorteiam por seed/pesos, validam escopo/legados/perfis e fixam purposeProfileId. prepareNpcGroup recebe documento JSON ou objeto e integra fila/preparação; createPreparedNpcGroup delega à criação assinada existente. Sem interface obrigatória.
- `src/npc-batch-content.mjs`: getNpcBatchInstructions().populationEngine fornece contrato, modelos e exemplo real de Maruma (local maruma, região blurghta).
- `src/npc-requests.mjs`: prévia rejeita nomes repetidos no grupo e Criador sem capability de perfil explícito. Os pedidos persistem em Journals privados; Actors só na chamada de criação.
- `tests/npc-population.test.mjs`: sorteio determinístico, escopos, pesos, ânima, pendências, duplicidade, documento → fila → Actor via API, sem cliques. Navegador: tools/test-npc-batch-ui.mjs.
- Uso: `docs/GRUPOS-NPCS-PARA-IA.md`. Sem planejamento automático de Scenes/tokens/pastas, IA interna ou demografia canônica.

## Descrição e fila de NPCs — 0.19.0 (20/10/2026)

- `src/npc-requests.mjs`: Journals privados, IDs/revisões, seleção por lote/origem, preparação, assinaturas, criação e diagnóstico. Sem segredos em settings.
- `src/npc-generation-profiles.mjs`: propostas de propósito/ânima, validação de perfis e escopo por região/localidade; importados como npcGenerationProfiles pelo Cadastro.
- `src/panels/npc-request-controls.mjs`: formulário/seleção no importador de Ambientação existente, revisão das decisões e ação de criação.
- `src/world-catalog.mjs`: preserva descrições locais, comércio, governo e pistas regionais; valida escopos dos perfis.
- `tests/npc-requests.test.mjs`: persistência/privacidade/revisão, criação selecionada, repetição e erros. `tools/test-npc-batch-ui.mjs`: teste de interface no navegador com mocks.
- Guia e diagnóstico: `docs/MOTOR-NPCS-POR-DESCRICAO.md`, `docs/DIAGNOSTICO-NUTRICAO-NPCS.md`.

## Lotes de NPCs (17/10/2026)

- `src/npc-batch-content.mjs`: formato QUEDACO-NPCS 1, conversão de texto/JSON para pacote de Ambientação, exemplo e instruções consultáveis em `api.getNpcBatchInstructions()`.
- `src/catalog-content.mjs`: parser unificado e validação dos modelos com equipe, tags, descrição, imagens e módulo de origem.
- `src/npc-models.mjs`: `previewNpcBatch` e `createNpcBatch` selecionam modelos do Cadastro por IDs/organização/ambiente e delegam ao Criador 0.1.9. Revisão do Cadastro e assinatura acompanham a criação.
- `src/panels/ambient-import.mjs`: instruções no importador existente, prévia de lote, confirmação e relatório. Fallback individual permanece para Criadores antigos.
- `tests/npc-batch.test.mjs`: documento -> Cadastro -> API do Criador, seleção/revisão e dados de equipe.
- Uso e contrato: `docs/LOTES-DE-NPCS.md`. O módulo não interpreta prosa arbitrária com IA; o assistente prepara o documento conforme o guia.

## Importação de ambientação e modelos de NPC (15/10/2026)

- `src/catalog-content.mjs`: contrato v1, JSON/TXT/MD, validação estrita de perfis,
  ambientes e modelos; não executa código nem cria Actors.
- `src/world-catalog.mjs`: `planAmbientContent`, prévia, aplicação atômica na revisão
  esperada, exportação e consultas. Repetição idêntica não grava.
- `src/panels/ambient-import.mjs`: DialogV2 de prévia/Aplicar e prévia separada para
  criar fichas; `src/panels/ambientacao.mjs` lista ambientes e modelos do catálogo.
- `src/npc-models.mjs`: ponte opcional com API `npcTemplates` do Criador independente.
  `src/adapter.mjs:catalogCreatedNpc` registra somente a ficha recém-criada.
- `src/library.mjs` lê as organizações do catálogo atual no editor de NPC.
- `tests/catalog-content.test.mjs`: dados falsos para lote, referências, repetição,
  visibilidade, validação e ponte. Falta conferir DialogV2 e criação completa no Foundry.
- Contrato e instruções: [CONTEUDO-AMBIENTACAO.md](CONTEUDO-AMBIENTACAO.md).

> Escopo ativo: [Foco da campanha — Thur Thur](FOCO-THURTHUR.md). O filtro reversível mora em `src/campaign-focus.mjs` e usa o setting `campaignFocus`.

> Índice pra achar rápido onde uma funcionalidade mora, antes de sair grepando
> `src/library.mjs` (arquivo grande, tudo passa por ele). Cada linha diz: o que é, os
> arquivos e funções principais, os testes que cobrem, e se falta algo conhecido.
>
> **Atualize esta tabela sempre que criar ou mexer numa área** — é o que faz o próximo
> pedido ("melhorar a loja", "mexer nas guildas"...) começar direto na implementação, sem
> perder uma rodada só relendo o código. Ver também `docs/PROGRESSO-MAPA-IMERSIVO.md` (a
> versão "por etapas" disto, pra uma funcionalidade grande em andamento) e
> `docs/REFERENCIA-SKYFALL.md` (o sistema por baixo, não o módulo).

## Vendedores (módulo independente — o painel só reconhece)

O vendedor é o módulo **`quedaco-npcs-de-venda`** (repositório próprio, `E:\RPG\QUEDACO\quedaco-npcs-de-venda`); o QUEDAÇO só **lê** a flag dele. Detalhes e decisão pendente: [T30-VENDEDORES-RECONHECIDOS.md](T30-VENDEDORES-RECONHECIDOS.md).

| Peça | Onde |
|---|---|
| Ler a loja de um ator, distribuição por local | [vendors.mjs](../src/vendors.mjs) — `vendorShop, isVendor, vendorDistribution, vendorLabel, vendorModuleActive` |
| Selo no cartão e quadro "Vendedores por local" | [panels/vendedores.mjs](../src/panels/vendedores.mjs); filtro em `library.mjs` (`lib-npc-vendor-filter`, `lib-npc-place-filter`) |
| Testes | [vendedores.test.mjs](../tests/vendedores.test.mjs) |

## Loja / Vendas · exemplo completo

> **Atenção (13/10/2026):** esta é a loja **antiga** do QUEDAÇO. O jogador compra pelo módulo independente de vendas; o que fazer com este código é decisão pendente do Yuri (`T30-VENDEDORES-RECONHECIDOS.md`). Não apagar sem essa decisão.

**O que é:** o Mestre marca um NPC como vendedor; jogadores compram do estoque dele
(carrinho, tudo-ou-nada) e vendem itens da própria ficha para qualquer NPC, com desconto
por atitude, condições do livro e pechincha.

| Peça | Onde |
|---|---|
| Preço nas 3 moedas | [rules.mjs:precoFormatado](../src/rules.mjs) |
| Cotação (compra/venda, atitude, condições, pechincha) | [negotiation.mjs:quote,sellQuote](../src/negotiation.mjs) |
| Compra/venda de verdade no Actor (débito, estoque, entrega) | [adapter.mjs:purchaseItem,purchaseCart,sellItem](../src/adapter.mjs) |
| Tela: abrir loja, montar carrinho, cartão do NPC vendedor | [library.mjs: openShop, cartFor, shopLineQuote, cartBlock, npcSellCard, npcGmStrip, coinNote](../src/library.mjs) (linha ~1146) |
| Ops de tela (`CampaignLibrary.action`) | `lib-cart-*` (4), mais os que abrem a ficha/loja |
| Visual | `styles/library.css` — bloco do cartão de item, carrinho, tira do GM |
| Testes | [adapter.test.mjs](../tests/adapter.test.mjs), [negotiation.test.mjs](../tests/negotiation.test.mjs) — compra debita e reduz estoque, insuficiente não altera nada, falha na entrega devolve a moeda, carrinho é tudo-ou-nada, venda paga metade do livro e credita a bolsa, venda parcial, quantidade maior que a ficha recusa |
| Doc original do pedido | `docs/T17-VENDINHAS-FASE2.md` |
| Falta conhecido | **diálogo do vendedor** (o NPC "falar", com escolhas) — pesquisa e recomendação em [T28-DIALOGO-DE-VENDA.md](T28-DIALOGO-DE-VENDA.md), decidido em 11/10/2026 e especificado; handoff em [COMANDO-CODEX-12.md](COMANDO-CODEX-12.md). De resto, nada: foi a última coisa fechada antes da 0.8.0. Se for melhorar, comece lendo a tabela de condições de desconto do livro em `negotiation.mjs` antes de mudar a conta. |

**Pra melhorar a loja amanhã:** já dá pra abrir direto `negotiation.mjs` (a conta) e
`library.mjs` na linha 1146 (a tela) sem precisar re-explorar nada.

## NPCs

| Peça | Onde |
|---|---|
| Flag do NPC (papel, local, loja, forja) | [npcs.mjs](../src/npcs.mjs) — `flags.quedaco.npc` |
| Inferir região/local pela pasta ou pelo texto | `npcs.mjs: inferRegionId, inferPlaceId, regionIdFromFolderPath` |
| Cobertura regional (arquétipos esperados x existentes) | `npcs.mjs: npcCoverage` — **a exibição na tela some na tarefa 8** |
| Cartão de NPC na tela | `library.mjs: npcCard` (aba NPCs, e reaproveitado em `npcsForLocation`) |
| Geração de NPC novo | macro `.local/Skyfall-Criador-de-Conteudo.js` (fora do git) |
| Auditoria de NPCs (só leitura, Etapa 1 do plano de NPCs) | [npc-audit.mjs](../src/npc-audit.mjs) — `auditNpc`, `auditNpcs`, `auditExport` (régua de 8 itens + avisos); tela em [panels/npc-audit.mjs](../src/panels/npc-audit.mjs); abre por "Ações em lote → Auditar NPCs" (`lib-npc-audit`, `lib-npc-audit-filter`, `lib-npc-audit-export`, `library.mjs: npcAuditReport`). Testes: [npc-audit.test.mjs](../tests/npc-audit.test.mjs). Não grava nada; o JSON exportado não leva bio, nota nem loja. Não verificado no Foundry. |
| Lotes de NPC com prévia e desfazer (Etapa 2 do plano de NPCs) | [npc-batch-guard.mjs](../src/npc-batch-guard.mjs) (puro: prévia, arquivo de desfazer); `library.mjs: autotagPlan, levelsPlan, foldersPlan, runGuardedBatch, undoBatch`; ops `lib-npc-autotag`, `lib-npc-roll-levels`, `lib-npc-folders`, `lib-npc-undo`. O lote mostra "de → para", pede confirmação, baixa `quedaco-desfazer-*.json` ANTES de gravar. Excluir NPC baixa a ficha inteira antes. Testes: [npc-batch-guard.test.mjs](../tests/npc-batch-guard.test.mjs). Também limpa vínculos órfãos (`lib-npc-links-clean`, `findOrphanLinks`; o desfazer devolve os vínculos). B4: NPC criado pelo QUEDAÇO nasce com `tokenVisible:false`; só a adoção de ficha existente usa `true` (de propósito). Não verificado no Foundry. |
| Painel que não se refaz à toa (Etapa 5 do plano de NPCs) | [panel-refresh.mjs](../src/panel-refresh.mjs) (`actorChangeAffectsPanel`, `createRefreshScheduler`); ligado em `main.mjs` (`createActor/updateActor/deleteActor`). Só refaz se mudou nome, imagem, pasta, permissão, marca do QUEDAÇO, loja do módulo vendedor, nível, biografia ou membros de guilda; junta mudanças em 300 ms. PV e recursos não refazem (a aba Monstros só vê PV novo ao reabrir). Testes: [panel-refresh.test.mjs](../tests/panel-refresh.test.mjs). Não medido no Foundry. |
| Cartão de mesa e falas do NPC (Etapa 8 do plano de NPCs; parte pura da T28) | [conversation.mjs](../src/conversation.mjs) (`dialogueLines`, `parseDialogueText`, falas padrão por atitude), [npc-table-card.mjs](../src/npc-table-card.mjs) (`tableCardData`, `mainAttacks`), [panels/npc-table-card.mjs](../src/panels/npc-table-card.mjs) (janela; fala no chat só ao clicar), op `lib-npc-table-card`, campo "Falas do NPC" no editor (`flags.quedaco.npc.dialogue.lines`). **Conversa do jogador (T28 modo 1):** [token-talk.mjs](../src/token-talk.mjs) (clique simples no token, só jogador, só NPC com `flags.quedaco.npc.dialogue.enabled`), [panels/conversa.mjs](../src/panels/conversa.mjs) (janela; no fim abre a loja do vendedor por `api.open`), gancho `quedaco-npcs-de-venda.preOpen` no módulo vendedor para não abrir a loja antes. **Falta:** conversa de cena da Mestra (modo 2). Avisos de que nota e falas são legíveis por quem tem login: `SECRET_WARNING` em [conversation.mjs](../src/conversation.mjs). Testes: [npc-table-card.test.mjs](../tests/npc-table-card.test.mjs). Não verificado no Foundry. |
| Completar NPCs (só o que está vazio) | [npc-complete.mjs](../src/npc-complete.mjs) (`planNpcCompletion`, `planCompletion`, `basicBiography`): retrato no token, papel, local sugerido, biografia curta neutra e falas padrão; botões no quadro de Auditoria (piloto de 3 fichas e "todos"), `library.mjs: completionPlan`, op `lib-npc-complete`, via `runGuardedBatch('complete')` (prévia, desfazer baixado antes). Testes: [npc-complete.test.mjs](../tests/npc-complete.test.mjs). |
| Falta conhecido | nada pendente aqui (o painel da cena ativa saiu em 13/10/2026 — ver `docs/T29-PAINEL-SO-DA-MESTRA.md`) |

## Ambientação

| Peça | Onde |
|---|---|
| Organizações e seus dados de referência | [ambientacao.mjs](../src/ambientacao.mjs) — `ORGANIZATIONS` |
| Uniformes, comportamento e equipamentos por função | [organization-profiles.mjs](../src/organization-profiles.mjs) — `campaignProfile`, material de campanha explícito, disponível na API e na aba |
| Associação de uma ficha nativa à organização | `library.mjs: renderNpcEditor, saveNpc` — grava apenas `flags.quedaco.npc.organizationId` no Actor existente |
| Lista de equipes | [panels/ambientacao.mjs](../src/panels/ambientacao.mjs) — lê `game.actors`; não cria nem duplica fichas |
| Testes | [ambientacao.test.mjs](../tests/ambientacao.test.mjs) |

Os cards de organizações são gavetas compactas: o resumo mostra um símbolo, tipo,
status e contagem de Actors; a abertura mostra funções, localidade e representantes
já vinculados. A lista inicial inclui DIPS, COPA e as organizações catalogadas em
`docs/INVENTARIO-AMBIENTACAO-SKYFALL.md`. Registros com região ainda não existente
no índice local permanecem com status `a conferir`, sem inventar uma referência.

`src/npc-folders.mjs` monta a prévia pura da organização de Actors nativos na árvore
`NPCs por Região → Região → Localidade`. A aplicação reutiliza pastas e cria somente
as ausentes; exige ação explícita da Mestra, não remove pastas, ignora personagens
com jogador e não toca na P.I.P.I.

Fichas e conteúdo privado DIPS/COPA: `.local/organizacoes/`, fora do Git e do
pacote. `preparar.mjs` gera o documento de campanha, JSON, importador autônomo e
comando de console com hash. O importador incorpora, na preparação local, os
resolvedores do módulo de personagens; **não importa módulos em execução** e
não cria dependência no manifesto. O ciclo é leitura dos compêndios → prévia e
validação de todas as fichas → Aplicar → criação sequencial de Actors nativos.
Não roda no init/ready. Nomes existentes são preservados, nunca adotados por
coincidência; marcadores de importação permitem identificar retornos. Falha
parcial interrompe o lote e deixa a ficha marcada para revisão, sem apagar
documentos. Relações viram links `@UUID` na biografia dos Actors recém-criados.
Conferência integrada de fichas permanece necessária; os testes privados usam
compêndios falsos e não comprovam o conteúdo real de todas as escolhas.

## Guildas e Hansas

| Peça | Onde |
|---|---|
| Dados de guilda, membros, nível, proteção da mesa | [guilds.mjs](../src/guilds.mjs) — `guildMembers, guildLevel, guildProtectionReasons, planGuildRedistribution` |
| Selo (P.I.P.I. e afins) | [seal-style.mjs](../src/seal-style.mjs) |
| Tela: abas Em jogo/Guardadas, filtro por guilda | `library.mjs: renderGuilds` |
| Redistribuir pela interface (T4) | `library.mjs: redistributeGuildMembers` — **feito, não commitado ainda em 17/09** |
| Macro (antes da T4 existir na tela) | `.local/guildas-em-jogo.js` |
| Testes | [guilds.test.mjs](../tests/guilds.test.mjs) — cobre os casos de proteção da P.I.P.I. |

## Mapa de Opath

O Mapa Imersivo (quebra-cabeça, banco de mapas, passagens automáticas) foi **removido em 20/12/2026** a pedido da Mestra. Ficou o mapa geográfico. O setting `sceneAtlas` continua registrado só para leitura: `world-catalog.mjs: getMapLinks` usa a lista antiga de cena por local (Explorador).

| Peça | Onde |
|---|---|
| Tela, pan/zoom, pinos, camadas | `library.mjs: renderMap, renderMapGeographic, renderDynamicMap`; conta em [map-view.mjs](../src/map-view.mjs); `app.mjs: _bindMap` |
| Vincular cena a local ou região | `library.mjs: scenePicker, regionScenePicker` |
| Camadas de locais e dossiê da região | [atlas.mjs](../src/atlas.mjs) |

## Missões (registro próprio)

| Peça | Onde |
|---|---|
| Regra, permissão, importação do Forien, ponte para o Campanhas | [quests.mjs](../src/quests.mjs): `QuestLog, questBridge`. Cada missão é um Diário em `flags.quedaco.quest`; quem vê é a permissão do Diário |
| Telas (lista, aberta, editor) | [panels/quests.mjs](../src/panels/quests.mjs) |
| Janela do jogador e botão de pergaminho | [quests-bootstrap.mjs](../src/quests-bootstrap.mjs); API `openQuestLog(id)` |
| Testes | [quests.test.mjs](../tests/quests.test.mjs) |

## Início e visual compacto

| Peça | Onde |
|---|---|
| Resumo da mesa | [panels/inicio.mjs](../src/panels/inicio.mjs) |
| Barra única, caixas menores | [compact.css](../styles/compact.css), carregado depois de `library.css` |

## Monstros (catálogo do livro + importados de outros jogos)

| Peça | Onde |
|---|---|
| Catálogo do livro (bestiário, ND, página e índice de habitat) | [book-monsters.mjs](../src/book-monsters.mjs) — cada entrada do livro traz `placeId`, `regionId` ou `beyondId` conforme a tabela da macro |
| Conversor D&D 5e → Skyfall | [monster-convert.mjs](../src/monster-convert.mjs) — ver `docs/T24-MONSTROS-COMPLETOS.md` pro estado exato |
| Filtro/facetas na tela (tipo, papel, porte, ND, região e além de Opath) | `library.mjs: monsterLocation, monsterFacetValues, monsterMatches` |
| Região/habitat de cada monstro do mundo | macro `.local/distribuir-monstros-por-regiao.js` → `flags.quedaco.monster`; a flag prevalece sobre o índice do livro |
| Biografia em ficha de campo (T24 §3) | `monster-convert.mjs: buildFieldSheet, alignmentPhrase, tacticsFromItems`; `toSkyfallNpc(mob,{habitat,fieldSheet})`. Temperamento sai da tendência (`mob.alignment`, lida nos 3 normalizadores), Táticas dos Itens gerados, Habitat passado por quem chama (a macro de reconversão lê `flags.quedaco.monster`). Aparência/Comportamento/O que quer/Ganchos vêm de `fieldSheet` — sem ela, "—" |
| Auditoria e reparo de ficha convertida | `monster-convert.mjs: originalTextFromBiography, auditMonsterSheet, repairMonsterItems`. Lê a seção Original preservada na biografia, compara ataques/traços/Ataque Múltiplo aos Items atuais e gera somente as peças ausentes; não grava Actor por conta própria. |
| Monstros completos, etapas 0 e 1 (docs/plano-monstros.md) | [monster-enrich.mjs](../src/monster-enrich.mjs): `planHierarchy` (ensaio, não grava), `applyHierarchyBatch` (lotes de 25, só adiciona Itens marcados), `undoHierarchy`, `tagAllMonsters`, `exportSnapshots`, `canWriteField` (regra só-preenche-vazio). Toda ficha tratada leva `flags.quedaco.monsterEnrich` e todo Item criado leva a mesma marca (`step`). Painel: Monstros → "Completar monstros (hierarquia)" (`library.mjs: monsterEnrich`, op `lib-monster-enrich`). Importador também já marca. Testes: `tests/monster-enrich.test.mjs`. Etapa 2 (tamanho e token): `planSize`, `applySize`, `applySizeBatch`, `undoSize`, `cachedSources` (fonte SRD do cache do quedaco-monstros ou JSON escolhido no painel); só fichas `convertedFrom=dnd5e` em "médio" ou ajustadas pelo módulo; token absurdo (>5) corrigido; o Skyfall ajusta o token ao mudar `system.size` (Actor._preUpdate). Painel: "Completar monstros (tamanho e token)" (`library.mjs: monsterEnrichSize`). Próximas etapas reusam `canWriteField` e `tagData`. |
| Monstros completos, motor de etapas por campo | [monster-enrich-stages.mjs](../src/monster-enrich-stages.mjs) (`STAGES`, `planStage`, `applyStageBatch`, `undoRow`, `runStage`) + painel [panels/monster-stages.mjs](../src/panels/monster-stages.mjs); op `lib-monster-stage`. Etapa `resist` (3): resistências/imunidades/vulnerabilidades ("não mágico" → `mundane`), imunidade a condição (só soma), perícias (só 0→1), idiomas (só vazio). Etapa `heal` (5): cura escrita no texto de habilidade ativa sem rolagem vira rolagem `heal` (campos de Item: `itemId`+`path`, `requireEmpty`). O oficial também deixa passivos só em texto (efeitos só vêm de arquétipo/hierarquia), então não há conversão de passivos em efeitos. Etapa `names` (4): nomes de monstro e de habilidade em português a partir de [glossario-monstros.mjs](../src/glossario-monstros.mjs) (só nomes, revisável); original em `flags.quedaco.sourceName` (ficha) e `flags.quedaco.originalName` (habilidade); só troca se o nome ainda for o original. **Textos das habilidades continuam em inglês** (etapa não feita: custo alto, ver plano). Etapa `field` (7): ficha de campo (porte/tipo, temperamento, táticas, ambientes do SRD em português) no início da biografia + preenche placeholders "Não informado" do perfil de caçada; guarda a biografia antiga (`compact`: o depois vira só hash); **não define região** (decisão D7 aberta); aplique antes a etapa de nomes para as táticas saírem em português. Selo de completude (10): [monster-completeness.mjs](../src/monster-completeness.mjs) `assessMonster`/`assessAll` (só lê): Incompleto/Básico/Completo/Extra + o que falta e avisos; painel "Completude dos monstros" (`panels/monster-stages.mjs: renderCompleteness`, `runStage("completeness:plan|list")`). Completo exige região (`flags.quedaco.monster.regionId`), por isso ninguém chega lá até a decisão D7. Etapa `texts`: textos das habilidades em português (parágrafo a parágrafo; chave = hash do original), dado em [dados/textos-habilidades.mjs](../src/dados/textos-habilidades.mjs) carregado por `import()` só ao conferir/aplicar; atribuição em `NOTICE-SRD.md`; teste compara números/dados/CD/tags com `tests/fixtures/srd-textos-en.json`; 33 textos de criaturas fora do SRD ficam só em `.local/textos-nao-srd.json`. Etapas `story` (história/comportamento/ganchos/origem na ficha de campo; dado em [dados/campo-monstros.mjs](../src/dados/campo-monstros.mjs), texto próprio, carregado só ao usar) e espólio em tabelas ([monster-loot.mjs](../src/monster-loot.mjs): RollTables na pasta "QUEDAÇO — Espólio de monstros", piloto de 3, desfaz só as não editadas; a ficha guarda só o vínculo `monsterEnrich.steps.loot`). Região: [monster-regions.mjs](../src/monster-regions.mjs) sugere, nunca grava sozinho. Texto na língua do Skyfall: [skyfall-text.mjs](../src/skyfall-text.mjs) `adaptToSkyfall(pt,ctx)` aplica REGRAS sobre a tradução (metros com quadrados, dano com `&Reference[tipo]` usando a rolagem da habilidade, Proteção no lugar de CD/teste de resistência, condições) e devolve `review` com o que não tem regra clara; a etapa `texts` usa `itemContext(item)` para o texto bater com alcance/proteção/dano já gravados. Nova etapa = nova entrada em `STAGES` com `desired(actor,mob)`. Testes: `tests/monster-enrich-stages.test.mjs`. |
| Imagem de monstro sem foto | [monster-images.mjs](../src/monster-images.mjs): arte já no servidor (too-many-tokens-dnd / skyfall-core) por nome; a calculadora mostra e importa criatura de compêndio com ela (`battle-foundry.mjs`), e a etapa "Imagens (fichas sem foto)" (`art`) grava retrato e token nas fichas do mundo (ensaio, piloto, desfazer). Sem arte no servidor: Capivara, Caracol Vítreo, Golem de Gelo, Cambalhota. |
| Fichas de campo escritas | `.local/fichas-de-campo.json` — 44 entradas do bestiário **do livro** (não dos de D&D); nenhum código lê ainda — os do livro são fichas nativas do compêndio, não passam pelo conversor |
| Falta conhecido | traços/magia/hierarquia/arquétipo já viram Itens (T24, passos 4–5, feito 17/09) — mas **não verificado no Foundry**; reconverter os 326 já importados (perderam dado na 1ª importação) |

## Mundo do livro (regiões, locais, moedas)

| Peça | Onde |
|---|---|
| Regiões, locais, Quedas, luas | [book-world.mjs](../src/book-world.mjs) — `REGIONS`, `PLACES`, `BEYOND` |
| Cor de região/pasta | [regions.mjs](../src/regions.mjs) |
| Pesos de localidade (capital sempre lidera) | [locality.mjs](../src/locality.mjs) |
| Moedas | `book-world.mjs: COIN_COMMON, COIN_FACES` |
| Conferência da região-espelho | `library.mjs: regionReadiness, renderRegionReadiness`, no topo de `renderRegionView`; cruza NPCs, cenas, atlas e rumores sem gravar. `scene-atlas.mjs: resolveSceneLocality({includeLegacy:false})` separa cena apenas vinculada pelos settings de uma realmente organizada no Mapa Imersivo. |

## Itens e Imbuir

| Peça | Onde |
|---|---|
| Conversão de item externo pra Skyfall | [item-convert.mjs](../src/item-convert.mjs) |
| Modificação de item (T-ITEM-MODIFICADO) | [item-mod.mjs](../src/item-mod.mjs) |
| Categoria/estilo do cartão de item | `library.mjs: ITEM_CATEGORY_STYLE, itemProperties, itemDescriptors` |

## Imagens da mesa

| Peça | Onde |
|---|---|
| Candidatos, manifesto e fallback | [images.mjs](../src/images.mjs) — `resolveImage, ImageResolver` |
| Índice contra 404 | `images.mjs: buildImageIndex, indexedImageCandidates`; o setting de mundo `imageIndex` guarda somente os caminhos existentes sob a `assetRoot` atual |
| Ação da Mestra | `library.mjs: reindexImages`, botão “Reindexar imagens” no topo da biblioteca; lista uma vez as subpastas conhecidas com `FilePicker.browse` |
| Testes | [images.test.mjs](../tests/images.test.mjs) — índice restringe candidatos existentes; sem índice conserva a tentativa por convenção |
| Foto solta no mapa (22/12/2026) | [image-drop.mjs](../src/image-drop.mjs) — `bindImageDrop` ouve `drop` no `window` em **captura** (antes de qualquer outro módulo) e só age quando é a Mestra, o alvo está em `#board` e há arquivo de imagem do computador. Pergunta: **Mostrar como imagem** (sobe para `Data/quedaco-imagens/`, chama `api.showImage` do Jornal da Queda, que guarda e abre o `ImagePopout` compartilhado) ou **Criar ator** (reenvia um `DragEvent` com os mesmos arquivos, marcado num `WeakSet`, para o fluxo que já existia no servidor seguir igual). Sem o Jornal com `capabilities.showImage`, mostra mesmo assim e avisa que não guardou. O Foundry 14 sozinho não faz nada com arquivo do computador solto no mapa (`Canvas#onDrop` só lê `text/plain`); quem criava ator antes é módulo do servidor, não identificado. Lado do jornal: `quedaco-jornal-da-queda/src/images.mjs` (flag `images` no Arquivo da Mestra, seção "Imagens mostradas" na visão geral). Testes: [image-drop.test.mjs](../tests/image-drop.test.mjs). Não verificado no Foundry. |

## Sistema visual do painel da Mestra

Regras de espaçamento, chip e card em **[DESIGN-SISTEMA-VISUAL.md](DESIGN-SISTEMA-VISUAL.md)**
— confira antes de escrever CSS novo em `styles/library.css`/`styles/creator.css`.
`npm run lint:css` (Stylelint) audita o CSS; config em `.stylelintrc.json` (regras que
não geram falso positivo) e `.stylelintrc.audit.json` (inclui `no-duplicate-selectors`,
rodar manualmente de vez em quando, é barulhento pelo estilo de override do arquivo).

## Janela do painel e criação de personagem

A criação de personagens **não mora mais aqui** (removida em 0.18.2, 15/10/2026): o fluxo de
13 etapas, `benefits.mjs`, `progression.mjs`, `training.mjs`, `equipment.mjs`, as funções de
criação do `adapter.mjs` (`createDraft`, `addResolvedPlan`, `addInventory`,
`finalizeClassProgression`, `finalizePathProgression`, `applyHitPointProgression`,
`refillResources`, `actorSource`, `addDocument`) e as regras de atributo/vida/dinheiro inicial
do `rules.mjs` vivem só no módulo independente `quedaco-personagens-skyfall-rpg`
(`E:\RPG\QUEDACO\personagens-skyfall-rpg`). Não traga código de criação de volta.

| Peça | Onde |
|---|---|
| Janela do painel (abas, mapa, quebra-cabeça, cliques e campos) | [app.mjs:CampaignApp](../src/app.mjs) |
| Catálogo dos compêndios (usado pelo painel) | [catalog.mjs](../src/catalog.mjs), [coverage.mjs](../src/coverage.mjs) |
| Regras puras que sobraram (modificador, moedas, preço, antecedentes) | [rules.mjs](../src/rules.mjs) |
| Estilos-base da janela (`.sy-creator` é a classe da janela do painel, nome histórico) | [creator.css](../styles/creator.css) |
| Família QUEDAÇO (registro dos módulos satélites, Protocolo v1: `quedaco:register`, `module.api.family`, aba **Módulos** da Mestra) | [family.mjs](../src/family.mjs) (registro puro), [family-view.mjs](../src/family-view.mjs) (aba), `main.mjs` (liga hook + `api.family`), teste `tests/family.test.mjs` |

---

## Como usar isto ao pegar uma tarefa nova

1. Ache a área na tabela acima. Se ela já tem "Falta conhecido" listado, comece por ali.
2. Abra só os arquivos citados — não releia `library.mjs` inteiro.
3. Se a área não está na tabela, é nova: depois de codar, **acrescente uma seção aqui**.
4. Pra saber o que existe *no mundo agora* (quantos NPCs, quais guildas estão em jogo,
   etc.), não dá pra ler isto — isto é o código. Use o snapshot do mundo:
   **[COMO-CONSULTAR-O-MUNDO.md](COMO-CONSULTAR-O-MUNDO.md)**.


## Cadastros compartilhados (14/10/2026)

Contrato e roteiro em [CADASTROS-COMPARTILHADOS.md](CADASTROS-COMPARTILHADOS.md).

| Peça | Onde |
|---|---|
| Catálogo público agregado, validação, revisão, aliases, perfis ambientais | src/world-catalog.mjs — baseWorldCatalog, updateCatalogRecord, createWorldCatalogService |
| Editor da Mestra, salvo apenas por botão | src/panels/world-catalog.mjs — openWorldCatalogEditor, botão na aba Módulos |
| API de descoberta | main.mjs — family é string; objeto passa a familyRegistry; capability worldCatalog |
| Integração no painel | library.mjs — catalogRegions/catalogPlaces; painel |
| Sincronização | setting worldCatalog → quedaco:catalog-updated |
| Testes | tests/world-catalog.test.mjs; DOM falso do editor em .local/verify-catalog-editor.mjs |

Localidades personalizadas entram nos seletores. O foco reversível de Thur Thur continua respeitado. O novo cadastro amplia metadados; não cria Actors, Scenes ou dados dos satélites automaticamente.

## Revisão visual / teste de layout (15/10/2026)

Prévia sem Foundry: `tools/visual-server.mjs` (serve `src/`, `styles/`) + `tools/visual-fixture.mjs`
(dados falsos, renderizadores reais de `CampaignApp`). `node tools/test-layout.mjs` percorre 5
tamanhos de janela × 11 áreas/variantes e falha se algum botão/título/grade passar da borda do
`.sy-shell`, se `<main>` rolar na horizontal ou houver `header/nav` sticky no conteúdo (exclui
`.sy-area-nav` e `.sy-puzzle-scroll`, que rolam de propósito). Prints em `.local/visual-review/`.
`node tools/probe-layout.mjs <área> <variante|-> <largura> [altura]` lista quais elementos
estouram o `<main>` — use pra achar a causa antes de mexer no CSS. Requer Chrome
(`QUEDACO_BROWSER_PATH` pra mudar o caminho) e `playwright-core`.

Causas reais achadas e corrigidas:
- `.sy-area-nav button` sem `flex:0 0 auto;width:auto`: o `button{width:100%}` do Foundry espremia
  as abas de área até sobrepor umas às outras (`styles/creator.css`).
- `.sy-scene-atlas{display:grid}` sem coluna: o quadro do Mapa (min-content ~1070px) alargava a
  coluna implícita e a tela inteira passava da janela. Agora `grid-template-columns:minmax(0,1fr)`.
- Título do editor de NPC com nome longo sem espaço alargava o grid inteiro: `.sy-library-detail`
  com `min-width:0` e `h3` com `overflow-wrap:anywhere`.
- `.sy-npc-level-range label` herdava `flex-direction:column` de `.sy-npc-filters label`
  (display inline-flex vira flex dentro de flex, e a direção não era redefinida).

Lição geral: todo `display:grid` sem `grid-template-columns` e todo item de grid/flex com texto
longo precisa de `minmax(0,1fr)`/`min-width:0` — é a causa nº 1 de estouro neste módulo.


## Integração de lotes — 0.20.2 (21/10/2026)

### Acesso às lojas por jogadores (21/10/2026)

O painel principal e seu botão são exclusivos da Mestra (`src/main.mjs`, `openCampaign` e `getSceneControlButtons`). Jogadores abrem lojas pelo token, no módulo independente `quedaco-npcs-de-venda`: `src/token-shop.mjs`, registrado pelos hooks de canvas em `src/main.mjs`. O Cadastro apenas reconhece a flag do vendedor e não administra essa janela. Testes de clique usam dados falsos; a interação real com usuário jogador precisa ser conferida no Foundry 13.

Em src/npc-models.mjs, batchSelection verifica a capability opcional npcTemplateResolution do Criador 0.3.3 antes de preparar/criar lotes. Falta da capability informa a atualização necessária, sem dependência obrigatória. Regressão em tests/npc-batch.test.mjs. A prévia privada dos 37 modelos de Thur Thur passou com estrutura dos compêndios reais; criação completa ainda precisa ser conferida depois da instalação.

## Mapa de relações (21/12/2026)

[relations.mjs](../src/relations.mjs): janela só da Mestra, aberta pelo botão **Relações** da aba NPCs (op `lib-npc-relations`). Arrasta fichas para o quadro, liga com Aliado, Inimigo ou Família. As linhas são os mesmos vínculos do setting `npcLinks` (aparecem no cartão do NPC); `npcGraph` guarda só a posição dos cartões; `txt:Nome` para quem não tem ficha. CSS em `styles/relations.css`; testes em [relations.test.mjs](../tests/relations.test.mjs). Sem zoom e sem um quadro por jogador. Não verificado no Foundry.

## Listas de consulta e região dos monstros (dez/2026)

- `src/panels/browse.mjs`: lista paginada (30 por página) com filtros à vista e colunas ordenáveis, usada por Monstros (`monsterBrowse`) e Itens (`itemBrowse`) em `library.mjs`. Estado em `library.state.browse.<chave>`; a busca troca só `[data-browse-results]` (`app.mjs`). NPCs continuam em cartões, paginados, com busca por dados (`state.npcQuery`, `npcPage`).
- `src/monster-region.mjs`: região do monstro = livro + flag da ficha + marcas da Mestra (`monsterHabitats`, `monsterPlaces`). Usado pela aba Monstros e pela calculadora (`panels/battle.mjs`, `locate()`). Os 44 do livro têm região; os adaptados sem marca caem em "Sem região".
- A aba Mapa e o Imbuir ficam guardados atrás do ⋯ (`STORED_AREAS`); o menu Ferramentas de Monstros também.
- Itens usa o desenho da página Equipment do D&D Beyond (`book:true` em `itemBrowse`): busca, faixas de preço e volume (`ranges`, campo `browseRange`), “Mais filtros” (`lib-browse-more`) e linha com “+”. Visual em `styles/items.css`.
- Testes: `tests/browse.test.mjs`.

## Cidades (23/12/2026)

- [cities.mjs](../src/cities.mjs): `CityBook` (`library.cities`), base + edições, sugestão de NPC, venda. [panels/cities.mjs](../src/panels/cities.mjs): telas e ações `lib-city-*`. Texto de cada cidade em `src/cidades/`; por enquanto só [kravokia.mjs](../src/cidades/kravokia.mjs). Cidade nova: criar o arquivo no mesmo molde e pôr em `CITY_SEEDS`.
- Aba **Cidades**, só da Mestra. O que ela edita fica num Diário privado por cidade (`flags.quedaco.city`, pasta "QUEDAÇO · Cidades"): cada registro editado é guardado inteiro por `id`; apagar um da base grava `deleted`. Registro editado não recebe mais mudança de texto do módulo.
- NPCs são os Actors do mundo, por UUID, sem o recorte de foco de campanha. "Preencher postos" grava só no Diário; **Pôr para vender** e **Trazer para cá** mudam `flags.quedaco.npc` da ficha.
- Venda: preço e efeito vêm de `book-items.mjs`; o estoque aponta para o item do compêndio de mesmo nome. Bebida não existe lá e é criada pelo botão, no compêndio configurado da mesa. Hospedagem e refeição são serviço e não entram na loja. A flag do módulo `quedaco-npcs-de-venda` nunca é escrita; depois da primeira compra o preço guardado por ele é o que vale.
- Origem de cada texto: `livro`, `livreto` (edição antiga), `campanha` (criado para a mesa) ou `vazio`. "Via módulo" quer dizer que a página do PDF ainda não foi conferida (p. 231-237 e 350).
- Chat: `cityChatHtml` nunca inclui `secret`. Testes: [cities.test.mjs](../tests/cities.test.mjs).
