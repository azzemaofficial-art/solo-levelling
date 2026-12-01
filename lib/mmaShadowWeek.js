import { durationLabel } from './weeklyConditioning.js';

// Timed shadowboxing on the mat. The same prescription drives the card, clock and archive.
const weeks = [
  { week:10, single:[3,135], combo:[4,120], light:[90,105], rest:60, focus:'Trova un ritmo che riesci a ripetere dall’inizio alla fine.' },
  { week:11, single:[3,105], combo:[4,105], light:[90,105], rest:105, focus:'Scarico. Mantieni i gesti familiari e concediti più recupero fra i round.' },
  { week:12, single:[3,135], combo:[4,135], light:[105,105], rest:60, focus:'Alterna due gesti o due sequenze che già conosci, cambiando esercizio tra un round e il successivo.' },
  { week:13, single:[3,150], combo:[4,135], light:[105,120], rest:60, focus:'Ritrova la stessa cadenza quando cambi gesto o sequenza tra i round.' },
  { week:14, single:[4,120], combo:[4,150], light:[120,120], rest:60, focus:'Inserisci una pausa volontaria e riprendi il gesto o la sequenza a memoria.' },
  { week:15, single:[4,135], combo:[4,165], light:[120,135], rest:60, focus:'Confronta una ripetizione iniziale con una finale nei round più lunghi.' },
  { week:16, single:[3,135], combo:[4,120], light:[90,105], rest:60, focus:'Ripeti gesti, tempi e recuperi della settimana 10 per confrontare la tua esperienza.' },
];

const baseline = {
  single:['Scegli il cross a vuoto o un altro colpo singolo che conosci. Ripetilo con una pausa comoda.',
    'Riprendi lo stesso gesto e scegli una ripetizione da ricordare o segnare nel replay.',
    'Riparti alla cadenza del primo round. Nota se riesci a mantenerla fino al segnale.'],
  combo:['Ripassa a vuoto una sequenza che conosci, con una pausa tra le ripetizioni.',
    'Richiama la stessa sequenza a memoria, poi ripetila al tuo ritmo.',
    'Riparti dopo il recupero. Se usi la camera, segna un passaggio da rivedere.',
    'Ripeti la sequenza del primo round. Nota quanto ti costa ricordarla fino alla fine.'],
};
const exercises = {
  10:baseline, 16:baseline,
  11:{single:['Nel round di scarico scegli il gesto della settimana scorsa che ricordi meglio.',
    'Ripetilo a ritmo facile. Fai una pausa ogni volta che vuoi riprendere fiato.',
    'Chiudi con lo stesso gesto e una cadenza che potresti mantenere ancora.'],
    combo:['Scegli la tua sequenza più familiare e ripassala con calma.',
      'Prima di ciascuna ripetizione prenditi il tempo per ricordare tutta la sequenza.',
      'Ripeti a ritmo facile. Riposa quando ne senti il bisogno.',
      'Richiama ancora la sequenza del primo round e valuta lo sforzo.']},
  12:{single:['Scegli due gesti singoli già familiari. Dedica questo round al primo.',
    'Passa al secondo gesto e trova una cadenza altrettanto comoda.',
    'Torna al primo gesto e confronta il ritmo con il round iniziale.'],
    combo:['Scegli due sequenze a vuoto che conosci. Ripassa la prima.',
      'Ripassa la seconda sequenza tenendo le stesse pause.',
      'Richiama a memoria la prima sequenza e ripetila.',
      'Torna alla seconda. Nota quale hai ricordato con più facilità.']},
  13:{single:['Riprendi uno dei due gesti della settimana 12. Scegli una cadenza ripetibile.',
    'Dopo il recupero, ritrova la stessa cadenza con il secondo gesto.',
    'Torna al gesto iniziale. Confronta il ritmo dei primi e degli ultimi secondi.'],
    combo:['Riprendi la prima sequenza della settimana 12 e scegli un ritmo comodo.',
      'Passa alla seconda sequenza provando a mantenere le stesse pause.',
      'Richiama la prima sequenza dopo il cambio. Segna dove hai avuto bisogno di ripensarci.',
      'Riprendi la seconda e confronta la cadenza con il secondo round.']},
  14:{single:['Ripassa un gesto familiare. Scegli un punto del round in cui fermarti volontariamente.',
    'Dopo una breve pausa, riprendi lo stesso gesto al ritmo di prima.',
    'Prova la pausa e la ripartenza con il secondo gesto che conosci.',
    'Torna al gesto del primo round e verifica quanto è facile ritrovare quel ritmo.'],
    combo:['Scegli una delle due sequenze familiari. Ripassala con una pausa tra le ripetizioni.',
      'Allunga volontariamente una pausa, poi richiama la stessa sequenza a memoria.',
      'Ripeti la prova della pausa con la seconda sequenza.',
      'Torna alla prima. Confronta il ricordo dell’ordine prima e dopo la pausa.']},
  15:{single:['Scegli il gesto che vuoi confrontare alla fine del blocco. Segna una ripetizione iniziale.',
    'Ripassa il secondo gesto al ritmo che riesci a sostenere fino al segnale.',
    'Torna al primo gesto. Confronta una ripetizione finale con quella iniziale.',
    'Ripassa il gesto che ti ha richiesto più attenzione. Valuta lo sforzo del blocco.'],
    combo:['Richiama la prima delle due sequenze a memoria. Segna un passaggio che vuoi ritrovare.',
      'Richiama la seconda sequenza mantenendo pause sufficienti.',
      'Torna alla prima. Confronta il passaggio segnato all’inizio e alla fine del round.',
      'Concludi con la seconda sequenza e valuta se ricordi ancora l’ordine con la stessa facilità.']},
};
const checks = {
  camera:'Controlla che telefono e sfondo restino fermi nella ripresa di oggi.',
  covered:'Controlla se entrambe le spalle e le anche sono distinguibili nel tratto che avevi segnato.',
  gap:'Controlla l’intervallo in millisecondi fra i campioni prima di confrontare le due riprese.',
};

export function weeklyShadowPlan(week, dose, lane, decision) {
  const row=weeks.find(item=>item.week===week);
  if (!row || !['single','combo'].includes(lane)) return null;
  const light=dose==='light', combo=lane==='combo';
  const [normalRounds,normalSec]=row[lane];
  const rounds=light ? (combo ? 4 : 3) : normalRounds;
  const sec=light ? row.light[combo ? 1 : 0] : normalSec;
  const rest=light ? 120 : row.rest;
  const cues=exercises[week][lane].slice(0,rounds);
  const reference=decision?.kind==='check' ? decision.reference : null;
  const check=checks[decision?.cause] || 'Confronta la posizione visibile di spalle e anche nelle due riprese.';
  if (reference) {
    const subject=reference.movement==='cross'
      ? (combo ? 'una tua sequenza familiare che comprende il cross segnalato' : 'il cross che hai segnato')
      : (combo ? 'la tua sequenza del replay segnalato' : 'il gesto singolo del replay segnalato');
    cues[0]='In questo round ripassa a vuoto '+subject+' al tuo ritmo. Se usi la camera, ferma lo stesso passaggio per il confronto nel recupero.';
  }
  const steps=[];
  cues.forEach((text,i)=>{
    steps.push({phase:'work',round:i+1,sec,text});
    if (i===rounds-1) return;
    if (i===0 && reference) steps.push({phase:'review',round:1,sec:30,text:check});
    steps.push({phase:'rest',sec:i===0 && reference ? rest-30 : rest,text:'Recupera al tuo ritmo fino al prossimo segnale.'});
  });
  return { week, dose, lane, title:combo ? 'Combo a vuoto' : 'Colpi singoli a vuoto', focus:row.focus, rounds, sec, rest, cues, steps,
    reference, change:reference ? 'Nel primo recupero hai 30 s per confrontare il fotogramma segnalato con il replay di oggi.' : '',
    totalSec:rounds*sec+(rounds-1)*rest };
}

export function shadowScheduleLabel(plan) {
  return plan.rounds+' × '+durationLabel(plan.sec)+' · recupero '+durationLabel(plan.rest);
}
