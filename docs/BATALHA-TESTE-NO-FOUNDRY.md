# Teste da calculadora de batalha no Foundry (roteiro)

Use uma **cópia** do mundo, ou um mundo de teste vazio com o sistema Skyfall. Não use o mundo da campanha. Faça backup antes de ligar o módulo.

1. Copie a pasta `dist/quedaco-0.20.7/quedaco` (gerada por `npm run package`) para `Data/modules/quedaco` do Foundry de teste. Isso substitui o `quedaco` instalado ali: só faça num Foundry de teste.
2. Desative `quedaco-batalha` (antigo). Se deixar ativo, a nova não aparece e você recebe um aviso. Essa conferência já é parte do teste.
3. Entre como Mestra. Confira o botão de espadas nos controles de token e o "Montar batalha" na aba Atores. Entre como jogador: nenhum dos dois deve aparecer.
4. Arraste 3 ou 4 personagens (ou uma pasta). Confira que PV e nível batem com as fichas.
5. Dificuldades, tipos de combate, "Sugerir combates", trocar, somar, remover. Confira que a dificuldade muda na hora.
6. Abra uma criatura de ficha incompleta e um Simples com PV alto: o aviso deve aparecer. Confira que NPCs da campanha só entram com a caixa marcada.
7. "Simular 500 lutas".
8. Só então, em cena de teste: "Colocar na cena" (confirme a mensagem). Tokens entram ocultos; fichas de compêndio são importadas para "QUEDAÇO - Batalhas". Depois "Iniciar combate".
9. Confirme que nenhuma ficha existente mudou.

Para voltar: apague os tokens e o combate de teste e restaure o backup.
