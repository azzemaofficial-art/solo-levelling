const warmup = ['Camminata sul tapis roulant', '6 min', { block:'Riscaldamento', light:true,
  cue:'Parti in piano a passo comodo. Dopo due minuti accelera gradualmente finché riesci ancora a parlare per frasi intere.' }];
const setup = ['Regolazioni della Unica e serie di prova', '4 min', { block:'Preparazione alla forza', light:true,
  cue:'Guarda il video della macchina. Con il pacco pesi appoggiato regola la seduta e controlla il perno e la presa. Prova la prima stazione con una serie facile e annota la regolazione.' }];
const finish = ['Camminata finale sul tapis roulant', '6 min', { block:'Defaticamento', light:true,
  cue:'Cammina a ritmo facile. Rallenta negli ultimi due minuti e scendi quando il nastro è fermo.', deloadMinutes:9 }];

const upper = {
  duration:'≈ 42 min', baselineWeek:10,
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

// ── Sedute da circa un'ora, settimane 12–16 (10/12/2026). Si alternano una stazione della Unica e un manubrio:
// mentre un muscolo riposa lavora l'altro. Il martedì, dopo il calcio del lunedì, gambe leggere.
const LOAD = { trackLoad:true }, BASE = { trackLoad:true, light:true };
const move = (name, dose, block, cue, extra = {}) => [name, dose, { block, cue, ...extra }];
const cueOf = (day, name) => day.exercises.find(row=>row[0]===name)[2].cue;
const warm8 = [warmup[0], '8 min', warmup[2]], cool5 = [finish[0], '5 min', finish[2]];
const A1 = 'Superserie 1', A2 = 'Superserie 2', A3 = 'Superserie 3', A4 = 'Superserie 4';

const upperLong = {
  duration:'≈ 60 min', baselineWeek:10,
  detail:'Parte alta completa: petto, schiena, spalle e braccia, a coppie. Ieri hai giocato, quindi per le gambe solo un richiamo leggero.',
  exercises:[warm8,setup,
    move('Chest press alla Unica','4 × 6–10',A1,cueOf(upper,'Chest press alla Unica')+' Finita la serie passa subito al rematore.',BASE),
    move('Rematore a un braccio','4 × 8–10 / lato',A1,'Ginocchio e mano in appoggio, schiena piatta. Tira il gomito verso l’anca e scendi in due secondi. Poi recupera 75 secondi.',BASE),
    move('Lat pulldown alla Unica','4 × 8–10',A2,cueOf(upper,'Lat pulldown alla Unica')+' Se hai una sbarra puoi fare trazioni.',BASE),
    move('Spinte spalle manubri','3 × 8–12',A2,'In piedi, addome stretto. Spingi sopra la testa senza inarcare la schiena. Poi recupera 75 secondi.',LOAD),
    move('Curl bicipiti alla Unica','3 × 10–12',A3,cueOf(upper,'Curl bicipiti alla Unica'),LOAD),
    move('Estensioni tricipiti sopra la testa','3 × 10–12',A3,'Gomiti vicini alla testa. Scendi dietro il collo finché senti tirare, poi recupera un minuto.',LOAD),
    move('Leg extension alla Unica','2 × 12–15',A4,cueOf(upper,'Leg extension alla Unica'),LOAD),
    move('Plank laterale','2 × 30–40 s / lato',A4,cueOf(upper,'Plank laterale'),{light:true}),
    cool5, move('Stretching finale parte alta','5 min','Defaticamento','Respira lento e allunga petto, dorso e spalle senza forzare.',{light:true})],
};

const lowerLong = {
  duration:'≈ 60 min', baselineWeek:10,
  detail:'Il giorno vero delle gambe: si rigioca lunedì, hai tempo di recuperare. Manubri per le gambe, Unica per schiena e petto.',
  exercises:[warm8,setup,
    move('Squat con un manubrio al petto','3 × 8–12',A1,cueOf(lower,'Squat con un manubrio al petto'),BASE),
    move('Rematore alla Unica, presa stretta','3 × 8–12',A1,cueOf(lower,'Rematore alla Unica, presa stretta')+' Poi recupera 90 secondi.',BASE),
    move('Stacco rumeno manubri','3 × 8–12',A2,cueOf(lower,'Stacco rumeno manubri'),BASE),
    move('Pectoral fly alla Unica','3 × 10–15',A2,cueOf(lower,'Pectoral fly alla Unica')+' Poi recupera 75 secondi.',BASE),
    move('Affondo bulgaro','2 × 8 / lato',A3,'Piede dietro su un appoggio basso, scendi in tre secondi. Prima serie senza peso, poi aggiungi i manubri.',LOAD),
    move('Alzate laterali','2 × 12–15',A3,'Braccia quasi dritte, fino all’altezza delle spalle, senza slancio.',LOAD),
    move('Nordic curl','2 × 4','Protezione per il calcio','Piedi bloccati, scendi più lento che puoi e risali con le mani. Protegge i femorali negli scatti.'),
    move('Polpacci su gradino','2 × 12 / lato','Protezione per il calcio','Una gamba: giù lento fino allo stiramento, un secondo fermo, su.'),
    move('Copenhagen','2 × 6–8 / lato','Protezione per il calcio','Ginocchio appoggiato, fianco alto. Protegge l’inguine. Se tira, accorcia la leva.'),
    cool5, move('Stretching finale gambe','5 min','Defaticamento','Respira lento e allunga anche, femorali e polpacci senza forzare.',{light:true})],
};

export function unicaStrengthSession(week, day) {
  if (week<10 || week>16) return null;
  if (week>=12) return day===5 ? lowerLong : day===1 ? upperLong : null;
  if (day===5) return lower;
  return day===1 ? upper : null;
}

export const unicaProgression = {
  10:'Prima settimana sulla Unica. Fai una serie di prova leggera prima del primo esercizio alla macchina. Scegli un carico con cui avresti ancora 2–3 ripetizioni e annotalo insieme alla regolazione.',
  11:'Scarico. Fai al massimo due serie per esercizio e lascia circa tre ripetizioni di margine. Sulle stazioni nuove prova prima la regolazione con un carico leggero.',
  12:'Da questa settimana la seduta dura quasi un’ora: gli esercizi vanno a coppie, uno riposa mentre l’altro lavora. Registra il carico e le ripetizioni del primo giro con due ripetizioni di margine, così avrai un riferimento personale.',
  13:'Conserva carico e regolazione. Se la serie è fluida, aggiungi una ripetizione restando nell’intervallo indicato.',
  14:'Cerca di ripetere le stesse ripetizioni in tutte le serie con circa due di margine. Annota dove il ritmo comincia a calare.',
  15:'Quando raggiungi il limite alto in tutte le serie con due ripetizioni di margine, prova lo scatto successivo del pacco pesi. Se perdi controllo, torna al carico precedente.',
  16:'Nel primo giro riprendi carico, regolazione e margine della tua seduta di riferimento. Confronta le ripetizioni completate sullo stesso esercizio.',
};
