import test from 'node:test';
import assert from 'node:assert/strict';
import {shortSentence,shortSentences} from '../src/short-sentences.mjs';
test('frases curtas viram português por molde',()=>{
  for(const [en,pt] of [['The sphinx makes two claw attacks.','Faz dois ataques de garra.'],['The dragon makes a tail attack.','Faz um ataque de cauda.'],['The armor makes two melee attacks.','Faz dois ataques corpo a corpo.'],['The erinyes makes three attacks.','Faz três ataques.'],
    ["The sphinx's weapon attacks are magical.",'Os ataques com arma desta criatura são mágicos.'],['The balor’s weapon attacks are magical.','Os ataques com arma desta criatura são mágicos.'],['The unicorn magically regains 11 (2d8 + 2) hit points.','Recupera 2d8+2 pontos de vida por magia.'],
    ['(Costs 2 Actions). The vampire makes one bite attack.','Custa 2 ações. Faz um ataque de mordida.'],['The yeti has advantage on Wisdom (Perception) checks that rely on smell.','Tem vantagem em testes de Percepção (Sabedoria) que usem o olfato.']])assert.equal(shortSentence(en),pt);
});
test('o que não tem molde, e o que já está em português, não muda',()=>{
  for(const same of ['The beast makes two kazoo attacks.','Faz dois ataques de garra.','<p>x</p>'])assert.equal(shortSentence(same),same);
  const pt='<p>O dragão pode respirar ar e água.</p>';assert.equal(shortSentences(pt),pt);
  assert.equal(shortSentences('<p>Escolha.</p><p>Referência original: The deva makes two melee attacks.</p>'),'<p>Escolha.</p><p>Referência original: Faz dois ataques corpo a corpo.</p>');
});
