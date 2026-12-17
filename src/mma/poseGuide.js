// Lati anatomici della guardia iniziale. Il colore segue lo stesso arto
// anche dopo uno switch. Piede di appoggio e anca motrice sono indipendenti.
const L=0, R=1;
const guide={};
function phase(keys, name, foot, hip, feet, hips, upper) {
  for (const key of keys.split(' ')) guide[key]={name,foot,hip,feet,hips,upper};
}
phase('base','Guardia',null,null,'Piede {L} avanti, {R} obliquo e tallone leggero.','Ginocchia morbide, bacino tra i piedi.','Mento raccolto e mani alle guance.');
phase('tight shield','Copertura',null,null,'Mantieni la distanza tra i piedi.','Resta al centro, gambe elastiche.','Chiudi i gomiti e copri le tempie.');
phase('leadSet','Prepara',R,L,'Prepara la spinta sul {R}.','Lascia libera l’anca {l}.','Spalle morbide, pugni alti.');
phase('jab','Jab',R,L,'Spingi dal {R} senza girare i due piedi.','L’anca {l} avanza appena.','Spalla {l} al mento, mano {r} alta.');
phase('leadBack','Richiamo',null,L,'Mantieni gli appoggi.','Torna al centro senza arretrare.','Richiama il jab sulla stessa linea.');
phase('rearSet rearOpen rearUpperLoad','Carica',R,R,'Tallone {R} libero, piede {L} stabile.','Piega le gambe, carica il lato {R}.','Mento coperto, gomiti vicini.');
phase('cross bodyCross','Diretto',R,R,'Perno sul {R}, tallone verso l’esterno.','Porta l’anca {r} verso il bersaglio.','Spalla {r} avanti, pugno in linea.');
phase('crossBack rearFold','Richiamo',R,R,'Il tallone {R} torna verso la base.','Riporta indietro l’anca {r}.','Richiama il pugno {R} alla guancia.');
phase('hookLoad upperLoad','Prepara',L,L,'Carica il {L} tenendo la base larga.','Fletti le gambe e raccogli l’anca {l}.','Gomito vicino al fianco, evita di aprire la mano.');
phase('hook bodyHook','Gancio',L,L,'Gira sul {L}, tallone verso l’esterno.','L’anca {l} gira con il ginocchio.','Spalla {l} avanti, avambraccio compatto.');
phase('leadFold','Richiamo',L,L,'Riporta il tallone {L} verso la base.','Rientra con l’anca {l}.','Gomito vicino, mano {l} al viso.');
phase('rearHook','Gancio',R,R,'Ruota sull’avampiede {R}.','Lascia avanzare l’anca {r}.','Spalla {r} avanti e gomito piegato.');
phase('uppercut','Montante',L,L,'Spingi sul {L}, tallone appena fuori.','Sali con le gambe e gira l’anca {l}.','Pugno {L} in salita sotto il mento.');
phase('rearUpper','Montante',R,R,'Spingi dal {R} e libera il tallone.','Risali ruotando l’anca {r}.','Pugno {R} in salita e gomito sotto.');
phase('lowLead lowRear crouch','Abbassati',null,null,'Mantieni i piedi distanziati.','Scendi col bacino piegando le ginocchia.','Guarda avanti, mantieni alta la guardia.');
phase('leadElbow','Gomito',L,L,'Perno sull’avampiede {L}.','Ruota l’anca {l} senza bloccare il ginocchio.','Accorcia il braccio {L} e gira la spalla.');
phase('rearElbow','Gomito',R,R,'Lascia uscire il tallone {R}.','Guida il gomito con l’anca {r}.','Spalla {r} avanti, mano vicino al viso.');
phase('reach clinch','Clinch',null,null,'Appoggi sfalsati e ginocchia morbide.','Bacino sotto il busto.','Gomiti stretti, spalle basse.');
phase('kneeLift','Solleva',L,R,'Trova equilibrio sul {L}.','Carica il fianco {R}.','Tieni i gomiti raccolti.');
phase('rearKnee','Ginocchio',L,R,'Perno sul {L}, punta {r} giù.','Spingi l’anca {r} in avanti.','Busto raccolto e mani in controllo.');
phase('kneeBack','Richiamo',L,R,'Resta sul {L} finché scende il {R}.','Richiama l’anca {r}.','Conserva la presa.');
phase('teepChamber checkLift','Solleva',R,L,'Stabilizza il {R} e alza il {L}.','Porta il bacino sull’appoggio {R}.','Mani alte e sguardo avanti.');
phase('teep','Spinta',R,L,'Spingi con la pianta {l}.','Avanza con l’anca {l} sul {R} stabile.','Spalle rilassate, mento coperto.');
phase('teepBack','Richiamo',R,L,'Raccogli il {L} prima di scendere.','Riporta il bacino sul {R}.','Ritrova il busto verticale.');
phase('kickStep','Passo',L,null,'Piccolo passo del {L} in fuori.','Porta il peso sul nuovo appoggio.','Guarda il bersaglio.');
phase('lowKickChamber bodyKickChamber headKickChamber','Prepara il calcio',L,R,'Apri il {L}, tallone libero.','Il bacino passa sul {L}, sale il ginocchio {R}.','Mano {l} alta.');
phase('lowKick bodyKick headKick','Calcio',L,R,'Ruota sulla parte anteriore del {L}.','Gira l’anca {r} con la gamba che calcia.','La mano {l} protegge, la {r} bilancia.');
phase('lowArc midArc highArc','Richiamo',L,R,'Inverti il perno sul {L} con controllo.','Richiama l’anca {r} e piega il ginocchio.','Raccogli il braccio {R}.');
phase('switchStep','Cambio',null,null,'Scambia gli appoggi senza incrociare.','Bacino tra i piedi, base corta.','Mani alte durante il cambio.');
phase('switchLift','Solleva',R,L,'Adesso il {R} sostiene il peso.','Carica il calcio sul lato {L}.','Proteggi il mento con la mano {r}.');
phase('switchKick','Calcio dopo il cambio',R,L,'Perno sul {R} che ora è davanti.','Ruota l’anca {l} verso il bersaglio.','Mano {r} alla guancia.');
phase('switchBack','Richiamo',R,L,'Il {R} accompagna il rientro.','Ripiega la gamba {l} verso il bacino.','Ricomponi la guardia.');
phase('check','Parata',R,L,'Appoggio sul {R}, il {L} è sollevato.','Apri l’anca {l} insieme al ginocchio.','Gomiti vicini e mani in guardia.');
phase('slip duckIn','Schiva',null,R,'Appoggi stabili, ginocchia flessibili.','Porta il bacino un poco a {r}.','Testa appena fuori linea, occhi avanti.');
phase('roll','Passa sotto',null,null,'Entrambi i piedi sostengono la discesa.','Disegna la parte bassa della U con le gambe.','Mani al viso, sguardo alto.');
phase('duckOut','Risali',null,L,'Spingi dal {R} senza stringere i piedi.','Risali verso il lato {L}.','Ricentra la testa dietro le mani.');
phase('parry','Devia',null,null,'Resta sulle due gambe.','Rotazione minima, centro stabile.','Tocco breve con la mano {r}.');
phase('feint','Finta',R,L,'Spinta minima dal {R}.','Accenna il movimento dell’anca {l}.','Mostra appena la spalla {l}.');
phase('levelChange','Cambio livello',null,null,'Tieni entrambi gli appoggi.','Abbassa il bacino prima del passo.','Petto aperto, guarda avanti.');
phase('doubleLeg','Ingresso',L,null,'Avanza col {L}, spingi col {R}.','Bacino basso tra gli appoggi.','Testa di lato. Solo con istruttore.');
phase('floorBrace','Appoggio mani',null,null,'Accorcia la base sotto il corpo.','Fletti le gambe e arretra col bacino.','Porta le mani a terra con controllo.');
phase('sprawl','Distendi',null,null,'Porta le gambe indietro.','Scendi col bacino mantenendo spazio.','Sostieni il busto con le braccia.');
phase('leadStep','Avanza',L,null,'Parte il {L}, il {R} resta dietro.','Mantieni l’altezza del bacino.','Guarda avanti e tieni la guardia.');
phase('stepped','Ricomponi',R,null,'Il {R} recupera la distanza.','Resta tra gli appoggi.','Spalle e mani in guardia.');
phase('rearBack','Arretra',R,null,'Indietro col {R}, poi richiama il {L}.','Sposta il bacino senza alzarti.','Mani alte durante il rientro.');
phase('sideStep','Esci di lato',L,null,'Apri di lato col {L}.','Segui il passo col bacino.','Mantieni lo sguardo sul bersaglio.');
phase('sideSet','Ricomponi',R,null,'Il {R} recupera la larghezza iniziale.','Ritrova il centro sulla nuova linea.','Resta in guardia.');

const recover=new Set(['teepBack','midArc','highArc','lowArc','switchBack','bodyHook','bodyCross','sprawl','doubleLeg','kneeBack']);
export function poseGuide(frame,stance='orthodox') {
  const {poseKey='base',fromKey}=frame;
  const g={...guide[poseKey]};
  if (poseKey==='base' && fromKey && fromKey!=='base') g.name='Ritorno in guardia';
  if (recover.has(fromKey) && !['base','clinch'].includes(poseKey)) {
    g.name='Rientro';
    if (['lowLead','lowRear','levelChange','floorBrace','switchStep'].includes(poseKey)) {
      g.hips='Raccogli il bacino prima di risalire.';
      g.feet='Ritrova entrambi gli appoggi.';
      g.upper='Ricomponi la guardia con controllo.';
    } else {
      g.feet='Mantieni il perno finché la gamba rientra.';
      g.hips='Riporta il bacino sopra la gamba di appoggio.';
    }
  }
  if (poseKey==='kickStep' && fromKey==='lowKickChamber') {
    g.name='Appoggia'; g.feet='Posa il {R} prima di richiamare il {L}.';
    g.hips='Ritrova equilibrio sulle due gambe.';
  }
  if (poseKey==='sideStep' && fromKey==='sideSet') {
    g.name='Rientro laterale'; g.foot=R; g.feet='Parte il {R} per tornare sulla linea iniziale.';
  }
  if (poseKey==='clinch' && fromKey==='kneeBack') g.feet='Riappoggia il {R} e ritrova la base.';
  if (poseKey==='base' && fromKey==='leadFold') g.feet='Riporta il tallone {L} in guardia.';
  if (poseKey==='base' && ['crossBack','rearFold'].includes(fromKey)) g.feet='Richiama il tallone {R} senza appiattirlo.';
  if (poseKey==='bodyCross' || poseKey==='bodyHook') g.hips='Ruota l’anca '+(poseKey==='bodyCross'?'{r}':'{l}')+' restando basso.';
  const left=stance!=='southpaw';
  const names=left?{L:'sinistro',R:'destro',l:'sinistra',r:'destra'}:{L:'destro',R:'sinistro',l:'destra',r:'sinistra'};
  for (const k of ['feet','hips','upper']) g[k]=g[k].replace(/\{([LRlr])\}/g,(_,s)=>names[s]);
  return g;
}
