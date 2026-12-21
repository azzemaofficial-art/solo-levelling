// Un video di tecnica per ogni esercizio del piano (chiave = nome in cutPlan.js).
// Verificati via oEmbed YouTube (esistono e sono incorporabili) il 2026-09-27 e il 2026-11-05.
// Scelti per fonte (enti di formazione, fisioterapisti, coach) e chiarezza, non per
// popolarità. I video sono in inglese: la dimostrazione conta più del parlato.
const V = (id, channel, label = 'Tecnica') => ({ id, channel, label });
// Chapters in Technogym's demonstration on the actual Unica station.
export const unicaGuideId = 'S1jNQ8qqG4Q';
const unica = (start) => [{ ...V(unicaGuideId, 'Technogym'), start }];
const treadmill = [V('HxsFneJFM2c', 'PureGym', 'Uso del tapis roulant')];

const chinNegative = V('3w8Pnbl70SQ', 'Calixpert', 'Negative');
const pogo = V('RscEOoPvJr4', 'Parisi Speed School', 'Pogo');

export const exerciseVideos = {
  'Regolazioni della Unica e serie di prova': [V('4z3gP8b_4Ek', 'Technogym', 'Regolazioni')],
  'Chest press alla Unica': unica(287),
  'Pectoral fly alla Unica': unica(369),
  'Lat pulldown alla Unica': unica(147),
  'Rematore alla Unica, presa stretta': unica(793),
  'Curl bicipiti alla Unica': unica(445),
  'Leg extension alla Unica': unica(581),
  'Estensione anca alla Unica con cavigliera': unica(649),
  'Camminata sul tapis roulant': treadmill,
  'Camminata finale sul tapis roulant': treadmill,
  'Squat con un manubrio al petto': [V('nfX7IFK9UNI', 'NASM')],
  'Plank laterale': [V('44ND4bOB-T0', 'NASM', 'Gambe distese'), V('1zpH0V32Vb8', 'START Physical Therapy', 'Sulle ginocchia')],
  // Calcio (verificati 2026-11-05)
  'Marcia e oscillazioni gambe': [V('RSJIp7e7fyY', 'FIFA 11+', 'Corsa di riscaldamento')],
  'World’s greatest stretch e affondo laterale': [V('-CiWQ2IvY34', 'Squat University', 'Stretch'), V('0jmD_WDBkVs', 'Parisi Speed School', 'Affondo laterale')],
  'Pogo e salto in lungo': [pogo, V('Uh4AraiUD64', 'Parisi Speed School', 'Salto in lungo')],
  // verificato via oEmbed il 2026-11-09
  'Finta di corpo, scatto e tiro': [V('N-HbFSguyjk', 'Unisport', 'Finta di corpo'), V('_f9ZIh8ESn4', 'Unisport', 'Tiro')],
  'Scatti lanciati': [V('kFLwmd0yzOU', 'Matt Tometz', 'Scatti lanciati')],
  'Bound laterale e pogo': [V('QI8ipVFtbHY', 'Parisi Speed School', 'Bound'), pogo],
  'Frenate e ripartenze': [V('1pW4o51MusI', 'Parisi Speed School', 'Frenata')],
  // Forza A
  'Riscaldamento parte alta': [V('uodkIIcXtRk', 'mobility by julia reppel', 'Routine 5 min')],
  'Piegamenti esplosivi': [V('FCNy_ZpF-aI', 'Feldkamp Performance Factory')],
  'Rotazione esplosiva con elastico': [V('0AHBdvW5iaM', 'Kristian Leach')],
  'Distensioni su panca con manubri': [V('VmB1G1K7v94', 'ScottHermanFitness', 'Panca piana')],
  'Affondo indietro': [V('xrPteyQLGAo', 'PureGym', 'Passo indietro')],
  'Distensioni a terra manubri': [V('Bx4QPVH-J1g', 'Colossus Fitness')],
  'Trazioni': [V('s9MlTeJHwAI', 'CrossFit Invictus'), chinNegative],
  'Rematore a un braccio': [V('tLnlWj7LQ34', 'Buff Dudes')],
  'Alzate laterali': [V('pgrWjBfaFe8', 'Colossus Fitness')],
  'Estensioni tricipiti sopra la testa': [V('-Vyt2QdsR7E', 'ScottHermanFitness')],
  'Curl bicipiti': [V('XE_pHwbst04', 'Fit Father Project')],
  'Rullo addominale': [V('6LrMOI0VN3I', 'Fit Drills AG')],
  'Copenhagen': [V('KZMIND6LvRY', 'Ky Wynne Physio')],
  'Stretching finale parte alta': [V('OUlBO3g0OIY', 'mobility by julia reppel', 'Routine 5 min')],
  // Forza B
  'Riscaldamento gambe': [V('QLkLKfL_7F0', 'Tom Peto Training', 'Routine 5 min')],
  'Salto verticale': [V('wEHNn6RJd14', 'Depth Training and Physiotherapy')],
  'Affondo bulgaro': [V('fSyiHxm1Igw', 'Squat University')],
  'Piegamenti piedi rialzati': [V('QBlYp-EwHlo', 'PureGym')],
  'Stacco rumeno manubri': [V('aa57T45iFSE', 'NASM'), V('FQKfr1YDhEk', 'ScottHermanFitness', 'Spiegato')],
  'Trazioni presa inversa': [V('Ln3gAdHr8MM', 'Paul Hadfield'), chinNegative],
  'Spinte spalle manubri': [V('fuQpuu--bMI', 'That Fit Friend')],
  'Polpacci su gradino': [V('ElcvJ0kjt6c', 'Runna')],
  'Nordic curl': [V('v31DMiLfM4U', 'E3 Rehab')],
  'Stretching finale gambe': [V('myN0dGpJabc', 'Tom Peto Training', 'Routine 5 min')],
  // Mercoledì al sacco
  'Footwork e guardia': [V('Q3siDY1a6PI', 'Hayabusa')],
  'Jab–cross al sacco, tecnica': [V('RRYNJt9Whv8', 'Joslin’s MMA')],
  'Mobilità anche e caviglie': [V('2aXdnJbX-pM', 'Julia Reppel', 'Routine 10 min')],
  // MMA del mercoledì, settimane 9–16 (src/data/mmaWeeks.js; verificati via oEmbed il 2026-11-25)
  'MMA · Jab': [V('71nmi6nGcrY', 'Tony Jeffries', 'Jab · 3 min')],
  'MMA · Diretto e rotazione': [V('LViFS7EMdi4', 'fightTIPS', 'Rotazione · 3 min')],
  'MMA · 1-2 col passo': [V('GhKHCOR_Gsw', 'Precision Striking', '1-2 e passi · 13 min')],
  'MMA · Shadow': [V('J4j3AOVWuHE', 'Tony Jeffries', 'Shadow · 3 min'), V('i12A6G_LiJo', 'Tony Jeffries', 'Perché si fa · 4 min')],
  'MMA · Parata': [V('YYbGthO40d8', 'Longo’s MMA', 'Parata · 2 min')],
  'MMA · Schivata': [V('-cfSa-gBxtc', 'FightCamp', 'Schivata · 4 min')],
  'MMA · Teep': [V('xoxnkg_poU8', 'TAG Muay Thai', 'Teep con Tawanchai · 3 min')],
};

export const videosFor = (exercise) => exerciseVideos[exercise] || [];
