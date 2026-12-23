/**
 * Kravokia. Texto próprio, escrito a partir das fontes; `source` diz de onde veio cada coisa.
 * "via módulo" = consta em book-world/book-items, sem nova conferência na página do PDF.
 * `campanha` = criado para a mesa. Preço e efeito de item saem sempre de book-items.mjs.
 */
import {BASE_ITEMS} from '../book-items.mjs';

const book=(name,qty=null,extra={})=>{
  const item=BASE_ITEMS.find(row=>row.name===name);
  if(!item||!Number.isInteger(item.price))throw Error(`Kravokia: item sem preço no livro: ${name}`);
  return {name,price:item.price,qty,effect:item.summary??item.note??'',...extra};
};
const service=(name,effect)=>book(name,null,{service:true,...(effect?{effect}:{})});
const LIVRETO='Livreto de Campanha (edição antiga)';

export const KRAVOKIA=Object.freeze({
  placeId:'kravokia',regionId:'mirmir',name:'Kravokia',subtitle:'Capital',
  info:{
    arrival:'A areia acaba de repente, num paredão de torres escuras. Fumaça colorida sobe por dutos que saem do chão, e um ronco de máquina velha atravessa as paredes e a sola das botas.\nNo alto dos telhados, fileiras de gárgulas olham para a rua. Ninguém aqui anda devagar. Vocês têm a impressão de que uma das gárgulas estava virada para o outro lado.',
    government:'Conselho de Secretários, liderado pela shankir. O povo a elege em praça pública; ela decide os impostos e nomeia os cargos.',
    climate:'Árido. Dias secos e tempestades de areia no deserto em volta.',
    people:'Maioria sanguir, com humanis, elfes e walshies que abriram tavernas, estalagens e laboratórios.',
    dangers:'Tempestades de areia, escorpiões do tamanho de búfalos perto das ruínas e gárgulas que nem sempre são estátuas.',
    laws:'Cultuar o titã Warpinier é crime. Se alguém nomeado pela shankir é condenado, ela mesma executa a pena, e o sangue vira insumo alquímico para a cidade.'
  },
  entries:[
    {id:'diretorio-carmesim',group:'organizations',name:'Diretório Carmesim',origin:'vazio'},
    {id:'conselho',group:'organizations',name:'Conselho de Secretários',kind:'Governo',origin:'livreto',source:`${LIVRETO}, p. 40-41`,
      summary:'Administra a cidade ao lado da shankir. Cada secretaria cuida de uma parte da vida em Kravokia, dos impostos aos laboratórios.',
      secret:'Nenhuma fonte dá nome à shankir atual nem aos secretários. Escolha alguém do banco em "NPCs ligados".',
      details:[['Função','Governar, cobrar impostos e nomear cargos'],['Liderança','Shankir, eleita pelo povo']]},
    {id:'balazkova',group:'organizations',name:'Família Balazkova',kind:'Família nobre',origin:'livro',source:'Livro Básico, p. 350 (via módulo)',
      summary:'Uma das casas que lideraram a revolta contra Warpinier. Disputa a cadeira de shankir há gerações.',
      details:[['Função','Poder político'],['Modos','Roupas extravagantes e cabelos coloridos por magia (Kravokia.docx)'],['Negócios','Mercado das Maravilhas Alquímicas (Kravokia.docx)']]},
    {id:'polat',group:'organizations',name:'Família Pölat',kind:'Família nobre',origin:'livro',source:'Livro Básico, p. 350 (via módulo)',
      summary:'A outra grande casa de Kravokia, rival dos Balazkova na política da cidade.',
      secret:'O livreto antigo e o seu Kravokia.docx chamam esta casa de Duris. Se a mesa já usa Duris, é só trocar o nome em Editar.',
      details:[['Função','Poder político']]},
    {id:'impirish-noitu',group:'organizations',name:'Impirish Noitu',kind:'Escola arcana',origin:'livro',source:'Escolas de Magia, Jogo Organizado T01 Ep01',
      summary:'Escola magitécnica que mistura invenção e magia de sangue. É uma das cinco escolas arcanas de Opath.',
      details:[['Função','Ensino e pesquisa magitec'],['Rivais','As outras escolas, no torneio CAO']]},
    {id:'pro-warpinier',group:'organizations',name:'Fiéis de Warpinier',kind:'Grupo clandestino',origin:'livreto',source:`${LIVRETO}, p. 83`,
      summary:'Dizem que ainda há quem reze ao titã preso na Garoa. Falar disso em voz alta esvazia uma mesa.',
      secret:'O grupo existe e quer libertar Warpinier. A shankir abafa qualquer notícia sobre ele. O nome do grupo é da mesa; o livreto não dá um.',
      details:[['Função','Libertar o titã'],['Situação','Fora da lei']]},

    {id:'frascos-cruzados',group:'shops',name:'Os Frascos Cruzados',kind:'Alquimia',origin:'campanha',source:'Loja criada para a mesa; preços do Livro Básico, p. 233 (via módulo)',
      post:'Alquimista',roles:['merchant'],hints:['alquim','poção','laborat','botic','frasco'],
      summary:'Porta estreita, balcão de pedra e uma parede inteira de vidros que tremem com as máquinas do subsolo. O nome vem da face da moeda local, que traz dois frascos cruzados.',
      secret:'Parte do estoque sai de um laboratório que não aparece nos registros do Conselho. Quem pergunta pela origem paga mais caro na próxima visita, ou recebe um convite para descer.',
      details:[['Por que aqui','A alquimia dos laboratórios subterrâneos abastece outras regiões']],
      rumors:['Um dos vidros da prateleira de cima não está à venda, e muda de cor quando um sanguir passa.'],
      goods:[book('Poção de Cura',6),book('Poção de Cura Maior',2),book('Poção de Escalada',4),book('Poção de Resistência a Dano',2),book('Poção de Invisibilidade',1),book('Antídoto',5),book('Antitoxina',3),book('Ácido',4),book('Fogo Kishi',4),book('Veneno Básico',2)]},
    {id:'ultima-duna',group:'shops',name:'Caravana da Última Duna',kind:'Suprimentos do deserto',origin:'campanha',source:'Loja criada para a mesa; preços do Livro Básico, p. 231 e 237 (via módulo)',
      post:'Caravaneiro',roles:['merchant'],hints:['caravan','deserto','guia','viaj','suprimento','duna'],
      summary:'Três carroças encostadas no portão, toldo de lona e cheiro de couro quente. Vende o que mantém gente viva entre um oásis e outro.',
      secret:'A caravana também compra relíquias tiradas das ruínas, sem perguntar de quem eram. Quem vende ali entra na lista de alguém.',
      details:[['Por que aqui','Caravanas de sanguirs e anuros cruzam Mirmir'],['Costume','Aceita escambo; o valor da troca é decisão sua']],
      rumors:['A última caravana voltou com uma carroça a mais do que levou.'],
      goods:[book('Rações (1 dia)',40),book('Águalin',3),book('Tenda (para duas pessoas)',4),book('Saco de dormir',8),book('Roupas (viagem)',8),book('Mochila',6),book('Corda de cânhamo (15 m)',6),book('Corda de seda (15 m)',3),book('Lanterna',4),book('Pá',4),book('Kit de curandeiro',3),book('Precision T',2),book('Lunax',2),book('Tá-ali!',1)]},

    {id:'convite',group:'customs',name:'Só entre com convite',kind:'Etiqueta',origin:'livro',source:'Livro Básico, p. 92',
      summary:'Sanguirs não entram em propriedade alheia sem convite, a menos que tenham deixado ali algum objeto sob os cuidados de alguém. Em Kravokia, convidar em voz alta é boa educação.'},
    {id:'vitae',group:'customs',name:'Vitae é tabu',kind:'Crença',origin:'livro',source:'Livro Básico, p. 91',
      summary:'A maioria evita beber sangue. Acreditam que isso alimenta Warpinier e pode trazê-lo de volta pela Garoa.'},
    {id:'eleicao',group:'customs',name:'Voto na praça',kind:'Política',origin:'livreto',source:`${LIVRETO}, p. 40`,
      summary:'A shankir é escolhida à vista de todos, em praça pública. Historicamente, o cargo ficou com mulheres das duas grandes famílias.'},
    {id:'sangue-insumo',group:'customs',name:'Sangue move máquina',kind:'Trabalho',origin:'livro',source:'Livro Básico, p. 91',
      summary:'Sangue sanguir serve de combustível para construções alquímicas. Há quem fuja dos laboratórios e vire mercenário.'},
    {id:'escorpiao',group:'customs',name:'"Grandão como um escorpião"',kind:'Expressão',origin:'livreto',source:`${LIVRETO}, p. 39`,
      summary:'Serve para qualquer coisa enorme: uma dívida, um prédio, um problema.'},

    {id:'osso-suado',group:'taverns',name:'Osso Suado',kind:'Taverna e estalagem',origin:'campanha',source:'Taverna da mesa; preços do Livro Básico, p. 235 (via módulo)',
      post:'Taverneiro',roles:['merchant'],hints:['tavern','estalag','cozinh','bebida','cervej','hosped'],
      summary:'O salão fica meio andar abaixo da rua, encostado nos dutos de um laboratório. As paredes pingam o dia inteiro. No centro, a costela de um escorpião gigante serve de balcão, sempre úmida: daí o nome.',
      secret:'O duto atrás da despensa leva aos laboratórios subterrâneos. Quem paga hospedagem luxuosa dorme ao lado dele e escuta conversas que não devia.',
      details:[['Clima','Quente, abafado e barulhento; as conversas somem no ronco dos canos'],['Quem aparece','Operários dos laboratórios, caravaneiros e exploradores de ruínas'],['Regra da casa','Sanguir espera na escada até alguém da mesa convidar']],
      rumors:[
        'O alquimista Zahkir está montando um autômato gigantesco em algum laboratório escondido.',
        'Um walshie chamado Zakarias voltou do deserto com um saco de Moedas do Destino.',
        'Uma bruxa hospedada no Morcego Perneta lê a sorte com um baralho mágico.',
        'Tem gente juntando dinheiro para uma expedição que quer deter a Garoa.'
      ],
      goods:[
        book('Caneco de Cerveja',null,{effect:'Escura e servida quase morna. Só sabor, sem efeito de regra.'}),
        book('Drink Regional',null,{effect:'Suor do Osso: destilado de cacto que pinga do gargalo. Só sabor, sem efeito de regra.'}),
        book('Vinho (Garrafa)',null,{effect:'Tinto de fora, caro no deserto. Só sabor, sem efeito de regra.'}),
        service('Refeição Simples'),service('Refeição Modesta'),service('Refeição Luxuosa'),
        service('Hospedagem Simples'),service('Hospedagem Modesta'),service('Hospedagem Luxuosa')
      ]},

    {id:'maquina-zahkir',group:'quests',name:'A máquina de Zahkir',kind:'Investigação',origin:'livreto',source:`Boato do ${LIVRETO}, p. 41; passos criados para a mesa`,at:'osso-suado',
      summary:'Operários do Osso Suado reclamam de peças que somem dos laboratórios. Todos falam o mesmo nome: Zahkir.',
      secret:'O boato é verdadeiro ou não, à sua escolha. Se for, o autômato está quase pronto e falta só a fonte de energia: sangue sanguir.',
      tasks:['Descobrir quais peças sumiram','Encontrar o laboratório escondido','Decidir o que fazer com a máquina'],reward:'A combinar'},
    {id:'moedas-destino',group:'quests',name:'As Moedas do Destino',kind:'Exploração',origin:'livreto',source:`Boato do ${LIVRETO}, p. 41; passos criados para a mesa`,at:'ultima-duna',
      summary:'Zakarias voltou rico do deserto e não conta de onde. A caravana quer saber qual ruína ele achou.',
      secret:'Ele devolveria tudo se pudesse. Desde que voltou, uma moeda aparece no bolso dele toda manhã.',
      tasks:['Achar Zakarias','Descobrir de que ruína vieram as moedas','Chegar lá antes dos outros exploradores'],reward:'A combinar'},
    {id:'fuga-laboratorio',group:'quests',name:'Quem fugiu do subsolo',kind:'Resgate',origin:'campanha',source:'Criada para a mesa a partir do Livro Básico, p. 91',at:'frascos-cruzados',
      summary:'Um sanguir usado como fonte de sangue escapou de um laboratório. O dono da loja oferece dinheiro para quem o encontrar primeiro.',
      secret:'Quem fugiu conhece o laboratório clandestino que abastece Os Frascos Cruzados. O contratante quer silêncio, não resgate.',
      tasks:['Encontrar quem fugiu','Ouvir o outro lado da história','Escolher de que lado ficar'],reward:'A combinar'},

    {id:'laboratorios',group:'places',name:'Laboratórios subterrâneos',kind:'Distrito produtivo',origin:'livreto',source:`${LIVRETO}, p. 40-41`,
      summary:'Uma rede sob a cidade inteira, que trabalha dia e noite em vacinas, combustível e soluções do cotidiano. Os dutos levam a fumaça até a rua.'},
    {id:'praca',group:'places',name:'Praça do voto',kind:'Praça',origin:'livreto',source:`${LIVRETO}, p. 40; nome criado para a mesa`,
      summary:'Onde o povo escolhe a shankir. Fora de eleição, é ponto de encontro e de discurso.'},
    {id:'telhados',group:'places',name:'Telhados das gárgulas',kind:'Paisagem',origin:'livreto',source:`${LIVRETO}, p. 40`,
      summary:'Fileiras de gárgulas de pedra no alto dos prédios góticos.',secret:'Algumas são criaturas de verdade, camufladas entre as estátuas.'},
    {id:'ruinas',group:'places',name:'Ruínas da cidade ancestral',kind:'Ruína',origin:'livreto',source:`${LIVRETO}, p. 39 e 41`,
      summary:'Kravokia nasceu junto dos restos de uma cidade muito mais velha. De lá ainda saem artefatos.'}
  ]
});
