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
phase('hookLoad','Prepara',L,L,'Carica il {L} tenendo la base larga.','Fletti le gambe e raccogli l’anca {l}.','Pugno raccolto vicino al viso fino alla rotazione.');
phase('upperLoad','Prepara',L,L,'Carica il {L} tenendo la base larga.','Fletti le gambe e raccogli l’anca {l}.','Spalla {l} giù, gomito vicino al fianco: il pugno scende poco.');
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

// Cosa fa la parte che colpisce: pugno, polso, gomito o gamba. È la riga
// che spiega le correzioni del coach su mano e polso.
const strike={};
function hand(keys,text) { for (const key of keys.split(' ')) strike[key]=text; }
hand('base tight shield','Pugni chiusi morbidi alle guance, polsi dritti, gomiti davanti alle costole.');
hand('leadSet feint','Il pugno {L} parte da dov’è: non tirarlo indietro prima del colpo.');
hand('jab','Pugno {L} dritto che ruota: arriva col palmo in giù. Polso dritto, colpisci con le prime due nocche.');
hand('leadBack','Il pugno {L} torna sulla stessa linea e si raddrizza verso la guancia.');
hand('rearSet','Pugno {R} sulla guancia, gomito chiuso: nessuna carica all’indietro.');
hand('cross','Pugno {R} dritto che ruota: palmo in giù all’arrivo. Polso dritto, gomito sotto il pugno, mai aperto di lato.');
hand('crossBack rearFold','Il pugno {R} torna alla guancia per la via più corta.');
hand('hookLoad','Mano {l} vicina alla guancia. Parti da qui senza allargare prima il pugno.');
hand('hook','Gomito alto come il pugno, braccio piegato a circa 90°. Polso dritto e duro, palmo verso di te o in giù: scegline uno e tienilo.');
hand('rearOpen','Pugno {R} fermo alla guancia: non allargarlo prima di girare.');
hand('rearHook','Gomito {R} alto come il pugno, braccio a circa 90°. Polso dritto, colpisci con le prime due nocche.');
hand('leadFold','Il pugno {L} torna alla tempia, il gomito si richiude sulle costole.');
hand('upperLoad rearUpperLoad','Il pugno scende al massimo all’altezza del petto, mai alla cintura. Gomito vicino al fianco.');
hand('uppercut','Palmo verso di te, gomito sotto il pugno. Il pugno {L} sale fino al mento, non oltre la fronte.');
hand('rearUpper','Palmo verso di te, gomito sotto il pugno. Il pugno {R} sale fino al mento.');
hand('lowLead lowRear crouch','Mani alte alle guance, gomiti a coprire le costole mentre scendi.');
hand('bodyHook','Gomito vicino al fianco, palmo verso di te. Il pugno {L} arriva all’altezza del fegato.');
hand('bodyCross','Pugno {R} dritto allo stomaco, palmo in giù. Il pugno {L} resta sulla guancia.');
hand('leadElbow rearElbow','La mano resta vicino alla testa. Colpisci con l’avambraccio vicino al gomito, in orizzontale.');
hand('reach clinch kneeLift rearKnee kneeBack','Mani una sopra l’altra dietro la testa, dita non intrecciate, gomiti stretti.');
hand('teepChamber','Ginocchio {L} alto prima di distendere: il piede resta sotto il ginocchio.');
hand('teep','Spingi con la pianta e il tallone del piede {L}, punta verso l’alto.');
hand('teepBack switchBack','Riporta il piede sotto il ginocchio prima di appoggiarlo.');
hand('lowKickChamber bodyKickChamber headKickChamber switchLift','Il ginocchio sale verso il bersaglio, la gamba resta morbida.');
hand('lowKick bodyKick headKick switchKick','Colpisci con la tibia, non col piede. Ginocchio quasi disteso all’impatto.');
hand('lowArc midArc highArc','La gamba torna per la stessa strada, il ginocchio si ripiega.');
hand('check checkLift','Ginocchio {L} alto verso il gomito, tibia rivolta in fuori.');
hand('parry','Palmo aperto della mano {r}, tocco breve verso l’interno.');
hand('slip duckIn duckOut roll','Mani ferme alle guance: si muove la testa, non i pugni.');
hand('levelChange','Mani davanti al petto, pronte ad afferrare dietro le ginocchia.');
hand('doubleLeg','Le mani scendono ai lati, dietro le ginocchia. Solo con istruttore.');
hand('floorBrace sprawl','Palmi a terra sotto le spalle, braccia salde.');

// Ordine di partenza di ogni tecnica: cosa si muove per primo e cosa arriva
// per ultimo. Nel jab parte il pugno, in tutti gli altri colpi la base.
const chains={
  jab:['Parte il pugno {L}: è la prima cosa che si muove.','Il piede {R} spinge e il {L} mantiene la posizione.','La spalla {l} sale a coprire il mento.','Il pugno torna sulla stessa linea.'],
  cross:['Il piede {R} gira sulla punta, tallone in fuori.','Anca e spalla {r} ruotano verso il bersaglio.','Il pugno {R} parte dritto dalla guancia, per ultimo.','Il pugno torna alla guancia, il tallone in base.'],
  hook:['Il peso passa un poco sul piede {L}.','Il piede {L} gira sulla punta, tallone in fuori.','Anca e spalla {l} ruotano insieme: il braccio piegato è portato dal busto.','Il pugno torna alla tempia.'],
  rearHook:['Il peso resta al centro, pugno {R} alla guancia.','Il piede {R} gira sulla punta, tallone in fuori.','Anca e spalla {r} ruotano: il braccio piegato è portato dal busto.','Il pugno torna alla guancia.'],
  uppercut:['Scendi un poco piegando le ginocchia.','Spingi dal piede {L} e gira l’anca {l}.','Il pugno {L} sale per ultimo, palmo verso di te.','Torna in guardia alta.'],
  rearUppercut:['Scendi un poco piegando le ginocchia.','Spingi dal piede {R} e gira l’anca {r}.','Il pugno {R} sale per ultimo, palmo verso di te.','Torna in guardia alta.'],
  bodyHook:['Scendi con le gambe, non con la schiena.','Gira piede e anca {l}.','Il gancio parte col gomito vicino al fianco.','Risali in guardia.'],
  bodyCross:['Scendi con le gambe, testa dietro la mano {l}.','Gira piede e anca {r}.','Il pugno {R} va dritto allo stomaco.','Risali subito in guardia.'],
  leadElbow:['Serve distanza corta, mani alte.','Gira piede e anca {l}.','Il gomito {L} taglia orizzontale all’altezza del viso.','Torna in guardia.'],
  rearElbow:['Serve distanza corta, mani alte.','Gira piede e anca {r} come nel diretto.','Il gomito {R} attraversa la linea del mento.','Torna in guardia.'],
  clinch:['Avanza col piede {L}.','Le mani passano sopra le spalle dell’avversario.','Mani dietro la testa, gomiti stretti.','Controlla col peso del corpo, non con le braccia.'],
  rearKnee:['Tieni la presa e porta il peso sul {L}.','L’anca {r} spinge in avanti.','Il ginocchio {R} sale, punta del piede in giù.','Riappoggia il {R} dietro.'],
  teep:['Il peso va sul piede {R}.','Il ginocchio {L} sale verso il petto.','Distendi e spingi con la pianta, l’anca {l} va avanti.','Richiama il piede sotto il ginocchio, poi appoggia.'],
  lowKick:['Piccolo passo del {L} in fuori, punta aperta.','Gira sulla punta del {L}: il tallone va verso il bersaglio.','L’anca {r} gira e porta la gamba: la tibia arriva per ultima.','La gamba torna per la stessa strada, mano {l} alta.'],
  switchKick:['Cambio rapido: il {L} va indietro, il {R} avanti.','Gira sulla punta del {R}.','L’anca {l} gira e la tibia {l} colpisce.','Torna in guardia.'],
  check:['Il peso va sul piede {R}.','Il ginocchio {L} sale verso il gomito {L}.','La tibia ruota in fuori e para.','Appoggia e torna in guardia.'],
  slip:['Piega appena le ginocchia.','La testa esce di lato, fuori dalla linea del colpo.','Le mani restano ferme alle guance.','Torna al centro.'],
  roll:['Scendi piegando le ginocchia.','La testa disegna una U sotto il colpo.','Risali dall’altra parte.','Mani sempre alte.'],
  parry:['Resta in guardia.','La mano {r} devia il pugno con un tocco breve.','La mano torna subito alla guancia.'],
  feint:['Accenna la spalla {l} come per un jab.','Il pugno si muove pochi centimetri.','Torna in guardia, pronto al colpo vero.'],
  levelChange:['Piega le ginocchia, schiena dritta.','Il bacino scende sotto quello dell’avversario.','Petto aperto, sguardo avanti.'],
  doubleLeg:['Cambio di livello.','Avanza col piede {L} e tieni la testa di lato.','Spalla contro il bacino, mani dietro le ginocchia.','Spingi col {R}. Solo con istruttore.'],
  sprawl:['Le mani vanno a terra.','Le gambe scattano indietro.','Il bacino scende verso il tappeto.','Risali in guardia.'],
};
chains.bodyKick=chains.headKick=chains.lowKick.slice(1); // la figura non fa il passo: parte dal giro del piede

const recover=new Set(['teepBack','midArc','highArc','lowArc','switchBack','bodyHook','bodyCross','sprawl','doubleLeg','kneeBack']);
const sideNames=stance=>stance!=='southpaw'?{L:'sinistro',R:'destro',l:'sinistra',r:'destra'}:{L:'destro',R:'sinistro',l:'destra',r:'sinistra'};
const named=(text,stance)=>text.replace(/\{([LRlr])\}/g,(_,s)=>sideNames(stance)[s]);
export const moveChain=(id,stance='orthodox')=>(chains[id]||[]).map(step=>named(step,stance));

export function poseGuide(frame,stance='orthodox') {
  const {poseKey='base',fromKey}=frame;
  const g={...guide[poseKey],hand:strike[poseKey]||'Mani in guardia alle guance.'};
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
  for (const k of ['feet','hips','upper','hand']) g[k]=named(g[k],stance);
  return g;
}
