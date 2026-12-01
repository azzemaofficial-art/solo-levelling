const baseline = [
  'In guardia, fai un passo laterale. Fermati un istante e ritrova la posizione dei piedi da cui sei partito. Alterna i lati.',
  'Cambia orientamento con due piccoli passi. Fermati, poi torna alla base iniziale. Ripeti verso l’altro lato.',
];

export const matWeeks = [
  { week:10, title:'Guardia e cambio di orientamento', sec:45, cues:baseline },
  { week:11, title:'Scarico tecnico in guardia', sec:40, cues:[
    'Sposta lentamente il peso da un appoggio all’altro in guardia. Ritrova il centro dopo ogni spostamento.',
    'Fai un passo corto avanti e torna sulla tua impronta. Ripeti indietro e fermati ogni volta in equilibrio.',
  ] },
  { week:12, title:'Dalla linea alla diagonale', sec:60, cues:[
    'Scegli una linea sul tappeto. Percorrila con due passi in guardia e torna al punto di partenza.',
    'Segui la linea, poi fai un passo in diagonale. Fermati sulla nuova base e torna indietro. Alterna le diagonali.',
  ] },
  { week:13, title:'Cambio di livello e ritorno in base', sec:60, cues:[
    'Dalla guardia, abbassati un poco piegando le ginocchia. Fai una pausa e torna alla posizione di partenza.',
    'Alterna un passo di lato e un cambio di livello sul posto. Ritrova la stessa base prima di cambiare direzione.',
  ] },
  { week:14, title:'Dal tappeto alla guardia', sec:45, cues:[
    'Su un tappeto morbido, parti in mezzo inginocchio. Appoggia una mano se serve, alzati con calma e fermati in guardia.',
    'Torna in mezzo inginocchio con controllo. Cambia la gamba avanti a ogni risalita e ritrova l’equilibrio.',
    'Collega risalita, pausa in guardia e passo laterale. Se tornare a terra è scomodo, ripeti il cambio di livello in piedi.',
  ] },
  { week:15, title:'Round di movimento sul tappeto', sec:60, cues:[
    'Alterna due passi in linea e uno in diagonale. A ogni ritorno ritrova la base di guardia.',
    'Aggiungi un cambio di livello dopo la diagonale. Alterna il lato di partenza al giro successivo.',
    'Collega cambio di orientamento, passo e cambio di livello. Scegli un ritmo che ti consenta di fermarti in equilibrio.',
  ] },
  { week:16, title:'Ripeti la prova di guardia', sec:45, cues:baseline },
];

const checkCues = {
  default:'Per verificare la ripresa, fermati in guardia con entrambi i lati in vista. Cambia lentamente orientamento con i piedi e fermati di nuovo. Rivedi il tratto in cui spalle e anche cambiano posizione.',
  camera:'Appoggia il telefono su un supporto fermo e segna la base sul tappeto. Fai un passo fuori dai segni, torna in guardia e controlla nel replay che lo sfondo resti fermo.',
  covered:'Scegli un’inquadratura in cui si distinguono entrambe le spalle e le anche. Dalla guardia fai un piccolo cambio di orientamento, fermati e rivedi il punto in cui un lato spariva.',
  gap:'Parti fermo in guardia, cambia orientamento con due passi e mantieni la nuova base per un istante. Ferma il replay e confronta due fotogrammi consecutivi per verificare la continuità.',
};
const matchedCue = 'Riprendi dalla stessa posizione del telefono del replay confermato.';

export function matPlan(week, dose = 'standard', decision) {
  const row = matWeeks.find(item => item.week === week);
  if (!row) return null;
  const cues = row.cues.slice(0, dose === 'light' ? 2 : row.cues.length);
  const sec = dose === 'light' ? Math.min(35, row.sec) : row.sec;
  const rest = 30;
  const checkCue = checkCues[decision?.cause] || checkCues.default;
  let change = '';
  if (decision?.kind === 'check') {
    if (week === 16) change = 'Prima della prova, verifica l’inquadratura. I due round ripetono la settimana 10.';
    else { cues[0] = checkCue; change = 'Il primo round diventa una verifica in guardia. Dal secondo riprendi l’esercizio previsto.'; }
  } else if (decision?.kind === 'matched') {
    change = matchedCue;
  }
  const steps = [];
  cues.forEach((text,i) => {
    if (i) steps.push({phase:'rest', sec:rest, text:'Recupera. Se vuoi, apri il replay del round appena concluso.'});
    steps.push({phase:'work', sec, round:i+1, text});
  });
  return { week, title:row.title, cues, sec, rest, rounds:cues.length, steps, change,
    setup: decision?.kind === 'check' && week === 16 ? checkCue : decision?.kind === 'matched' ? matchedCue : '',
    totalSec:cues.length*sec+(cues.length-1)*rest, dose };
}
