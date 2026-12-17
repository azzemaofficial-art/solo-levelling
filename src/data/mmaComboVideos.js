import { MOVES } from './mmaMoves.js';

// Tutorial sportivi controllati con YouTube oEmbed il 16/12/2026.
// I video delle singole tecniche non sono presentati come combo intere.
const clip = (id, channel, start, end) => ({ id, channel, start, end });
const hooks = clip('1ZZncRfkt0A', 'FightCamp');
const uppercuts = clip('KcagWYVfvBg', 'FightCamp');
const elbows = clip('NUpr4A-4nJw', 'Combat Culture');
const knees = clip('z6argMW5Dtw', 'AKA Thailand');
const wrestling = clip('pZbZJbmSa1w', 'Prime Wrestling System');
const techniques = {
  jab: clip('71nmi6nGcrY', 'Tony Jeffries'),
  cross: clip('qJOeqX7Yx5M', 'Tony Jeffries', 449),
  hook: hooks, rearHook: hooks, uppercut: uppercuts, rearUppercut: uppercuts,
  bodyHook: clip('8LGvOT4nYPk', 'THE ARENA'),
  bodyCross: clip('6oTPpBwJZWA', 'Deniz Ates'),
  leadElbow: elbows, rearElbow: elbows, clinch: knees, rearKnee: knees,
  teep: clip('xoxnkg_poU8', 'TAG Muay Thai'),
  lowKick: clip('-hHmGfZyAfM', 'Damien Trainor'),
  bodyKick: clip('jDf9fxofJ9s', 'Kru Bird Muay Thai'),
  headKick: clip('EkVMYpWrINM', 'YOKKAO'),
  switchKick: clip('leWzMtZtHBI', 'Coach Micah B.'),
  check: clip('ux_37AZky4w', 'Budo Brothers'),
  slip: clip('-cfSa-gBxtc', 'FightCamp'),
  roll: clip('PMXFKhd9ojg', 'Dundee Kim'),
  parry: clip('YYbGthO40d8', 'Coach Jonnie Salmon'),
  feint: clip('EBx360i1eTU', 'Pullmans Gym'),
  levelChange: wrestling, doubleLeg: wrestling, sprawl: clip('6DYyE4pB7qs', 'DICK’S · Wrestling 101'),
};
const camp = (start, end) => clip('kzOuIDYXCHg', 'FightCamp', start, end);
const fagan = number => ({ ...clip('Acc7R4cr6F4', 'Sean Fagan'), note: 'Esercizio ' + number });
const sequences = {
  '1-2-5-2': clip('Dutdlu9_pms', 'Deniz Ates'),
  '3b-3': { ...clip('czechZ2z_4A', 'BoxingwithEddie'), note: 'Esercizio 5' },
  '1-2-hk': clip('rz33D3ukFU8', 'RDX Sports'),
  'sw-2': fagan(16),
  'lk-2': clip('Ok1CSHDPpXo', 'Sean Fagan'),
  '1-2-e1': fagan(8), '1-e2': fagan(7),
  '1-2': clip('GhKHCOR_Gsw', 'Precision Striking'),
  '1-1-2': clip('UsL8kN06KrA', 'Tony Jeffries'),
  '1-2-3': clip('MfqAtf_VGMY', 'RDX Sports'),
  '2-3-2': camp(127, 173), '1-2-3-2': camp(247, 284),
  '1-2b': { ...techniques.bodyCross, note:'Dimostrazione in guardia mancina' }, '6-3-2': camp(209, 247),
  '1-2-lk': clip('Ll688YigdSo', 'Coach Zake'),
  '1-2-3-lk': clip('Av2p-H82x0U', 'Musou Movement', 30, 199),
  '1-bk': clip('78J-KVQECtM', 'TAG Muay Thai'),
  'teep-1-2': clip('8Af8yqSDBXk', 'Owen King'),
  '1-2-clinch-k': clip('zLes5gkTslw', 'TAG Muay Thai'),
  'slip-2': clip('nrs9g4b2mkQ', 'Zero2Fighter'),
  '1-2-dl': clip('4VPRB9w2gdw', 'Peter Mettler Martial Arts'),
  'feint-dl': clip('PNZumPiVk58', 'Coach Ali Baba'),
};

// Qui il gesto è parte di un esercizio più lungo o con una variante.
const mitts = (start,end) => clip('5RBSntR6_os','Tony Jeffries',start,end);
const examples = {
  '1-sprawl-lk': { ...clip('1td9_nQlQU8','Howcast'), note:'Varianti dei passaggi' },
  '1-6-3-2': mitts(1224,1264),
  '1-2-3-bk': clip('OReuXwcWLbo','Jermus The Thermos',263,334),
  '2-3-lk': clip('9Z8dcItvJw8','Sean Fagan'),
  '3-e2': clip('l97xUvqzYJM','Spring Sia',521,748),
  'clinch-k2': clip('ywj6ZVBJnJk','Evolve Mixed Martial Arts'),
  'parry-1-2': clip('CoTHMeYHeAg','TAG Muay Thai'),
  'roll-3': mitts(1542,1581),
  'check-2': { ...clip('LpIyAdnMfAs','Focused Fight Team'), note:'Esercizio 6' },
  'slip-3b': mitts(751,813), 'slip-2-3': mitts(193,252),
  'sprawl-1-2': { ...clip('RqbKNo59yVg','Nomad Mixed Combat'), note:'Terzo round' },
};

// Riferimenti a intervalli osservati. Sono esercizi o varianti e non
// certificano l'intera sequenza, la guardia o angoli precisi del corpo.
const study = (id,channel,start,end,label,focus) =>
  ({id,channel,start,end,label,focus,type:'example',study:true,moves:[]});
function dagestan(moves) {
  const has=(...ids)=>ids.some(id=>moves.includes(id));
  const result=[];
  if (has('doubleLeg','levelChange','feint')) {
    result.push(study('5UM8d67UKEQ','Vortex Sport',92,99,'Khabib · ingresso dopo i pugni',
      'Guarda il passo davanti, il recupero del piede dietro e il successivo abbassamento del bacino. Fermati alla preparazione.'));
    result.push(study('5JBchtjwdME','Blood & Sweat',44,55,'Abdulmanap · cambio di livello',
      'Osserva quanto spazio resta tra gli appoggi quando scende. È una variante con un compagno, da studiare con l’istruttore.'));
  }
  if (has('lowKick','bodyKick','headKick','switchKick','jab','cross','hook')) {
    result.push(study('1uutyAsGxpU','MMA Jacked Podcast',13,19,'Umar · dai pugni al calcio',
      'Segui il tallone dietro durante i pugni. Al cambio di direzione osserva quale piede resta a terra e come passa il bacino. Esercizio ai colpitori con Javier Mendez.'));
  }
  if (has('cross','roll','hook','slip','bodyCross','bodyHook')) {
    result.push(study('JQqinBl4fa8','Five Deadly Venoms Martial Arts',113,125,'Tecnica di Zabit · spalla e guardia',
      'L’istruttore mostra una variante. Segui la spalla che copre il mento, la mano opposta e lo spostamento della testa. I piedi sono fuori quadro.'));
  }
  return result;
}

export function comboVideos(combo, stance) {
  const full = combo.id === '1-2-5-2' && stance === 'southpaw'
    ? clip('eV0uVBjuBNQ', 'Deniz Ates') : sequences[combo.id];
  const example = examples[combo.id];
  const list = [];
  if (full) list.push({ ...full, moves: [], type:'sequence', label: 'Sequenza completa' });
  if (example) list.push({ ...example, moves: [], type:'example', label:'Esempio in una variante' });
  for (const id of new Set(combo.moves)) {
    const source = techniques[id];
    if (!source) continue;
    const existing = list.find(v => v.id === source.id && v.start === source.start);
    if (existing) {
      existing.moves.push(id);
      if (!full || existing !== list[0]) existing.label += ' e ' + MOVES[id].name.toLowerCase();
    } else list.push({ ...source, type:'technique', moves: [id], label: MOVES[id].name });
  }
  const refs=dagestan(combo.moves);
  list.splice(full || example ? 1 : 0,0,...refs);
  return list;
}
