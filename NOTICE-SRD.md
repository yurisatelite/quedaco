# Atribuição — SRD 5.1

Os textos de habilidades de monstros traduzidos em `src/dados/textos-habilidades.mjs` (e o original em inglês usado só pelos testes, em `tests/fixtures/srd-textos-en.json`) vêm do **System Reference Document 5.1** ("SRD 5.1"), de Wizards of the Coast LLC, disponível em <https://dnd.wizards.com/resources/systems-reference-document>.

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

A tabela `src/dados/srd-monstros.mjs` traz só dados de ficha do SRD 5.1 (tamanho, tipo, alinhamento, resistências, imunidades, perícias, idiomas e desafio); os ambientes vêm do catálogo aberto do Open5e.

**Alterações:** os textos foram traduzidos para o português do Brasil e **adaptados às regras do Skyfall RPG** na hora de aplicar (`src/skyfall-text.mjs`): distâncias em metros, dano como "2d8+7 pontos de dano", testes de resistência e CD trocados por ataque contra a Proteção, condições como no sistema. A tradução-base guarda os números do original (conferidos por teste); o que não tem regra equivalente clara mantém o sentido original e vai para a lista de revisão. Dados, valores de dano e alcance acompanham a rolagem de cada habilidade na ficha. e a lista de parágrafos foi extraída de fichas importadas de um arquivo de monstros do SRD (`srd_5e_monsters.json`, de terceiros). O Open5e (<https://open5e.com>) também publica o SRD 5.1 e indica a licença Open Game License 1.0a para esse mesmo documento. Esta tradução não é endossada pela Wizards of the Coast.

Textos de criaturas que não constam do SRD 5.1 **não** são publicados neste repositório (ficam apenas no computador da mesa, em `.local/`).
