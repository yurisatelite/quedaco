# Plano — Idiomas na ficha e anotações por personagem

Pedido do Mestre (20/12/2026): jogadores agora têm mais de um personagem. As anotações (o Journal do
próprio Foundry) passam a pertencer ao **personagem**, não ao jogador, e só podem ser escritas/lidas
nos idiomas que o personagem domina. Tudo dentro do módulo `quedaco`. O sistema Skyfall não é alterado.

## Regras (o que o jogo deve fazer)

1. **Idiomas na ficha.** Cada idioma da ficha (`system.languages` do Skyfall) ganha duas marcas:
   - **Interpretar** — lê e entende o que está escrito nesse idioma.
   - **Dialogar** — fala e escreve nesse idioma.
   - Normalmente o personagem tem as duas. Pelo histórico pode ter só *Interpretar*
     ("conheço o dracônico, mas não sei escrever").
   - Comum: sempre as duas, sem marcas na tela.
   - Ficha antiga sem marcas gravadas = as duas marcadas (nada muda para quem já joga).
2. **Personagem ativo.** É o `user.character` do Foundry. O jogador troca de personagem por um
   seletor "Escrevendo como: <nome>" (lista só os personagens dos quais ele é dono).
3. **Anotação é do personagem.** Cada anotação (JournalEntry) tem um autor = personagem. O jogador só
   vê e edita as anotações do personagem ativo. Ao trocar de personagem, as anotações do anterior
   somem da lista dele (proteção real por permissão, não só escondidas na tela).
4. **Idioma de cada página.** Cada página da anotação tem um idioma. Ao escrever, o seletor mostra os
   idiomas do personagem ativo:
   - com *Dialogar*: pode escolher;
   - só com *Interpretar*: aparece desativado com o texto
     "Conhece, mas não sabe dialogar neste idioma".
   - Salvar em idioma sem *Dialogar* é bloqueado (Mestre isento).
5. **Compartilhar.** O autor escolhe com quais personagens compartilhar. A lista mostra só os atores
   de uma **pasta de atores escolhida pelo Mestre** (configuração, muda por sessão), menos o próprio
   autor. O personagem que recebe ganha a anotação **dentro da pasta dele** ("Compartilhadas comigo").
6. **Ler o que foi compartilhado.** Se o personagem que recebe tem *Interpretar* no idioma da página,
   lê o texto. Se não tem, vê só a escrita embaralhada (símbolos do idioma) e o aviso
   "Escrito em <idioma> — <personagem> não entende". O texto original **não chega** ao computador
   dele nesse caso.
7. **Escrever no que foi compartilhado.** Quem recebeu pode acrescentar uma página à anotação
   compartilhada, num idioma em que o personagem ativo tem *Dialogar*. Todos com acesso veem a nova
   página (cada um conforme os idiomas que interpreta).
8. **Mestre vê tudo**, em qualquer idioma, e é dono de tudo.
9. **Nada antigo é apagado.** Anotações que já existem ficam como estão. O Mestre ganha uma ação
   "Passar para um personagem" para atribuir uma anotação antiga a um personagem quando quiser.

## Como funciona por dentro

- **Marcas de idioma:** `actor.flags.quedaco.languageSkills = { <idioma>: { interpretar: bool, dialogar: bool } }`.
  A lista de idiomas continua sendo `system.languages` (o Skyfall não muda). Ausente = `true/true`.
- **Ficha:** a `QuedacoCharacterSheetV2` (`src/sheet-v2.mjs`, já é a ficha padrão) troca o bloco
  "Idiomas" por uma lista com as duas marcas por idioma. Editável por dono e Mestre. Seguir
  `docs/DESIGN-SISTEMA-VISUAL.md` (tamanhos, caixas de marcar sem defeito, sem paredão de botões).
- **Anotação:** `JournalEntry` com `flags.quedaco.note = { author: <actorId>, sharedWith: [<actorId>] }`.
  Página: `flags.quedaco.lang = <idioma>` (padrão `common`).
- **Pastas:** o Mestre cria/garante `Anotações dos personagens/<Personagem>` e, dentro,
  `Compartilhadas comigo`.
- **Permissões (feitas só pelo computador do Mestre, via `CONFIG.queries`, como já faz o calendário):**
  - anotações do autor: o usuário cujo `character` é o autor = DONO; qualquer outro jogador = NENHUM;
  - recalcula quando: um usuário troca de `character`, a anotação muda de compartilhamento, um
    personagem muda marcas/idiomas, um usuário entra no jogo.
- **Cópias compartilhadas:** para cada (anotação, personagem que recebe), o Mestre mantém uma cópia
  somente leitura na pasta "Compartilhadas comigo" do recebedor
  (`flags.quedaco.sharedCopy = { source: <uuid>, recipient: <actorId> }`). Cada página da cópia
  traz o texto original **ou** a versão embaralhada, conforme o *Interpretar* do recebedor.
  Permissão da cópia: OBSERVADOR para o usuário cujo `character` é o recebedor.
  É refeita quando a original muda, quando o compartilhamento muda e quando as marcas do recebedor mudam.
  Tirar alguém do compartilhamento apaga só a cópia dele (a original fica).
- **Acrescentar página (regra 7):** pedido ao Mestre por query; ele valida o *Dialogar* do personagem
  ativo e cria a página na original com `flags.quedaco.lang` e `flags.quedaco.pageAuthor`.
- **Embaralhar:** reaproveitar a lógica de `scrambleText` do Jornal da Queda
  (`E:\RPG\QUEDACO\jornal-da-queda\src\languages.mjs`, ramo `feat/idiomas-no-jornal`): mesma palavra
  sempre vira a mesma "escrita", faixa Unicode por idioma. Embaralhar só o texto dos nós de texto do
  HTML (manter tags), nunca deixar o original em atributos.
- **Mestre desconectado:** editar a própria anotação funciona (já é dono). Criar, compartilhar,
  acrescentar página e trocar de personagem ficam pendentes com aviso
  "O Mestre precisa estar conectado para isso".
- **Monk's Enhanced Journal:** conferir no servidor se está instalado/ativo no v14. Os ganchos devem
  funcionar com a ficha de Journal padrão do Foundry v14 (`JournalEntrySheet` /
  `JournalEntryPageTextSheet`); se o Monk's estiver ativo, testar com ele também.

## Etapas (execução por subagentes Sonnet)

Ramo: `feat/idiomas-e-anotacoes`, a partir de `main` do `quedaco`.

| # | Etapa | Arquivos | Depende de |
|---|-------|----------|-----------|
| 1 | Regras de idioma (puras) + testes | `src/language-skills.mjs`, `tests/language-skills.test.mjs` | — |
| 2 | Ficha: marcas Interpretar/Dialogar | `src/sheet-v2.mjs`, `styles/` (novo css de idiomas), testes | 1 |
| 3 | Modelo das anotações (puro): plano de permissões, conteúdo das cópias, validações | `src/character-notes.mjs`, testes | 1 |
| 4 | Ligações com o Foundry: queries do Mestre, ganchos, pastas, configuração da pasta de atores, seletor de personagem, seletor de idioma na página, botão compartilhar, nova anotação, acrescentar página, "Passar para um personagem" | `src/character-notes-foundry.mjs`, `src/main.mjs`, css | 1, 3 |
| 5 | Teste no Foundry local (mundo de teste, um Mestre e dois jogadores) e correções | — | 2, 4 |

Etapas 2 e 3 podem correr juntas (arquivos diferentes). Cada etapa: testes passando (`npm test`),
um commit no ramo, sem publicar.

### Critérios de pronto (testados na etapa 5)

- Ficha mostra as marcas; desmarcar *Dialogar* de Dracônico impede escrever em Dracônico e o seletor
  mostra "Conhece, mas não sabe dialogar neste idioma".
- Jogador com 2 personagens: troca de personagem → some a anotação do outro, inclusive ao procurar
  pelo console (`game.journal` não traz o conteúdo).
- Compartilhar com um personagem da pasta escolhida → aparece em "Compartilhadas comigo" dele;
  em idioma que ele não interpreta, aparece embaralhado e o original não está no documento dele.
- Recebedor acrescenta página num idioma que dialoga → autor vê; idioma sem *Dialogar* → bloqueado.
- Mestre vê tudo. Anotações antigas continuam iguais.
- Sem erros no console. Todos os testes antigos continuam passando.

## Depois (precisa de OK separado do Mestre)

Publicar nova versão do quedaço, backup do mundo no servidor, instalar e conferir no mundo
"Skyfall RPG (v14)". O Jornal da Queda pode passar a usar estas mesmas regras de idioma depois.
