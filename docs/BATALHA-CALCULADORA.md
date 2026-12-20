# Calculadora de batalha

Ferramenta da Mestra dentro do QUEDAÇO. Pedido do Yuri: arrastar o grupo, escolher dificuldade, tipo de combate e tipo de monstro, e receber combates equilibrados "como o do D&D Beyond, só que melhor". Nasceu do módulo `quedaco-batalha` 0.1.0, que passa a ser desnecessário.

## Como usar

1. Abra pelo botão de espadas nos controles de token (grupo "Tokens") ou por "Montar batalha" na aba Atores. Só a Mestra vê.
2. Arraste personagens (ou uma pasta de atores) para a coluna **Grupo**, ou use "Personagens dos jogadores" / "Tokens selecionados". Ajuste o nível de cada um se precisar. "Estilo do grupo" (Cauteloso, Padrão, Afiado) muda o quanto o grupo machuca.
3. Escolha **Dificuldade** (Fácil, Médio, Difícil, Mortal), **Tipo de combate** e filtre os **Monstros** por tipo, papel, ND e nome.
4. **Sugerir combates** dá três ideias. Clique em uma para usar. Na coluna **Combate** você muda a quantidade (+/−), **Troca** uma criatura por outra parecida (mesma hierarquia, ND vizinho, XP próximo) ou **Remove**. A dificuldade muda na hora.
5. **Por quê** explica em frases curtas o motivo da pressão. **Simular 500 lutas** joga a luta com dados e mostra chance de vitória, de alguém cair e a perda média de vida.
6. **Salvar** guarda o combate (setting `quedaco.battleEncounters`, só dados de combate). **Colocar na cena** e **Iniciar combate** só agem no clique e pedem confirmação.

## De onde vêm os números

| O que | Fonte |
|---|---|
| Nível de dificuldade, XP por criatura, orçamento por tamanho do grupo, +1 Complexa a cada 3 criaturas | **Livro Básico**, Tabelas 8-3, 8-4, 8-5 (conferidas no PDF). Mortal é regra da casa, acima do livro. |
| Selo Fácil/Médio/Difícil/Mortal/Esmagador | Só o orçamento de XP do livro. |
| Pressão sobre o grupo (Leve a Extrema), rodadas, explicação | **Estimativa** a partir das fichas: vida, RD, proteções, bônus de ataque, dano, número de ataques e turnos. O livro não dá uma regra assim. |

O rótulo de pressão vem de 200 lutas simuladas na hora. A conta por médias só ordena as sugestões: testada com fichas reais, ela chamava de "Moderada" algumas lutas que o grupo perdia em mais de 20% das vezes.

A estimativa **não é uma previsão**. Não conta posição, alcance, controle, catarse, recarga, críticos, reações nem cura. Os fatores de calibragem do grupo (`CALIBRATION` em `battle-model.mjs`: o grupo causa 2× o dano do ataque comum e aguenta 1,54× a vida) vêm do módulo antigo, ajustados por Yuri com um grupo real de nível 10, e não foram revistos com dados novos. Estilo Cauteloso (0,75×) e Afiado (1,3×) servem para ajustar à mesa.

### Ficha incompleta
- Criatura sem PV (menos Simples, que têm 1 PV pela regra) ou sem ataque com dano é marcada com triângulo amarelo e "ficha incompleta" e **fica fora das sugestões** (a caixa "Só fichas completas" vem ligada).
- Se você a coloca no combate mesmo assim, a conta usa a **mediana de criaturas completas do mesmo ND e hierarquia** (ou ND vizinho). Se não houver base, **fica fora da conta**. Nos dois casos a tela mostra o aviso e a confiança cai para "Confiança baixa".
- Proteções em branco viram 10 e aparecem como aviso menor ("Confiança média").
- Simples com PV acima de 1 na ficha (o livro diz 1): vale o PV da ficha, que é o que vale na mesa, e a tela avisa. O Simples só morre de um golpe quando a ficha tem 1 PV.
- Hierarquia: o item de hierarquia usa o identificador `minion` e o campo usa `simple`; os dois valem como Simples. Se item e campo discordarem, vale o campo e a tela avisa.
- NPCs marcados `flags.quedaco.npc` (pessoas da campanha) ficam fora da lista de monstros; a caixa "Incluir NPCs da campanha" os traz de volta.
- Personagem do grupo com ficha ilegível não entra na conta, e a tela diz que o grupo parece mais fraco do que é.

## Integração e o módulo antigo

- A calculadora é parte do `quedaco`: arquivos `battle-*.mjs`, `panels/battle.mjs`, `styles/battle.css`, registrados em `module.json`.
- Se `quedaco-batalha` estiver **ativo**, a calculadora nova não registra botão, setting nem API e a Mestra recebe um aviso. Assim nada aparece nem roda em dobro.
- **Para migrar**: desative `quedaco-batalha` no mundo (não precisa apagar a pasta) e recarregue. Os combates salvos no módulo antigo (`quedaco-batalha.encounters`) **não são copiados**; ficam guardados no mundo. Se quiser trazê-los, é um passo à parte. Fichas que o módulo antigo importou (flag `quedaco-batalha.source`) são reconhecidas e **não duplicadas**.
- API: `game.modules.get('quedaco').api.openBattle()` e `.battle.{encounterBudget, encounterCost, rateEncounter, suggestEncounters, estimate, simulate}`.

## Segurança do mundo
- Ler fichas e compêndios é só leitura. Nada é criado ao abrir a janela.
- Só o clique em **Colocar na cena** / **Iniciar combate**, depois de confirmar, cria: tokens ocultos de criaturas já existentes; fichas importadas de compêndio (uma vez, na pasta "QUEDAÇO - Batalhas"); e um combate novo. Nenhuma ficha existente é alterada ou apagada (há um teste que garante que o código não chama update/delete).

## Testado dentro do Foundry (19/12/2026)
Foundry 14.370 local, mundo descartável, Skyfall 1.1.2: botões, arrastar para o grupo, sugestões nos 7 tipos de combate, trocar e simular, salvar e carregar, colocar na cena, iniciar combate, ausência para jogador e convivência com o módulo antigo. Nenhuma ficha existente mudou. Também com uma cópia local de fichas reais (425 criaturas): lista em meio segundo, sugestões em menos de 50 ms.

Falta: usar no servidor com os outros módulos ativos e comparar com lutas de verdade da mesa.

## Desempenho (19/12/2026)
A janela abre na hora e lê as fichas em segundo plano (cede a tela a cada 40 fichas); as fichas dos compêndios ficam em cache na sessão. Filtros só refazem a lista, e mudanças no combate só refazem a coluna do combate, sem recriar as outras imagens. A conta do combate (200 lutas simuladas) é guardada por grupo, criaturas e estilo, então não repete a cada clique. Medido na prévia com dados inventados; no Foundry real, com milhares de fichas, falta conferir.
