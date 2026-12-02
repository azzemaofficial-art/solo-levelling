// The home station arrived on Wednesday of week 10. Its first strength session
// is Saturday. Older sessions keep their own exercises and load history.
const warmup = ['Camminata sul tapis roulant', '6 min', { block:'Riscaldamento', light:true,
  cue:'Parti in piano a passo comodo. Dopo due minuti accelera gradualmente finché riesci ancora a parlare per frasi intere.' }];
const setup = ['Regolazioni della Unica e serie di prova', '4 min', { block:'Preparazione alla forza', light:true,
  cue:'Guarda il video della macchina. Con il pacco pesi appoggiato regola la seduta e controlla il perno e la presa. Prova la prima stazione con una serie facile e annota la regolazione.' }];
const finish = ['Camminata finale sul tapis roulant', '6 min', { block:'Defaticamento', light:true,
  cue:'Cammina a ritmo facile. Rallenta negli ultimi due minuti e scendi quando il nastro è fermo.', deloadMinutes:9 }];

const upper = {
  duration:'≈ 42 min', baselineWeek:12,
  detail:'Unica e tapis roulant. Dopo il calcio dai priorità a petto e schiena. La leg extension è un richiamo leggero per le gambe.',
  exercises:[warmup,setup,
    ['Chest press alla Unica', '3 × 8–12', {block:'Forza',light:true,trackLoad:true,
      cue:'Regola la seduta con le impugnature all’altezza del petto. Prova una serie facile, poi spingi tenendo la schiena appoggiata. Annota anche la posizione della seduta.'}],
    ['Lat pulldown alla Unica', '3 × 8–12', {block:'Forza',light:true,trackLoad:true,
      cue:'Usa la barra alta. Da seduto portala davanti verso la parte alta del petto, con il busto fermo. Accompagna la risalita.'}],
    ['Leg extension alla Unica', '2 × 10–15', {block:'Complementari',trackLoad:true,
      cue:'Prepara il rullo per le gambe come nel video. Allinea il ginocchio al fulcro, distendi con controllo e riabbassa lentamente. Dopo il calcio lascia tre ripetizioni di margine.'}],
    ['Curl bicipiti alla Unica', '2 × 10–15', {block:'Complementari',light:true,trackLoad:true,
      cue:'Prepara l’appoggio per le braccia come nel video. Fletti i gomiti e accompagna il ritorno mantenendo ferme le spalle.'}],
    ['Plank laterale', '2 × 20–30 s / lato', {block:'Complementari',light:true,
      cue:'Metti il gomito sotto la spalla e solleva il bacino fino a formare una linea tra spalle, anche e caviglie. Per alleggerire, appoggia le ginocchia come nel secondo video.'}],finish],
};

const lower = {
  duration:'≈ 44 min', baselineWeek:10,
  detail:'Forza per le gambe con i manubri. Sulla Unica riprendi schiena e petto e usi la cavigliera per il lavoro sui glutei.',
  exercises:[warmup,setup,
    ['Squat con un manubrio al petto', '3 × 8–12', {block:'Forza',light:true,trackLoad:true,
      cue:'Prova il primo giro a corpo libero. Tieni il manubrio vicino al petto e scendi fin dove mantieni entrambi i talloni a terra.'}],
    ['Stacco rumeno manubri', '3 × 8–12', {block:'Forza',light:true,trackLoad:true,
      cue:'Avvicina i manubri alle cosce e porta indietro il bacino. Risali mantenendo il carico vicino al corpo.'}],
    ['Rematore alla Unica, presa stretta', '3 × 8–12', {block:'Forza',light:true,trackLoad:true,
      cue:'Monta la maniglia stretta sul cavo basso. Con il busto stabile tira verso l’addome e accompagna il ritorno.'}],
    ['Pectoral fly alla Unica', '2 × 10–15', {block:'Complementari',light:true,trackLoad:true,
      cue:'Sistema gli avambracci sugli appoggi come nel video. Avvicina le braccia davanti al petto e controlla il ritorno, tenendo la schiena appoggiata.'}],
    ['Estensione anca alla Unica con cavigliera', '2 × 10–12 / lato', {block:'Complementari',trackLoad:true,
      cue:'Collega la cavigliera al cavo basso e tieniti a un sostegno stabile. Porta la gamba indietro mantenendo il bacino fermo.'}],finish],
};

export function unicaStrengthSession(week, day) {
  if (week<10 || week>16) return null;
  if (day===5) return lower;
  return day===1 && week>10 ? upper : null;
}

export const unicaProgression = {
  10:'Prima seduta sulla Unica. Fai una serie di prova leggera prima del primo esercizio alla macchina. Scegli un carico con cui avresti ancora 2–3 ripetizioni e annotalo insieme alla regolazione.',
  11:'Scarico. Fai al massimo due serie per esercizio e lascia circa tre ripetizioni di margine. Sulle stazioni nuove prova prima la regolazione con un carico leggero.',
  12:'Riprendi le serie indicate. Registra il carico e le ripetizioni del primo giro con due ripetizioni di margine, così avrai un riferimento personale.',
  13:'Conserva carico e regolazione. Se la serie è fluida, aggiungi una ripetizione restando nell’intervallo indicato.',
  14:'Cerca di ripetere le stesse ripetizioni in tutte le serie con circa due di margine. Annota dove il ritmo comincia a calare.',
  15:'Quando raggiungi il limite alto in tutte le serie con due ripetizioni di margine, prova lo scatto successivo del pacco pesi. Se perdi controllo, torna al carico precedente.',
  16:'Nel primo giro riprendi carico, regolazione e margine della tua seduta di riferimento. Confronta le ripetizioni completate sullo stesso esercizio.',
};
