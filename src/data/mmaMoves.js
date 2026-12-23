// Repertorio dei colpi del manichino. keys = keyframe del gesto (pose in src/mma/skeleton.js);
// cue = come si fa (letto dal coach), mistake = l'errore tipico, limb = parte evidenziata.
// Numerazione pugni standard: 1 jab, 2 diretto, 3 gancio anteriore, 4 gancio posteriore,
// 5 montante anteriore, 6 montante posteriore.
const k = (pose, move, hold = 0, curve = 'io') => ({ pose, move, hold, curve });

export const MOVES = {
  jab: { num: '1', name: 'Jab', limb: 'leadArm', keys: [k('leadSet', 70), k('jab', 125, 115, 'out'), k('leadBack', 140), k('base', 145, 65)],
    cue: 'Mano anteriore dritta verso il mento, la spalla copre il viso. Espira e torna subito in guardia.',
    mistake: 'Non abbassare la mano posteriore mentre colpisci.' },
  cross: { num: '2', name: 'Diretto', limb: 'rearArm', keys: [k('rearSet', 95), k('cross', 155, 140, 'out'), k('crossBack', 200), k('base', 180, 85)],
    cue: 'Ruota il piede e l’anca posteriori, il pugno parte dritto. La mano anteriore resta sulla guancia.',
    mistake: 'Non sporgerti oltre il ginocchio anteriore.' },
  hook: { num: '3', name: 'Gancio anteriore', limb: 'leadArm', keys: [k('hookLoad', 140), k('hook', 170, 150, 'out'), k('leadFold', 120), k('base', 145, 80)],
    cue: 'Braccio piegato a novanta gradi, gomito all’altezza del pugno. Ruota su piede e anca anteriori.',
    mistake: 'Non caricare il colpo allargando il braccio: si vede arrivare.' },
  rearHook: { num: '4', name: 'Gancio posteriore', limb: 'rearArm', keys: [k('rearOpen', 130), k('rearHook', 160, 145, 'out'), k('rearFold', 120), k('base', 170, 80)],
    cue: 'Ruota tutto il lato posteriore, gomito alto e braccio piegato. Il mento resta dietro la spalla.',
    mistake: 'Non fermare la rotazione a metà.' },
  uppercut: { num: '5', name: 'Montante anteriore', limb: 'leadArm', keys: [k('upperLoad', 160, 40), k('uppercut', 160, 150, 'out'), k('leadFold', 110), k('base', 155, 90)],
    cue: 'Piega leggermente le ginocchia e spingi dal basso verso l’alto, il pugno sale verso il mento.',
    mistake: 'Non abbassare la mano fino alla cintura prima di colpire.' },
  rearUppercut: { num: '6', name: 'Montante posteriore', limb: 'rearArm', keys: [k('rearUpperLoad', 170, 40), k('rearUpper', 170, 150, 'out'), k('rearFold', 120), k('base', 165, 90)],
    cue: 'Scendi sulle gambe, ruota l’anca posteriore e sali con il pugno sotto il mento.',
    mistake: 'Non piegare la schiena: la forza arriva dalle gambe.' },
  bodyHook: { num: '3↓', name: 'Gancio al corpo', limb: 'leadArm', keys: [k('lowLead', 145), k('bodyHook', 165, 140, 'out'), k('lowLead', 110), k('tight', 100), k('base', 105, 70)],
    cue: 'Scendi piegando le ginocchia, non la schiena. Gancio al fegato con il gomito vicino al fianco.',
    mistake: 'Non abbassare la testa in avanti.' },
  bodyCross: { num: '2↓', name: 'Diretto al corpo', limb: 'rearArm', keys: [k('lowRear', 150), k('bodyCross', 170, 135, 'out'), k('lowRear', 140), k('tight', 110), k('base', 100, 70)],
    cue: 'Cambia livello con le gambe e spingi il diretto allo stomaco; la mano anteriore protegge il viso.',
    mistake: 'Non restare giù: colpisci e risali.' },
  leadElbow: { num: 'G1', name: 'Gomito anteriore', limb: 'leadArm', keys: [k('tight', 95), k('leadElbow', 155, 140, 'out'), k('leadFold', 115), k('base', 160, 90)],
    cue: 'Corta distanza: il gomito taglia orizzontale all’altezza del viso, la mano resta vicino alla testa.',
    mistake: 'Solo con protezioni e partner esperto: in sparring leggero niente gomiti.' },
  rearElbow: { num: 'G2', name: 'Gomito posteriore', limb: 'rearArm', keys: [k('rearOpen', 110), k('rearElbow', 165, 145, 'out'), k('rearFold', 120), k('base', 165, 80)],
    cue: 'Ruota l’anca come nel diretto ma da vicino: il gomito posteriore attraversa la linea del mento.',
    mistake: 'Non allungare il braccio: il gomito funziona solo da vicino.' },
  clinch: { num: 'C', name: 'Presa al collo', limb: 'leadArm', keys: [k('tight', 80), k('reach', 145), k('clinch', 160, 285)],
    cue: 'Entra con le mani dietro la testa, gomiti stretti davanti al petto dell’avversario.',
    mistake: 'Non tirare con le braccia distese: usa il peso del corpo.' },
  rearKnee: { num: 'K', name: 'Ginocchiata', limb: 'rearLeg', keys: [k('kneeLift', 145), k('rearKnee', 175, 175, 'out'), k('kneeBack', 150), k('clinch', 170, 80)],
    cue: 'Dal clinch spingi le anche in avanti e sali con il ginocchio posteriore, punta del piede verso il basso.',
    mistake: 'Non inclinarti indietro: le anche vanno avanti.' },
  teep: { num: 'T', name: 'Teep (calcio frontale)', limb: 'leadLeg', keys: [k('teepChamber', 260, 60), k('teep', 200, 200, 'out'), k('teepBack', 135), k('teepChamber', 120), k('base', 275, 90)],
    cue: 'Solleva il ginocchio anteriore e spingi con la pianta del piede allo stomaco, poi richiama.',
    mistake: 'Non lasciare la gamba tesa in fuori: si fa afferrare.' },
  lowKick: { num: 'LK', name: 'Low kick', limb: 'rearLeg', keys: [k('kickStep', 130), k('lowKickChamber', 180), k('lowKick', 200, 200, 'out'), k('lowArc', 155), k('lowKickChamber', 115), k('kickStep', 175), k('base', 155, 100)],
    cue: 'Passo leggero in fuori, ruota il piede d’appoggio e colpisci la coscia con la tibia. Il braccio posteriore bilancia.',
    mistake: 'Non colpire con il piede: si colpisce con la tibia.' },
  bodyKick: { num: 'BK', name: 'Calcio al corpo', limb: 'rearLeg', keys: [k('bodyKickChamber', 200), k('bodyKick', 220, 220, 'out'), k('midArc', 165), k('bodyKickChamber', 130), k('base', 220, 110)],
    cue: 'Gira sul piede d’appoggio, anca che si apre, tibia al fianco. Torna nella tua base.',
    mistake: 'Non tenere il piede d’appoggio piatto e fermo.' },
  headKick: { num: 'HK', name: 'Calcio alla testa', limb: 'rearLeg', keys: [k('headKickChamber', 220), k('headKick', 240, 245, 'out'), k('highArc', 185), k('headKickChamber', 145), k('base', 245, 125)],
    cue: 'Solo quando la mobilità c’è: stesso calcio del corpo ma il ginocchio sale prima e più in alto.',
    mistake: 'Non forzare l’altezza: prima tecnica ed equilibrio.' },
  switchKick: { num: 'SW', name: 'Switch kick', limb: 'leadLeg', keys: [k('switchStep', 200, 50), k('switchLift', 150), k('switchKick', 205, 200, 'out'), k('switchBack', 160), k('switchStep', 190), k('base', 215, 115)],
    cue: 'Cambio rapido dei piedi sul posto, poi calcio circolare con la gamba che era avanti.',
    mistake: 'Non fare un passo grande nel cambio: si vede e perdi tempo.' },
  check: { num: 'CK', name: 'Check (parata del calcio)', limb: 'leadLeg', keys: [k('checkLift', 120), k('check', 155, 255), k('tight', 250), k('base', 85, 75)],
    cue: 'Alza il ginocchio anteriore e ruotalo in fuori: il calcio arriva sulla tibia. Mani in guardia.',
    mistake: 'Non girarti di spalle mentre pari.' },
  slip: { num: 'S', name: 'Schivata esterna', limb: null, keys: [k('tight', 80), k('slip', 150, 155), k('duckIn', 85), k('base', 190, 80)],
    cue: 'Piega leggermente le ginocchia e sposta la testa fuori dalla linea del pugno, di pochi centimetri.',
    mistake: 'Non piegarti di lato con la schiena: si muovono le gambe.' },
  roll: { num: 'R', name: 'Rotolamento (a U)', limb: null, keys: [k('duckIn', 145), k('roll', 165, 90), k('duckOut', 160), k('base', 175, 80)],
    cue: 'Scendi con le ginocchia sotto il gancio disegnando una U, guarda sempre l’avversario, risali dall’altro lato.',
    mistake: 'Non abbassare lo sguardo a terra.' },
  parry: { num: 'P', name: 'Parata', limb: 'rearArm', keys: [k('shield', 80), k('parry', 105, 95, 'out'), k('tight', 100), k('base', 100, 55)],
    cue: 'Piccolo tocco con la mano posteriore che devia il jab verso il basso. Movimento corto.',
    mistake: 'Non inseguire il pugno con il braccio.' },
  feint: { num: 'F', name: 'Finta', limb: 'leadArm', keys: [k('leadSet', 60), k('feint', 95, 65, 'out'), k('tight', 90), k('base', 95, 45)],
    cue: 'Accenna il jab con spalla e mano: basta mezzo movimento per far reagire l’avversario.',
    mistake: 'Non fingere sempre allo stesso modo.' },
  levelChange: { num: 'L', name: 'Cambio di livello', limb: null, keys: [k('tight', 80), k('crouch', 155), k('levelChange', 170, 145)],
    cue: 'Scendi piegando le ginocchia con la schiena dritta, le mani pronte davanti.',
    mistake: 'Non piegarti in avanti con la testa bassa.' },
  doubleLeg: { num: 'DL', name: 'Double leg', limb: null, keys: [k('levelChange', 160), k('doubleLeg', 300, 425, 'out'), k('levelChange', 310), k('crouch', 170), k('base', 270, 130)],
    cue: 'Abbassa il bacino, avanza col piede davanti e spingi col posteriore. In prova a vuoto fermati all’ingresso.',
    mistake: 'Solo su materassina e con istruttore. Mai la testa al centro del petto.' },
  sprawl: { num: 'SP', name: 'Sprawl', limb: null, keys: [k('crouch', 190), k('floorBrace', 220), k('sprawl', 285, 340, 'out'), k('floorBrace', 270), k('crouch', 190), k('base', 245, 140)],
    cue: 'Quando arriva l’atterramento butta le gambe indietro e le anche giù sulle sue spalle, poi rialzati.',
    mistake: 'Non cadere sulle ginocchia.' },
};

// Timeline di una sequenza: partenza in guardia, colpi concatenati, pausa finale.
// tag = indice del colpo nella combo (per evidenziare il passo in corso).
export function comboKeys(moveIds, { lead = 700, tail = 900 } = {}) {
  const keys = [{ pose: 'base', move: 350, hold: lead, curve: 'io', tag: -1 }];
  moveIds.forEach((id,index) => {
    const move=MOVES[id], next=MOVES[moveIds[index+1]];
    if (!move) return;
    // Tra due braccia opposte il richiamo prepara il gesto successivo.
    // Evita la pausa e una seconda rotazione artificiale verso la base.
    const link=['leadArm','rearArm'].includes(move.limb) && ['leadArm','rearArm'].includes(next?.limb)
      && move.limb!==next.limb && move.keys.at(-1).pose==='base';
    const sequence=link ? move.keys.slice(0,-1) : move.keys;
    for (const key of sequence) keys.push({...key, tag:index});
  });
  keys.push({ pose: 'base', move: 350, hold: tail, curve: 'io', tag: moveIds.length });
  return keys;
}
