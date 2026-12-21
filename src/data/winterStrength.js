// Settimane personali 13–18, 21 dicembre 2026 – 31 gennaio 2027.
// Nessun gruppo di esercizi alternati. Il timer usa la pausa di ogni singola serie.
const days = {
  0: {
    title: 'Parte alta A', focus: 'Panca e trazioni', cardio: 15,
    lifts: [
      ['Distensioni su panca con manubri', 3, '8–10', 120, 'Panca piana e piedi stabili. Scendi con gli avambracci verticali, poi spingi senza far urtare i manubri. Annota i kg per mano.'],
      ['Trazioni', 3, '4–8', 120, 'Presa comoda poco più larga delle spalle. Sali senza slancio e controlla la discesa. Se non arrivi a quattro, usa il lat pulldown della Unica e annotalo.'],
      ['Rematore alla Unica, presa stretta', 3, '8–12', 90, 'Maniglia stretta sul cavo basso. Porta i gomiti indietro verso i fianchi e accompagna il ritorno senza oscillare.'],
      ['Alzate laterali', 2, '12–15', 60, 'Gomiti morbidi. Alza i manubri fino alle spalle senza prendere slancio.'],
      ['Curl bicipiti alla Unica', 2, '10–12', 60, 'Appoggia le braccia sul supporto. Tieni le spalle ferme e distendi i gomiti con controllo.'],
    ],
  },
  1: {
    title: 'Gambe A', focus: 'Squat e catena posteriore', cardio: 10,
    lifts: [
      ['Squat con un manubrio al petto', 3, '8–12', 120, 'Prima una prova senza carico. Tieni il manubrio vicino al petto e i talloni in appoggio.'],
      ['Stacco rumeno manubri', 3, '8–10', 120, 'Ginocchia morbide. Sposta indietro il bacino con i manubri vicini alle gambe. Fermati prima che la schiena si incurvi.'],
      ['Leg extension alla Unica', 2, '10–15', 90, 'Allinea il ginocchio al fulcro e regola il rullo sopra le caviglie. Accompagna il ritorno.'],
      ['Polpacci su gradino', 2, '12–15 / lato', 60, 'Appoggiati a un sostegno stabile, sali sulla punta e scendi lentamente. Parti a corpo libero.'],
      ['Plank laterale', 2, '20–30 s / lato', 60, 'Gomito sotto la spalla, bacino in linea. Se serve, appoggia le ginocchia.', false],
    ],
  },
  3: {
    title: 'Parte alta B', focus: 'Unica, rematore e spalle', cardio: 15,
    lifts: [
      ['Lat pulldown alla Unica', 3, '8–12', 120, 'Monta la barra sul cavo alto. Tirala davanti verso la parte alta del petto senza dondolare.'],
      ['Chest press alla Unica', 3, '8–12', 120, 'Regola la seduta con le impugnature all’altezza del petto. Mantieni la schiena appoggiata.'],
      ['Rematore a un braccio', 2, '10–12 / lato', 90, 'Mano e ginocchio sulla panca. Porta il gomito verso l’anca senza ruotare il busto.'],
      ['Spinte spalle manubri', 2, '8–12', 90, 'Tieni le costole basse. Spingi i manubri sopra la testa senza inarcare la schiena.'],
      ['Pectoral fly alla Unica', 2, '10–15', 60, 'Appoggia gli avambracci, avvicinali davanti al petto e riapri senza forzare le spalle.'],
      ['Estensioni tricipiti sopra la testa', 2, '10–12', 60, 'Tieni un manubrio con due mani e i gomiti stabili. Fletti ed estendi senza muovere il busto.'],
    ],
  },
  5: {
    title: 'Gambe B', focus: 'Lavoro su una gamba e glutei', cardio: 10,
    lifts: [
      ['Affondo bulgaro', 3, '8–10 / lato', 120, 'Piede dietro sulla panca stabile. Comincia senza pesi. Mantieni il ginocchio davanti in linea con il piede.'],
      ['Estensione anca alla Unica con cavigliera', 3, '10–12 / lato', 90, 'Aggancia la cavigliera al cavo basso. Tieniti a un sostegno e porta indietro la gamba senza inarcare la schiena.'],
      ['Affondo indietro', 2, '8 / lato', 90, 'Fai un passo indietro e ritorna spingendo sul piede davanti. Comincia senza pesi e alterna i lati.'],
      ['Stacco rumeno manubri', 2, '10–12', 90, 'Usa un carico comodo. Porta indietro il bacino tenendo i manubri vicini alle gambe. Lascia tre ripetizioni di margine.'],
      ['Polpacci su gradino', 2, '12–15 / lato', 60, 'Una mano in appoggio. Scendi con controllo e fai una pausa in alto.'],
      ['Plank laterale', 2, '20–30 s / lato', 60, 'Mantieni il bacino in linea. Respira con regolarità e ripeti sull’altro lato.', false],
    ],
  },
};

export const winterProgression = [
  'Prendi confidenza con le quattro sedute. Tieni tre ripetizioni di margine e registra carico e ripetizioni.',
  'Mantieni il peso. Se la tecnica resta pulita, aggiungi una ripetizione per serie entro il limite indicato.',
  'Lascia due ripetizioni di margine. Aumenta il carico di un solo scatto se hai raggiunto il limite alto in tutte le serie.',
  'Settimana di scarico. Al massimo due serie, tre ripetizioni di margine e camminata facile.',
  'Riprendi i carichi precedenti solo se hai recuperato. Tieni due ripetizioni di margine.',
  'Confronta le prime serie con quelle di dicembre a parità di carico. Annota anche la fatica.',
];

export function winterStrength(week, index, light = false) {
  const day = days[index], goal = winterProgression[week - 13];
  if (!day || !goal) return null;
  const reduced = light || week === 16;
  const cardio = light ? 8 : reduced ? 10 : day.cardio;
  const exercises = [
    ['Camminata sul tapis roulant', '5 min', { block:'Riscaldamento', cue:'Parti in piano a passo comodo. Puoi anche camminare fuori o marciare sul posto.' }],
    ['Regolazioni della Unica e serie di prova', '3 min', {block:'Preparazione', cue:'Controlla panca, appoggi e perno dei pesi. Prima del primo esercizio fai una serie facile di prova.'}],
    ...day.lifts.slice(0, light ? 3 : undefined).map(([name, count, reps, rest, cue, trackLoad = true]) =>
      [name, (reduced ? 2 : count) + ' × ' + reps, { block:rest >= 90 ? 'Forza' : 'Complementari', cue, rest, trackLoad }]),
    ['Camminata finale sul tapis roulant', cardio + ' min', { block:'Cardio', cue:(reduced
      ? 'Cammina a ritmo facile.'
      : 'Cammina a passo sostenuto, sul tapis roulant o fuori. Mantieni un ritmo che ti permetta di parlare per frasi intere.')+' Rallenta negli ultimi due minuti.' }],
  ];
  const sets = exercises.reduce((n,[,line]) => n + (Number(line.match(/^(\d+) ×/)?.[1]) || 0), 0);
  const minutes = light ? 35 : reduced ? 50 : 60;
  return {type:'strength', day:['Lunedì','Martedì',null,'Giovedì',null,'Sabato'][index], weeklyStrength:true, unica:true, winter:true,
    short:day.title, duration:'≈ '+minutes+' min', scheduledMinutes:minutes, sets, cardio,
    detail:day.focus+' · '+sets+' serie e '+cardio+' min di cardio. Completa tutte le serie prima di cambiare esercizio.',
    coaching:light ? 'Tre esercizi. Lascia almeno tre ripetizioni di margine e recupera tra le serie.' : goal,
    exercises};
}
