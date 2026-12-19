# Calculadora de batalha: quanto a estimativa acerta

Comparação entre a **estimativa** (médias, instantânea) e a **simulação** (a luta jogada rodada a rodada com dados, 400 lutas por combate). Tudo com fichas **inventadas** (`tests/helpers/battle-fixtures.mjs`): 6 níveis (1, 3, 5, 8, 10, 12) × grupos de 3 a 6 × 4 dificuldades × 2 sugestões do próprio gerador = **192 combates**. Reproduzir: `node tools/battle-validate.mjs` ou `npm test`.

A simulação modela: iniciativa (Simples dividem uma; Chefão joga 3 vezes), acerto por d20 + bônus contra a proteção (5% a 95%), dano fixo menos RD, Simples com 1 PV, grupo focando a criatura mais ferida. Ela **usa as mesmas calibragens de grupo** da estimativa, então confere a matemática (variância, dano desperdiçado, quem morre no meio), **não** confere se a calibragem representa o seu grupo nem se o modelo reflete o jogo real. Nada foi comparado com lutas de verdade.

## Criaturas atacam alvos ao acaso (caso base)
| Medida | Resultado |
|---|---|
| Mesma faixa de pressão (Leve/Moderada/Alta/Extrema) | **90%** |
| No máximo uma faixa de diferença | **100%** |
| Erro médio na perda de vida do grupo | **3,8 pontos percentuais** |
| Acerta se o grupo vence (sim/não) | **97%** |
| Correlação com a simulação | **0,99** |

## Criaturas focam o personagem mais ferido (pior caso)
Mesma faixa 82%, até uma faixa 98%, erro médio 6,4 pontos, vitória 91%, correlação 0,97. A estimativa **subestima o perigo** (perda média 29% contra 35% simulado), porque espalha o dano entre todos e ninguém cai antes da hora. Quando as criaturas são inteligentes e miram em quem está caindo, o risco real de alguém cair é maior do que a tela mostra.

## O que cada dificuldade do livro significa no modelo (criaturas ao acaso, média dos 48 combates de cada)
| Dificuldade | Perda de vida (simulação) | Perda de vida (estimativa) | Grupo vence | Alguém cai | Grupo perde |
|---|---|---|---|---|---|
| Fácil | 7% | 5% | 100% | 0% | 0% |
| Médio | 17% | 15% | 100% | 4% | 0% |
| Difícil | 42% | 38% | 89% | 30% | 11% |
| Mortal | 62% | 59% | 62% | 51% | 38% |

A ordem sai certa (teste automático). Com a calibragem padrão, Médio fica abaixo do que o livro descreve ("perigoso, tira vários recursos"): o modelo não conta recursos limitados (magias, catarse), só vida. Use o estilo "Cauteloso" ou os resultados da simulação se o seu grupo sofre mais.

## Limites
- Os números acima valem para criaturas inventadas com ND crescente suave. Fichas reais variam mais (habilidades, imunidades, auras) e o modelo não as vê.
- Quando muitas fichas são incompletas, o resultado é só uma ideia (ver "Ficha incompleta" em `BATALHA-CALCULADORA.md`).
