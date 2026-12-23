import { MOVES } from '../data/mmaMoves.js';
import { phaseNames } from './focus.js';

// La prima frase descrive il segnale rilevato. Le istruzioni successive
// riguardano il gesto da provare, senza dedurre forza, equilibrio o contatto.
const ROWS = ['Piedi', 'Anche', 'Busto', 'Colpo'];
const plain = {
  guard: {
    says: 'controlla la mano libera',
    what: 'In parte del gesto il polso della mano libera appare più basso della guardia. Controlla se scende già mentre parte l’altro pugno.',
    how: 'Fermati alla massima estensione del colpo. L’altra mano deve essere già vicina alla guancia, con il gomito raccolto.',
    phase: 2, row: 2,
  },
  load: {
    says: 'controlla la partenza del gancio',
    what: 'Nell’immagine la mano si allarga oltre la spalla e scende prima del gancio. Può essere un caricamento visibile anche all’avversario. Verifica il punto in cui il pugno cambia direzione.',
    how: 'Prova il passaggio dal diretto al gancio a vuoto. Richiama la mano davanti alla guancia, poi disegna un arco corto girando con il busto.',
    phase: 0, row: 3,
  },
  extend: {
    says: 'verifica la distanza',
    what: 'L’allungo rilevato è corto rispetto al riferimento. Un braccio rivolto verso la camera può apparire più corto sullo schermo.',
    how: 'Riguarda il colpo di tre quarti. Porta la spalla verso il mento e lascia il gomito morbido alla fine del movimento.',
    phase: 2, row: 3,
  },
  return: {
    says: 'richiama la mano',
    what: 'Tra il picco del colpo e il ritorno in guardia è passato più tempo del previsto. Controlla se la mano fa una pausa in fondo al gesto.',
    how: 'Prova un colpo per volta. Al termine richiama subito la mano verso la guancia e fermati lì per un istante.',
    phase: 3, row: 3,
  },
  rotate: {
    says: 'osserva la rotazione delle spalle',
    what: 'La linea delle spalle cambia poco dalla posizione iniziale. Una ripresa di profilo può nascondere parte della rotazione.',
    how: 'Ripeti lentamente e confronta le linee di spalle e bacino all’inizio e al termine del colpo.',
    phase: 1, row: 1,
  },
  elbow: {
    says: 'confronta gomito e pugno',
    what: 'Al picco del gancio, gomito e pugno appaiono ad altezze diverse. Se le braccia si sovrappongono, controlla anche il fotogramma precedente.',
    how: 'Nel gancio alla testa, osserva il braccio piegato e il gomito vicino alla linea del pugno. Mantieni l’arco compatto mentre giri.',
    phase: 2, row: 3,
  },
  kickGuard: {
    says: 'controlla la copertura del viso',
    what: 'Durante il gesto la mano di copertura appare alta per meno della metà dei campioni leggibili.',
    how: 'Fermati quando la gamba sale e confronta la posizione delle mani con quella della dimostrazione.',
    phase: 2, row: 2,
  },
  lean: {
    says: 'ricontrolla l’inclinazione del busto',
    what: 'Nell’immagine le spalle si spostano molto rispetto al bacino. Dal video da solo è difficile capire come hai distribuito il peso.',
    how: 'Metti in pausa all’inizio e alla fine del gesto. Confronta la linea fra spalle e bacino con quella della figura.',
    phase: 1, row: 2,
  },
  level: {
    says: 'verifica l’altezza del colpo',
    what: 'Il coach stima un’altezza diversa da quella prevista nella sequenza. Controlla dove arriva il colpo rispetto al busto.',
    how: 'Ripeti lentamente seguendo l’altezza del bersaglio indicata nella dimostrazione.',
    phase: 2, row: 3,
  },
  side: {
    says: 'controlla quale lato ha letto la camera',
    what: 'Il lato riconosciuto è diverso da quello previsto. Quando un braccio copre l’altro, il coach può scambiarli.',
    how: 'Verifica quale piede è avanti e quale guardia hai selezionato. Segui prima il gomito, poi la mano nel replay.',
    phase: 2, row: 3,
  },
  kind: {
    says: 'gesto da verificare',
    what: 'Il movimento rilevato è compatibile con più gesti. Questa lettura da sola non basta per indicarli con certezza.',
    how: 'Rivedi il tratto a metà velocità e confronta la traiettoria con quella della guida. Se il coach ha sbagliato, puoi contestare la lettura.',
    phase: 2, row: 3,
  },
};

export function explainIssue(issue, moveId) {
  if (!Object.hasOwn(plain,issue?.key)) return null;
  const base=plain[issue.key];
  const move=MOVES[moveId];
  const how=issue.key==='side' && move?.limb?.endsWith('Leg')
    ? 'Verifica la guardia selezionata e segui il ginocchio della gamba che si alza nel replay.'
    : issue.key==='elbow' && moveId==='bodyHook'
    ? 'Riguarda la discesa sulle gambe e il gomito vicino al fianco durante la rotazione.'
    : base.how;
  return {
    ...base,how,
    where: ['Focus 3D',move?.name,phaseNames[base.phase],ROWS[base.row]].filter(Boolean).join(' · '),
  };
}
export const explainedKeys = Object.keys(plain);

// Le correzioni che il coach può dare su ciascun colpo, in ordine di frequenza.
const straight = ['guard', 'extend', 'return', 'lean'];
const kicks = ['kickGuard', 'lean', 'level'];
const byMove = {
  jab: straight, cross: [...straight, 'rotate'], bodyCross: ['level', 'guard', 'extend', 'rotate'],
  hook: ['load', 'elbow', 'guard', 'return'], rearHook: ['elbow', 'guard', 'return', 'rotate'],
  bodyHook: ['load', 'elbow', 'level', 'guard'],
  uppercut: ['guard', 'return'], rearUppercut: ['guard', 'return', 'rotate'],
  leadElbow: ['guard'], rearElbow: ['guard'], rearKnee: ['kickGuard', 'lean'], teep: ['kickGuard', 'lean'],
  lowKick: kicks, bodyKick: kicks, headKick: kicks, switchKick: kicks,
};
export const correctionsFor = moveId => (byMove[moveId] || []).map(key=>({key,...explainIssue({key},moveId)}));
